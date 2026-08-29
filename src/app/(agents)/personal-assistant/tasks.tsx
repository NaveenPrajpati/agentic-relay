import {
  confirmDestructive,
  isOverdue,
  matchesQuery,
  sortTasks,
} from '@/features/personal-assistant/components/common';
import QuickAddSheet from '@/features/personal-assistant/components/QuickAddSheet';
import TaskRow from '@/features/personal-assistant/components/TaskRow';
import { priorities, usePersonalAssistantStore } from '@/features/personal-assistant/store';
import type { Priority, SortKey, TaskStatus } from '@/features/personal-assistant/types';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

type Segment = 'all' | TaskStatus;
const SEGMENTS: { key: Segment; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'done', label: 'Done' },
];

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'created', label: 'Newest' },
  { key: 'due', label: 'Due date' },
  { key: 'priority', label: 'Priority' },
];

function StatChip({ label, value }: { label: string; value: number }) {
  return (
    <View className="flex-1 items-center rounded-xl border border-gray-200 bg-white py-2.5">
      <Text className="text-lg font-bold text-gray-900">{value}</Text>
      <Text className="text-xs text-gray-500">{label}</Text>
    </View>
  );
}

function RowSkeleton() {
  return (
    <View className="mb-2 rounded-xl border border-gray-100 bg-white p-4">
      <View className="mb-2 h-4 w-2/3 rounded bg-gray-100" />
      <View className="h-3 w-1/3 rounded bg-gray-100" />
    </View>
  );
}

export default function TasksScreen() {
  const router = useRouter();
  const [segment, setSegment] = useState<Segment>('all');
  const [priority, setPriority] = useState<Priority | 'all'>('all');
  const [sort, setSort] = useState<SortKey>('created');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  /** Ids picked for a bulk action. Non-empty means the list is in select mode. */
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [selecting, setSelecting] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState('');

  const {
    tasks,
    tasksLoading,
    tasksError,
    loadTasks,
    createTask,
    bulkTasks,
    stats,
    loadStats,
    toggleTaskStatus,
    snoozeTask,
    deleteTask,
  } = usePersonalAssistantStore();

  const filtered = segment !== 'all' || priority !== 'all';

  const refresh = () =>
    loadTasks({
      ...(segment !== 'all' ? { status: segment } : {}),
      ...(priority !== 'all' ? { priority } : {}),
    });

  /**
   * The store prepends a created task to the list, which is right when the list
   * is everything and wrong when it is a filtered view — a new pending task
   * would appear under "Done", or under a priority it doesn't have. Refetching
   * in that case costs a round trip and keeps the list honest.
   */
  const handleCreate = async (input: Parameters<typeof createTask>[0]) => {
    const task = await createTask(input);
    if (filtered) refresh();
    return task;
  };

  useEffect(() => {
    refresh();
  }, [segment, priority]);

  useEffect(() => {
    loadStats();
  }, []);

  const exitSelection = () => {
    setSelecting(false);
    setSelected(new Set());
    setBulkError('');
  };

  const toggleSelected = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /**
   * Runs a bulk request and leaves selection mode on success.
   *
   * `scope` requests resolve their own set server-side, so a sweep can affect
   * rows that are not on screen — which is exactly why the confirmation for one
   * names the action rather than a count the client would have to guess at.
   */
  const runBulk = async (request: Parameters<typeof bulkTasks>[0]) => {
    setBulkBusy(true);
    setBulkError('');
    try {
      await bulkTasks(request);
      exitSelection();
      if (filtered) refresh();
    } catch (e: any) {
      setBulkError(e?.message ?? 'That didn’t work.');
    } finally {
      setBulkBusy(false);
    }
  };

  const overdueCount = tasks.filter((t) => t.status === 'pending' && isOverdue(t)).length;
  const doneCount = tasks.filter((t) => t.status === 'done').length;

  /**
   * Search and sort are applied here rather than sent to the API, which
   * supports neither: `GET /tasks` filters on status and priority only, and
   * always returns newest-first. It also returns the whole list in one page, so
   * filtering locally sees everything the server would have.
   */
  const visible = useMemo(
    () =>
      sortTasks(
        tasks.filter((t) => matchesQuery(t, query)),
        sort
      ),
    [tasks, query, sort]
  );

  return (
    <View className="flex-1 bg-gray-50">
      {/* Header */}
      <View className="border-b border-gray-200 bg-white px-5 py-4">
        <TouchableOpacity onPress={() => router.back()} className="mb-2">
          <Text className="text-sm text-violet-600">← Assistant</Text>
        </TouchableOpacity>
        <View className="flex-row items-center justify-between">
          <Text className="text-xl font-bold text-gray-900">Tasks</Text>
          {tasks.length > 0 && (
            <TouchableOpacity
              onPress={() => (selecting ? exitSelection() : setSelecting(true))}
              activeOpacity={0.7}
              accessibilityRole="button">
              <Text className="text-sm font-medium text-violet-600">
                {selecting ? 'Done' : 'Select'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {stats && (
          <View className="mt-3 flex-row gap-2">
            <StatChip label="Total" value={stats.total} />
            <StatChip label="Pending" value={stats.by_status?.pending ?? 0} />
            <StatChip label="Done" value={stats.by_status?.done ?? 0} />
            <StatChip label="High" value={stats.by_priority?.high ?? 0} />
          </View>
        )}
      </View>

      {/* Filters */}
      <View className="border-b border-gray-100 bg-white px-4 py-3">
        <TextInput
          className="mb-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-800"
          placeholder="Search tasks…"
          placeholderTextColor="#9ca3af"
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          clearButtonMode="while-editing"
          accessibilityLabel="Search tasks"
        />

        <View className="mb-2 flex-row rounded-lg bg-gray-100 p-1">
          {SEGMENTS.map((s) => (
            <TouchableOpacity
              key={s.key}
              onPress={() => setSegment(s.key)}
              className={`flex-1 items-center rounded-md py-1.5 ${
                segment === s.key ? 'bg-white' : ''
              }`}
              activeOpacity={0.7}>
              <Text
                className={`text-sm font-medium ${
                  segment === s.key ? 'text-violet-700' : 'text-gray-500'
                }`}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View className="mb-2 flex-row gap-2">
          {(['all', ...priorities] as const).map((p) => (
            <TouchableOpacity
              key={p}
              onPress={() => setPriority(p)}
              className={`rounded-full border px-3 py-1 ${
                priority === p ? 'border-violet-300 bg-violet-50' : 'border-gray-200 bg-white'
              }`}
              activeOpacity={0.7}>
              <Text
                className={`text-xs font-medium capitalize ${
                  priority === p ? 'text-violet-700' : 'text-gray-500'
                }`}>
                {p}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/*
          One-tap sweeps, shown only when they would do something.

          These send a `scope` rather than a list of ids: the server defines
          both sets, and "overdue" in particular is bucketed on the date portion
          only — a client reproducing that rule would sweep up work due later
          today.
        */}
        {!selecting && (overdueCount > 0 || doneCount > 0) && (
          <View className="mb-2 flex-row flex-wrap gap-2">
            {overdueCount > 0 && (
              <TouchableOpacity
                onPress={() =>
                  confirmDestructive(
                    'Complete overdue',
                    `Mark all ${overdueCount} overdue task(s) as done?`,
                    () => runBulk({ action: 'complete', scope: 'overdue' })
                  )
                }
                disabled={bulkBusy}
                className="rounded-full border border-green-200 bg-green-50 px-3 py-1"
                activeOpacity={0.7}
                accessibilityRole="button">
                <Text className="text-xs font-medium text-green-700">
                  Complete {overdueCount} overdue
                </Text>
              </TouchableOpacity>
            )}
            {doneCount > 0 && (
              <TouchableOpacity
                onPress={() =>
                  confirmDestructive(
                    'Clear completed',
                    'Permanently delete every finished task?',
                    () => runBulk({ action: 'delete', scope: 'completed' })
                  )
                }
                disabled={bulkBusy}
                className="rounded-full border border-gray-200 bg-white px-3 py-1"
                activeOpacity={0.7}
                accessibilityRole="button">
                <Text className="text-xs font-medium text-gray-600">Clear completed</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <View className="flex-row items-center gap-2">
          <Text className="text-xs text-gray-400">Sort</Text>
          {SORTS.map((s) => (
            <TouchableOpacity
              key={s.key}
              onPress={() => setSort(s.key)}
              className={`rounded-full border px-3 py-1 ${
                sort === s.key ? 'border-violet-300 bg-violet-50' : 'border-gray-200 bg-white'
              }`}
              activeOpacity={0.7}>
              <Text
                className={`text-xs font-medium ${
                  sort === s.key ? 'text-violet-700' : 'text-gray-500'
                }`}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView
        className="flex-1 p-4"
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={
          <RefreshControl refreshing={tasksLoading && tasks.length > 0} onRefresh={refresh} />
        }>
        {tasksLoading && tasks.length === 0 && (
          <>
            <RowSkeleton />
            <RowSkeleton />
            <RowSkeleton />
          </>
        )}

        {!!tasksError && !tasksLoading && (
          <View className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4">
            <Text className="mb-2 text-sm text-red-700">{tasksError}</Text>
            <TouchableOpacity onPress={refresh}>
              <Text className="text-sm font-medium text-red-600">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* A search that matches nothing is a different situation from having no
            tasks, and telling the user to ask the assistant for one would be
            answering a question they didn't ask. */}
        {!tasksLoading && !tasksError && visible.length === 0 && tasks.length > 0 && (
          <View className="items-center rounded-xl border border-dashed border-gray-300 bg-white p-10">
            <Text className="mb-2 text-4xl">🔍</Text>
            <Text className="text-base font-semibold text-gray-900">No matches</Text>
            <Text className="mt-1 text-center text-sm text-gray-500">
              Nothing here matches “{query.trim()}”.
            </Text>
          </View>
        )}

        {!tasksLoading && !tasksError && tasks.length === 0 && (
          <View className="items-center rounded-xl border border-dashed border-gray-300 bg-white p-10">
            <Text className="mb-2 text-4xl">📋</Text>
            <Text className="text-base font-semibold text-gray-900">No tasks here</Text>
            <Text className="mt-1 text-center text-sm text-gray-500">
              Add one below, or ask the assistant to.
            </Text>
            <TouchableOpacity
              onPress={() => setAdding(true)}
              className="mt-4 rounded-xl bg-violet-600 px-4 py-2.5"
              activeOpacity={0.8}
              accessibilityRole="button">
              <Text className="text-sm font-semibold text-white">Add a task</Text>
            </TouchableOpacity>
          </View>
        )}

        {visible.map((task) =>
          selecting ? (
            // In selection mode the whole row picks, and the swipe tray and
            // per-row navigation are withheld: a gesture that deletes one task
            // while the user is assembling a batch to delete is a trap.
            <TaskRow
              key={task.id}
              task={task}
              selectable
              selected={selected.has(task.id)}
              onPress={() => toggleSelected(task.id)}
              onToggle={() => toggleSelected(task.id)}
            />
          ) : (
            <TaskRow
              key={task.id}
              task={task}
              onPress={() => router.push(`/personal-assistant/task/${task.id}` as any)}
              onToggle={() => toggleTaskStatus(task.id).catch(() => {})}
              // Snoozing a completed task would resurrect a due date nobody is
              // waiting on, so the action is only offered while it's pending.
              onSnooze={
                task.status === 'pending' ? () => snoozeTask(task.id, 1).catch(() => {}) : undefined
              }
              onDelete={() => deleteTask(task.id).catch(() => {})}
            />
          )
        )}
      </ScrollView>

      {/* Bulk action bar. Anchored to the bottom so the count and the actions
          stay reachable however far down the list the selection was made. */}
      {selecting && (
        <View className="border-t border-gray-200 bg-white px-4 pt-3 pb-6">
          {!!bulkError && <Text className="mb-2 text-sm text-red-700">{bulkError}</Text>}
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-medium text-gray-700">{selected.size} selected</Text>
            <View className="flex-row gap-2">
              <TouchableOpacity
                onPress={() => runBulk({ action: 'complete', ids: [...selected] })}
                disabled={selected.size === 0 || bulkBusy}
                className={`rounded-xl px-4 py-2.5 ${
                  selected.size && !bulkBusy ? 'bg-green-600' : 'bg-gray-200'
                }`}
                activeOpacity={0.8}
                accessibilityRole="button">
                {bulkBusy ? (
                  <ActivityIndicator size="small" color="white" />
                ) : (
                  <Text
                    className={`text-sm font-semibold ${
                      selected.size ? 'text-white' : 'text-gray-400'
                    }`}>
                    Complete
                  </Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  confirmDestructive(
                    'Delete tasks',
                    `Permanently delete ${selected.size} task(s)?`,
                    () => runBulk({ action: 'delete', ids: [...selected] })
                  )
                }
                disabled={selected.size === 0 || bulkBusy}
                className={`rounded-xl border px-4 py-2.5 ${
                  selected.size && !bulkBusy
                    ? 'border-red-200 bg-red-50'
                    : 'border-gray-200 bg-gray-50'
                }`}
                activeOpacity={0.8}
                accessibilityRole="button">
                <Text
                  className={`text-sm font-medium ${
                    selected.size ? 'text-red-700' : 'text-gray-400'
                  }`}>
                  Delete
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* Hidden while the list is empty — the empty state carries its own,
          larger call to action, and two buttons for one job on an otherwise
          blank screen reads as a mistake. */}
      {tasks.length > 0 && (
        <TouchableOpacity
          onPress={() => setAdding(true)}
          className="absolute right-5 bottom-6 h-14 w-14 items-center justify-center rounded-full bg-violet-600 shadow-lg"
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Add a task">
          <Text className="text-2xl leading-none text-white">+</Text>
        </TouchableOpacity>
      )}

      <QuickAddSheet visible={adding} onClose={() => setAdding(false)} onCreate={handleCreate} />
    </View>
  );
}
