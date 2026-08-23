/** Small shared presentational bits + formatters used across PA screens. */
import { useRouter } from 'expo-router';
import { Alert, Platform, Text, TouchableOpacity, View } from 'react-native';
import type { Priority, SortKey, Task } from '../types';

/**
 * Confirm before something irreversible, on every platform.
 *
 * `Alert.alert` renders no buttons on web, so a confirmation asked that way is
 * a dialog the user can only dismiss — which reads as "cancelled" while the
 * caller waits for an answer that never comes.
 */
export function confirmDestructive(title: string, message: string, onConfirm: () => void): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(message)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: onConfirm },
  ]);
}

export const PRIORITY_STYLES: Record<Priority, { bg: string; text: string }> = {
  low: { bg: 'bg-gray-100', text: 'text-gray-600' },
  medium: { bg: 'bg-amber-100', text: 'text-amber-700' },
  high: { bg: 'bg-red-100', text: 'text-red-700' },
};

export function PriorityChip({ priority }: { priority: Priority }) {
  const s = PRIORITY_STYLES[priority];
  return (
    <View className={`rounded-full px-2 py-0.5 ${s.bg}`}>
      <Text className={`text-xs font-medium capitalize ${s.text}`}>{priority}</Text>
    </View>
  );
}

export function RecurrenceBadge({ recurrence }: { recurrence?: Task['recurrence'] }) {
  if (!recurrence) return null;
  return (
    <View className="flex-row items-center rounded-md bg-blue-50 px-1.5 py-0.5">
      <Text className="text-xs text-blue-600">🔁 {recurrence}</Text>
    </View>
  );
}

/** Friendly relative-ish due date. Returns '' when no date. */
export function formatDue(due?: string): string {
  if (!due) return '';
  const d = new Date(due);
  if (Number.isNaN(d.getTime())) return due;
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startOfDue = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((startOfDue.getTime() - startOfToday.getTime()) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function isOverdue(task: Task): boolean {
  if (!task.due_at || task.status === 'done') return false;
  return new Date(task.due_at).getTime() < Date.now();
}

/* ─── provenance ─────────────────────────────────────────────────────────── */

/**
 * Where a task came from, when it wasn't the user asking the assistant directly.
 *
 * Other agents create PA tasks through `personal_assistant/service.create_tasks`,
 * which stamps each one with the originating agent and that agent's own id for
 * the thing the task is about. Both were already being returned by the API and
 * dropped on the floor here, so a roadmap topic and a job follow-up arrived in
 * the list looking like tasks the user had typed and forgotten.
 *
 * The `source_ref` formats are the ones those agents mint — see
 * `learning_tracker/service.roadmap_task_specs` and `job_helper/service` — and a
 * ref that doesn't parse degrades to a chip with no link rather than to a route
 * that goes nowhere.
 */
const SOURCES: Record<
  string,
  { label: string; icon: string; href: (ref?: string) => string | null }
> = {
  learning_tracker: {
    label: 'Learning',
    icon: '📚',
    // `{roadmapId}:{topicId}` — the same pair the digest notification routes on.
    href: (ref) => {
      const [roadmapId, topicId] = (ref ?? '').split(':');
      return roadmapId && topicId
        ? `/learning/${encodeURIComponent(roadmapId)}/${encodeURIComponent(topicId)}`
        : '/learning';
    },
  },
  job_helper: {
    label: 'Job Helper',
    icon: '💼',
    // `{applicationId}:{title}` — the title half is only there to keep the ref
    // unique per follow-up, so it is split off and discarded.
    href: (ref) => {
      const applicationId = (ref ?? '').split(':')[0];
      return applicationId
        ? `/job-helper/application/${encodeURIComponent(applicationId)}`
        : '/job-helper/applications';
    },
  },
  // A task the supervisor created mid-conversation on another skill's behalf.
  agent_handoff: { label: 'Assistant', icon: '🪄', href: () => '/assistant' },
};

/** A tappable badge naming the agent a task came from. Renders nothing for the
 *  ordinary case — a task the user asked for themselves. */
export function SourceChip({ task }: { task: Task }) {
  const router = useRouter();
  const meta = task.source ? SOURCES[task.source] : undefined;
  if (!meta) return null;

  const href = meta.href(task.source_ref);
  const body = (
    <View className="flex-row items-center rounded-md bg-indigo-50 px-1.5 py-0.5">
      <Text className="text-xs text-indigo-700">
        {meta.icon} {meta.label}
      </Text>
    </View>
  );

  if (!href) return body;
  return (
    <TouchableOpacity
      onPress={() => router.push(href as any)}
      activeOpacity={0.7}
      accessibilityRole="link"
      accessibilityLabel={`Open in ${meta.label}`}>
      {body}
    </TouchableOpacity>
  );
}

/* ─── list shaping ───────────────────────────────────────────────────────── */

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

/** Sort in place-safe fashion (returns a new array). The API only ever sorts by
 *  `created_at` descending, so anything else is this function's job. */
export function sortTasks(tasks: Task[], key: SortKey): Task[] {
  const sorted = [...tasks];
  if (key === 'priority') {
    sorted.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
  } else if (key === 'due') {
    // Undated tasks sort last rather than first: a task with no due date is not
    // urgent, and Infinity keeps them together at the bottom in creation order.
    const at = (t: Task) => {
      const time = t.due_at ? new Date(t.due_at).getTime() : NaN;
      return Number.isNaN(time) ? Infinity : time;
    };
    sorted.sort((a, b) => at(a) - at(b));
  }
  // 'created' is the order the server already returned.
  return sorted;
}

/** Case-insensitive match over the fields a person would expect to search. */
export function matchesQuery(task: Task, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return task.title.toLowerCase().includes(q) || (task.details ?? '').toLowerCase().includes(q);
}
