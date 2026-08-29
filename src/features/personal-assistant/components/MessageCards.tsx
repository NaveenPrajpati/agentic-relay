/** Rich cards rendered inside assistant chat bubbles. */
import { useRouter } from 'expo-router';
import { ActivityIndicator, Linking, Text, TouchableOpacity, View } from 'react-native';
import type {
  AgendaBuckets,
  DeleteProposal,
  Note,
  PlanResult,
  ResearchResult,
  ReviewResult,
  Task,
} from '../types';
import { formatDue, PriorityChip, RecurrenceBadge } from './common';

/**
 * A task inside a chat card.
 *
 * Tappable, which it wasn't: the agent would answer "added — call the dentist,
 * high priority" and the row it drew was a dead end. Everything you might want
 * next — a due date, the details, deleting it — was two screens away through
 * the nav bar, even though the task was right there on the line you were
 * reading.
 */
function TaskLine({ task }: { task: Task }) {
  const router = useRouter();
  const done = task.status === 'done';
  return (
    <TouchableOpacity
      onPress={() => router.push(`/personal-assistant/task/${task.id}` as any)}
      className="mb-2 flex-row items-center gap-2"
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`Open ${task.title}`}>
      <Text className="text-sm">{done ? '✅' : '⬜️'}</Text>
      <Text
        className={`flex-1 text-sm ${done ? 'text-gray-400 line-through' : 'text-gray-800'}`}
        numberOfLines={2}>
        {task.title}
      </Text>
      <RecurrenceBadge recurrence={task.recurrence} />
      {!!task.due_at && <Text className="text-xs text-gray-400">{formatDue(task.due_at)}</Text>}
      <PriorityChip priority={task.priority} />
    </TouchableOpacity>
  );
}

export function TaskListCard({ title, tasks }: { title: string; tasks: Task[] }) {
  if (!tasks.length) return null;
  return (
    <View className="rounded-xl border border-gray-200 bg-white p-4">
      <Text className="mb-3 text-xs font-semibold tracking-wide text-gray-500 uppercase">
        {title} · {tasks.length}
      </Text>
      {tasks.map((t) => (
        <TaskLine key={t.id} task={t} />
      ))}
    </View>
  );
}

export function AgendaCard({ agenda }: { agenda: AgendaBuckets }) {
  const sections: { key: keyof AgendaBuckets; label: string; tint: string }[] = [
    { key: 'overdue', label: 'Overdue', tint: 'text-red-600' },
    { key: 'today', label: 'Today', tint: 'text-violet-600' },
    { key: 'upcoming', label: 'Upcoming', tint: 'text-blue-600' },
  ];
  return (
    <View className="rounded-xl border border-gray-200 bg-white p-4">
      <Text className="mb-3 text-xs font-semibold tracking-wide text-gray-500 uppercase">
        Agenda
      </Text>
      {sections.map(({ key, label, tint }) => {
        const items = agenda[key] ?? [];
        return (
          <View key={key} className="mb-3">
            <Text className={`mb-1.5 text-sm font-semibold ${tint}`}>
              {label} · {items.length}
            </Text>
            {items.length === 0 ? (
              <Text className="text-xs text-gray-400">Nothing here</Text>
            ) : (
              items.map((t) => <TaskLine key={t.id} task={t} />)
            )}
          </View>
        );
      })}
    </View>
  );
}

export function ResearchCard({ research }: { research: ResearchResult }) {
  return (
    <View className="rounded-xl border border-blue-100 bg-blue-50 p-4">
      <Text className="mb-1.5 text-xs font-semibold tracking-wide text-blue-600 uppercase">
        Research
      </Text>
      <Text className="mb-3 text-sm leading-relaxed text-gray-800">{research.summary}</Text>

      {research.key_points?.length > 0 && (
        <View className="mb-3">
          {research.key_points.map((point, i) => (
            <View key={i} className="mb-1 flex-row gap-2">
              <Text className="text-sm text-blue-600">•</Text>
              <Text className="flex-1 text-sm text-gray-700">{point}</Text>
            </View>
          ))}
        </View>
      )}

      {research.sources?.length > 0 && (
        <View>
          <Text className="mb-1 text-xs font-semibold text-gray-500">Sources</Text>
          {research.sources.map((src, i) => (
            <TouchableOpacity
              key={i}
              accessibilityRole="link"
              onPress={() => Linking.openURL(src).catch(() => {})}>
              <Text className="mb-1 text-sm text-blue-700 underline" numberOfLines={1}>
                {src}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </View>
  );
}

/**
 * A time-blocked day, from the `plan` intent.
 *
 * The graph builds this from the pending tasks plus the learned `work_hours`
 * and `recurring_commitments`, and until this card existed the whole schedule
 * was discarded on arrival — the user saw only the sentence the synthesiser
 * wrote *about* the plan, with the plan itself thrown away.
 *
 * Blocks that name a task are tappable; breaks and buffers are not, which is
 * also how you can tell them apart at a glance.
 */
export function PlanCard({ plan }: { plan: PlanResult }) {
  const router = useRouter();
  if (!plan.blocks?.length && !plan.unscheduled?.length) return null;

  return (
    <View className="rounded-xl border border-violet-100 bg-violet-50 p-4">
      <Text className="mb-3 text-xs font-semibold tracking-wide text-violet-600 uppercase">
        Your day
      </Text>

      {plan.blocks.map((block, i) => {
        const row = (
          <View className="flex-row gap-3">
            {/* Fixed-width time column so the blocks read as a timeline rather
                than as a ragged list. */}
            <View className="w-24 shrink-0">
              <Text className="text-xs font-semibold text-violet-700">{block.start}</Text>
              <Text className="text-xs text-gray-400">{block.end}</Text>
            </View>
            <View className="flex-1 border-l border-violet-200 pl-3">
              <Text className="text-sm font-medium text-gray-900">{block.title}</Text>
              {!!block.reason && (
                <Text className="mt-0.5 text-xs text-gray-500">{block.reason}</Text>
              )}
            </View>
          </View>
        );

        return (
          <View key={`${block.start}-${i}`} className="mb-3">
            {block.task_id ? (
              <TouchableOpacity
                onPress={() => router.push(`/personal-assistant/task/${block.task_id}` as any)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Open ${block.title}`}>
                {row}
              </TouchableOpacity>
            ) : (
              row
            )}
          </View>
        );
      })}

      {/* Named, not dropped: a plan that quietly loses work is worse than one
          that admits the day was full. */}
      {plan.unscheduled?.length > 0 && (
        <View className="border-t border-violet-200 pt-2">
          <Text className="mb-1 text-xs font-semibold text-gray-500">Didn’t fit today</Text>
          {plan.unscheduled.map((title, i) => (
            <Text key={i} className="text-xs text-gray-600" numberOfLines={1}>
              · {title}
            </Text>
          ))}
        </View>
      )}

      {!!plan.notes && (
        <Text className="mt-2 text-xs leading-relaxed text-gray-500">{plan.notes}</Text>
      )}
    </View>
  );
}

/**
 * The weekly look-back, from the `review` intent.
 *
 * Built from tasks completed in the window plus `pa_completed_history` and
 * `pa_research_history` — two lists the graph has appended to since the feature
 * shipped and that nothing ever read back.
 */
export function ReviewCard({ review }: { review: ReviewResult }) {
  return (
    <View className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
      <View className="mb-2 flex-row items-center justify-between">
        <Text className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
          Your week
        </Text>
        <View className="rounded-full bg-white px-2 py-0.5">
          <Text className="text-xs font-medium text-emerald-700">
            {review.completed_count} done
          </Text>
        </View>
      </View>

      <Text className="mb-3 text-sm leading-relaxed text-gray-800">{review.summary}</Text>

      {review.highlights?.length > 0 && (
        <View className="mb-3">
          <Text className="mb-1 text-xs font-semibold text-gray-500">Highlights</Text>
          {review.highlights.map((item, i) => (
            <View key={i} className="mb-1 flex-row gap-2">
              <Text className="text-sm text-emerald-600">✓</Text>
              <Text className="flex-1 text-sm text-gray-700">{item}</Text>
            </View>
          ))}
        </View>
      )}

      {review.carry_over?.length > 0 && (
        <View className="border-t border-emerald-200 pt-2">
          <Text className="mb-1 text-xs font-semibold text-gray-500">Carrying over</Text>
          {review.carry_over.map((item, i) => (
            <Text key={i} className="text-xs text-gray-600">
              · {item}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

export function NotesCard({ notes }: { notes: Note[] }) {
  if (!notes.length) return null;
  return (
    <View className="rounded-xl border border-amber-100 bg-amber-50 p-4">
      <Text className="mb-2 text-xs font-semibold tracking-wide text-amber-600 uppercase">
        What I know
      </Text>
      {notes.map((n, i) => (
        <View key={i} className="mb-1.5 flex-row gap-2">
          <Text className="text-sm text-amber-600">•</Text>
          <Text className="flex-1 text-sm text-gray-700">{n.content}</Text>
        </View>
      ))}
    </View>
  );
}

export function SuggestionsCard({
  suggestions,
  onPick,
}: {
  suggestions: string[];
  onPick: (s: string) => void;
}) {
  if (!suggestions.length) return null;
  return (
    <View className="flex-row flex-wrap gap-2">
      {suggestions.map((s, i) => (
        <TouchableOpacity
          key={i}
          onPress={() => onPick(s)}
          className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5"
          activeOpacity={0.7}>
          <Text className="text-xs text-violet-700">{s}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

/** Inline Human-in-the-Loop delete confirmation. */
export function ApprovalCard({
  proposal,
  resolved,
  expired,
  busy,
  onApprove,
  onReject,
}: {
  proposal: DeleteProposal;
  resolved?: 'approved' | 'rejected';
  /** Restored from disk after the paused run was already gone. */
  expired?: boolean;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  return (
    <View className="rounded-xl border border-red-200 bg-red-50 p-4">
      <Text className="mb-2 text-xs font-semibold tracking-wide text-red-600 uppercase">
        Confirm deletion
      </Text>
      {/*
        The rule, above the rows it produced. A list of titles only lets someone
        check the rows the agent found; it gives them no way to notice the
        *filter* was wrong — which is the failure that matters here, because a
        dropped filter reads as a longer list rather than a wrong one.
      */}
      {!!proposal.scope && (
        <Text className="mb-2 text-sm font-medium text-red-700">{proposal.scope}</Text>
      )}
      {proposal.tasks.map((t) => (
        <View key={t.id} className="mb-1 flex-row gap-2">
          <Text className="text-sm text-red-500">🗑</Text>
          <Text className="flex-1 text-sm text-gray-800">{t.title}</Text>
        </View>
      ))}

      {resolved ? (
        <View className="mt-3 rounded-lg bg-white/70 py-2">
          <Text className="text-center text-sm font-medium text-gray-600 capitalize">
            {resolved === 'approved' ? '✓ Deleted' : '✕ Kept'}
          </Text>
        </View>
      ) : expired ? (
        // The paused graph run this card belonged to is gone, so the buttons
        // would only produce a 404. Say so instead of offering them.
        <View className="mt-3 rounded-lg bg-white/70 px-3 py-2">
          <Text className="text-center text-xs text-gray-500">
            This confirmation expired — ask again to delete these.
          </Text>
        </View>
      ) : (
        <View className="mt-3 flex-row gap-2">
          <TouchableOpacity
            onPress={onApprove}
            disabled={busy}
            accessibilityRole="button"
            className="flex-1 items-center rounded-lg bg-red-600 py-2.5"
            activeOpacity={0.8}>
            {busy ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <Text className="text-sm font-semibold text-white">Delete</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={onReject}
            disabled={busy}
            accessibilityRole="button"
            className="flex-1 items-center rounded-lg bg-gray-200 py-2.5"
            activeOpacity={0.8}>
            <Text className="text-sm font-medium text-gray-700">Keep</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
