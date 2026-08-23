import TaskRow from '@/features/personal-assistant/components/TaskRow';
import { usePersonalAssistantStore } from '@/features/personal-assistant/store';
import type { AgendaBuckets } from '@/features/personal-assistant/types';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

const SECTIONS: {
  key: keyof AgendaBuckets;
  label: string;
  warn?: boolean;
  hint?: string;
}[] = [
  { key: 'overdue', label: 'Overdue', warn: true },
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Upcoming' },
  // `no_date` was fetched on every load and then dropped: the section list
  // stopped at 'upcoming', so a pending task with no due date appeared in no
  // bucket at all. It is the bucket most likely to be full — the agent only
  // sets a due date when the user's phrasing implies one — which made it the
  // worst one to hide. Swiping "Tomorrow" on a row here gives it a date.
  {
    key: 'no_date',
    label: 'No date',
    hint: 'Pending, but not scheduled. Swipe to give one a date.',
  },
];

export default function AgendaScreen() {
  const router = useRouter();
  const {
    agenda,
    agendaLoading,
    agendaError,
    loadAgenda,
    toggleTaskStatus,
    snoozeTask,
    deleteTask,
  } = usePersonalAssistantStore();

  useEffect(() => {
    loadAgenda();
  }, []);

  const counts = agenda?.counts;
  // `no_date` counts toward "is there anything here": showing "All caught up"
  // over a pile of unscheduled pending tasks was the same omission, one screen
  // further on.
  const total =
    (counts?.overdue ?? 0) +
    (counts?.today ?? 0) +
    (counts?.upcoming ?? 0) +
    (counts?.no_date ?? 0);

  /**
   * Every action here changes which bucket a task belongs in — completing it
   * removes it, snoozing moves it from overdue to tomorrow — and the bucketing
   * is done server-side by `categorize_agenda`. So the agenda is refetched
   * rather than patched in place, which would leave a task sitting under a
   * heading that no longer describes it.
   */
  const act = (run: Promise<unknown>) => run.then(() => loadAgenda()).catch(() => {});

  return (
    <View className="flex-1 bg-gray-50">
      <View className="border-b border-gray-200 bg-white px-5 py-4">
        <TouchableOpacity onPress={() => router.back()} className="mb-2">
          <Text className="text-sm text-violet-600">← Assistant</Text>
        </TouchableOpacity>
        <Text className="text-xl font-bold text-gray-900">Agenda</Text>
        {counts && (
          <View className="mt-2 flex-row flex-wrap gap-4">
            <Text className="text-xs font-medium text-red-600">{counts.overdue} overdue</Text>
            <Text className="text-xs font-medium text-violet-600">{counts.today} today</Text>
            <Text className="text-xs font-medium text-blue-600">{counts.upcoming} upcoming</Text>
            <Text className="text-xs font-medium text-gray-500">{counts.no_date} undated</Text>
          </View>
        )}
      </View>

      <ScrollView
        className="flex-1 p-4"
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={
          <RefreshControl refreshing={agendaLoading && !!agenda} onRefresh={loadAgenda} />
        }>
        {agendaLoading && !agenda && (
          <View className="items-center py-12">
            <ActivityIndicator size="large" />
            <Text className="mt-3 text-sm text-gray-400">Loading agenda…</Text>
          </View>
        )}

        {!!agendaError && !agendaLoading && (
          <View className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4">
            <Text className="mb-2 text-sm text-red-700">{agendaError}</Text>
            <TouchableOpacity onPress={loadAgenda}>
              <Text className="text-sm font-medium text-red-600">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {agenda && total === 0 && !agendaLoading && (
          <View className="items-center rounded-xl border border-dashed border-gray-300 bg-white p-10">
            <Text className="mb-2 text-4xl">🎉</Text>
            <Text className="text-base font-semibold text-gray-900">All caught up</Text>
            <Text className="mt-1 text-center text-sm text-gray-500">
              Nothing overdue, due today, or coming up.
            </Text>
          </View>
        )}

        {agenda &&
          SECTIONS.map(({ key, label, warn, hint }) => {
            const items = agenda.buckets[key] ?? [];
            if (items.length === 0) return null;
            return (
              <View key={key} className="mb-5">
                <Text
                  className={`mb-2 text-sm font-bold ${warn ? 'text-red-600' : 'text-gray-700'}`}>
                  {label} · {items.length}
                </Text>
                {!!hint && <Text className="mb-2 text-xs text-gray-400">{hint}</Text>}
                {items.map((t) => (
                  <TaskRow
                    key={t.id}
                    task={t}
                    warn={warn}
                    onPress={() => router.push(`/personal-assistant/task/${t.id}` as any)}
                    onToggle={() => act(toggleTaskStatus(t.id))}
                    onSnooze={() => act(snoozeTask(t.id, 1))}
                    onDelete={() => act(deleteTask(t.id))}
                  />
                ))}
              </View>
            );
          })}
      </ScrollView>
    </View>
  );
}
