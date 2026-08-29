import {
  PriorityChip,
  SourceChip,
  confirmDestructive,
  formatDue,
} from '@/features/personal-assistant/components/common';
import DueDatePicker from '@/features/personal-assistant/components/DueDatePicker';
import { priorities, usePersonalAssistantStore } from '@/features/personal-assistant/store';
import type { Priority, Task } from '@/features/personal-assistant/types';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

export default function TaskDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const {
    tasks,
    loadTask,
    updateTask,
    toggleTaskStatus,
    snoozeTask,
    deleteTask,
    subtasks,
    loadSubtasks,
    tasksError,
  } = usePersonalAssistantStore();

  const task = useMemo<Task | undefined>(() => tasks.find((t) => t.id === id), [tasks, id]);
  const children = (id && subtasks[id]) || [];
  const doneChildren = children.filter((c) => c.status === 'done').length;

  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editingDue, setEditingDue] = useState(false);
  /** Which task the form fields were last filled from. */
  const [seededFrom, setSeededFrom] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    if (!task) loadTask(id);
    loadSubtasks(id);
  }, [id]);

  /**
   * Seed the form once the task arrives.
   *
   * Adjusted during render rather than in an effect. The effect version set
   * three pieces of state after paint, which renders the empty form for a frame
   * and then replaces it — React's own guidance for deriving state from
   * changing props, and what the `set-state-in-effect` rule is pointing at.
   *
   * Keyed on the task id, so it fills exactly once per task: a re-seed on every
   * `task` identity change would overwrite an in-progress edit each time the
   * store replaced the object (a save, a background refresh).
   */
  if (task && seededFrom !== task.id) {
    setSeededFrom(task.id);
    setTitle(task.title);
    setDetails(task.details ?? '');
    setPriority(task.priority);
    setDirty(false);
  }

  const handleSave = async () => {
    if (!id || !task) return;
    setSaving(true);
    setError('');
    try {
      await updateTask(id, { title: title.trim(), details: details.trim(), priority });
      setDirty(false);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to save.');
    } finally {
      setSaving(false);
    }
  };

  /** Wraps the store actions that can fail, so each one reports in the same
   *  place instead of every button growing its own try/catch. */
  const run = async (action: Promise<unknown>, fallback: string) => {
    setBusy(true);
    setError('');
    try {
      await action;
    } catch (e: any) {
      setError(e?.message ?? fallback);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = () => {
    if (!id) return;
    run(toggleTaskStatus(id), 'Failed to update.');
  };

  const handleDueChange = (iso: string) => {
    if (!id) return;
    setEditingDue(false);
    run(updateTask(id, { due_at: iso }), 'Failed to set the due date.');
  };

  /**
   * Clearing sends an empty string rather than null: `TaskUpdateRequest` drops
   * null fields (`exclude_none=True`), so null would be read as "leave it
   * alone". An empty string reaches Mongo, and `categorize_agenda` treats it as
   * undated — the same as never having had one.
   */
  const handleDueClear = () => {
    if (!id) return;
    setEditingDue(false);
    run(updateTask(id, { due_at: '' }), 'Failed to clear the due date.');
  };

  const doDelete = async () => {
    if (!id) return;
    setBusy(true);
    setError('');
    try {
      await deleteTask(id);
      router.back();
    } catch (e: any) {
      setError(e?.message ?? 'Failed to delete.');
      setBusy(false);
    }
  };

  const confirmDelete = () =>
    confirmDestructive('Delete task', 'Delete this task permanently?', doDelete);

  if (!task) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50">
        {tasksError ? (
          <View className="items-center px-8">
            <Text className="mb-3 text-center text-sm text-red-700">{tasksError}</Text>
            <TouchableOpacity onPress={() => router.back()}>
              <Text className="text-sm font-medium text-violet-600">Go back</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ActivityIndicator size="large" />
        )}
      </View>
    );
  }

  const isDone = task.status === 'done';

  return (
    <View className="flex-1 bg-gray-50">
      <View className="border-b border-gray-200 bg-white px-5 py-4">
        <TouchableOpacity onPress={() => router.back()} className="mb-2">
          <Text className="text-sm text-violet-600">← Tasks</Text>
        </TouchableOpacity>
        <View className="flex-row items-center justify-between">
          <Text className="text-xl font-bold text-gray-900">Task</Text>
          <View className="flex-row items-center gap-2">
            {/* Says which agent put this here, and links back to the roadmap
                topic or application it came from. */}
            <SourceChip task={task} />
            <PriorityChip priority={task.priority} />
            <View
              className={`rounded-full px-2 py-0.5 ${isDone ? 'bg-green-100' : 'bg-violet-100'}`}>
              <Text
                className={`text-xs font-medium capitalize ${isDone ? 'text-green-700' : 'text-violet-700'}`}>
                {task.status}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <ScrollView className="flex-1 p-4" contentContainerStyle={{ paddingBottom: 32 }}>
        <View className="mb-4 rounded-xl border border-gray-200 bg-white p-4">
          <Text className="mb-1 text-xs font-semibold text-gray-500">Title</Text>
          <TextInput
            className="mb-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-800"
            value={title}
            onChangeText={(v) => {
              setTitle(v);
              setDirty(true);
            }}
            accessibilityLabel="Task title"
          />

          <Text className="mb-1 text-xs font-semibold text-gray-500">Details</Text>
          <TextInput
            className="mb-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-800"
            style={{ minHeight: 80, textAlignVertical: 'top' }}
            multiline
            placeholder="Add details…"
            placeholderTextColor="#9ca3af"
            value={details}
            onChangeText={(v) => {
              setDetails(v);
              setDirty(true);
            }}
            accessibilityLabel="Task details"
          />

          <Text className="mb-1 text-xs font-semibold text-gray-500">Priority</Text>
          <View className="mb-4 flex-row gap-2">
            {priorities.map((p) => (
              <TouchableOpacity
                key={p}
                onPress={() => {
                  setPriority(p);
                  setDirty(true);
                }}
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

          {/* Due date. Editable here for the first time — the agent's extractor
              used to be the only thing that could set one. */}
          <View className="mb-1 flex-row items-center justify-between">
            <Text className="text-xs font-semibold text-gray-500">Due date</Text>
            <TouchableOpacity
              onPress={() => setEditingDue((v) => !v)}
              accessibilityRole="button"
              activeOpacity={0.7}>
              <Text className="text-xs font-medium text-violet-600">
                {editingDue ? 'Done' : task.due_at ? 'Change' : 'Set a date'}
              </Text>
            </TouchableOpacity>
          </View>

          {editingDue ? (
            <View className="mb-3">
              <DueDatePicker
                value={task.due_at}
                onChange={handleDueChange}
                onClear={handleDueClear}
              />
            </View>
          ) : (
            <View className="mb-3 flex-row flex-wrap items-center gap-2">
              <Text className="text-sm text-gray-800">
                {task.due_at ? formatDue(task.due_at) : 'No due date'}
              </Text>
              {/* Snooze, for the case the picker is overkill for: a task that
                  is due and isn't getting done today. */}
              {!isDone &&
                !!task.due_at &&
                [
                  { label: '+1 day', days: 1 },
                  { label: '+1 week', days: 7 },
                ].map((option) => (
                  <TouchableOpacity
                    key={option.label}
                    onPress={() => run(snoozeTask(id!, option.days), 'Failed to snooze.')}
                    disabled={busy}
                    className="rounded-full border border-gray-200 bg-white px-2.5 py-1"
                    activeOpacity={0.7}
                    accessibilityRole="button">
                    <Text className="text-xs font-medium text-gray-600">{option.label}</Text>
                  </TouchableOpacity>
                ))}
            </View>
          )}

          {!!task.recurrence && (
            <Text className="text-xs text-blue-600">🔁 Repeats {task.recurrence}</Text>
          )}

          {!!error && (
            <View className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
              <Text className="text-sm text-red-700">{error}</Text>
            </View>
          )}

          {dirty && (
            <TouchableOpacity
              onPress={handleSave}
              disabled={saving || !title.trim()}
              className={`mt-3 items-center rounded-xl py-3 ${saving ? 'bg-gray-300' : 'bg-violet-600'}`}
              activeOpacity={0.8}>
              {saving ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <Text className="text-sm font-semibold text-white">Save changes</Text>
              )}
            </TouchableOpacity>
          )}
        </View>

        {/* Actions */}
        <View className="mb-4 flex-row gap-2">
          {/* Completing is reversible now. A task ticked off by mistake used to
              be stuck that way unless the user asked the agent to undo it. */}
          <TouchableOpacity
            onPress={handleToggleStatus}
            disabled={busy}
            className={`flex-1 items-center rounded-xl py-3 ${
              isDone ? 'border border-gray-200 bg-white' : 'bg-green-600'
            }`}
            activeOpacity={0.8}
            accessibilityRole="button">
            <Text className={`text-sm font-semibold ${isDone ? 'text-gray-700' : 'text-white'}`}>
              {isDone ? 'Reopen task' : 'Mark done'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={confirmDelete}
            disabled={busy}
            className="flex-1 items-center rounded-xl border border-red-200 bg-red-50 py-3"
            activeOpacity={0.8}
            accessibilityRole="button">
            <Text className="text-sm font-medium text-red-700">Delete</Text>
          </TouchableOpacity>
        </View>

        {/* Subtasks */}
        {children.length > 0 && (
          <View className="rounded-xl border border-gray-200 bg-white p-4">
            <View className="mb-2 flex-row items-center justify-between">
              <Text className="text-xs font-semibold tracking-wide text-gray-500 uppercase">
                Subtasks
              </Text>
              <Text className="text-xs font-medium text-gray-500">
                {doneChildren} / {children.length} done
              </Text>
            </View>

            {/* The point of breaking a goal down is watching it close. A list of
                ticks makes you count; a bar doesn't. */}
            <View className="mb-3 h-1.5 overflow-hidden rounded-full bg-gray-100">
              <View
                className="h-full rounded-full bg-violet-600"
                style={{ width: `${Math.round((doneChildren / children.length) * 100)}%` }}
              />
            </View>

            {children.map((c) => (
              <View key={c.id} className="mb-2 flex-row items-center gap-2">
                {/* Checked in place — a subtask is a step, and opening its own
                    screen to tick it off is a round trip per step. */}
                <TouchableOpacity
                  onPress={() => run(toggleTaskStatus(c.id), 'Failed to update.')}
                  disabled={busy}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  activeOpacity={0.6}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: c.status === 'done' }}
                  accessibilityLabel={
                    c.status === 'done' ? `Reopen ${c.title}` : `Complete ${c.title}`
                  }>
                  <Text className="text-sm">{c.status === 'done' ? '✅' : '⬜️'}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => router.push(`/personal-assistant/task/${c.id}` as any)}
                  className="flex-1 flex-row items-center gap-2"
                  activeOpacity={0.7}
                  accessibilityRole="button">
                  <Text
                    className={`flex-1 text-sm ${
                      c.status === 'done' ? 'text-gray-400 line-through' : 'text-gray-800'
                    }`}>
                    {c.title}
                  </Text>
                  <PriorityChip priority={c.priority} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
