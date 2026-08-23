/**
 * Rendering the approvals inbox.
 *
 * Every row `GET /approve` returns was previously drawn as the same one-line
 * fallback: the client read `a.type`, `a.title` and `a.tasks`, none of which the
 * server sends — the real fields are `action_type` and a nested `payload` — so
 * every read was undefined and every row rendered as the literal string
 * "Pending item".
 *
 * What was behind that string, for a digest, is the whole daily summary: the
 * composed text the push notification carried, the overdue/today/upcoming
 * counts, and a snapshot of the tasks as they stood when it ran. It has been
 * written to Mongo every morning by `personal_assistant/triggers.py` and thrown
 * away on arrival ever since.
 */
import { useRouter } from 'expo-router';
import { Text, TouchableOpacity, View } from 'react-native';

import type { DeleteApprovalPayload, DigestPayload, PendingApproval } from '../types';

/** Absolute date and time — a digest is identified by the morning it ran, and
 *  "2 days ago" is not a thing you can match against your own memory of it. */
function stamp(iso?: string): string {
  if (!iso) return '';
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  return at.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function CountPill({ label, value, tint }: { label: string; value: number; tint: string }) {
  if (!value) return null;
  return (
    <View className="rounded-full bg-white px-2 py-0.5">
      <Text className={`text-xs font-medium ${tint}`}>
        {value} {label}
      </Text>
    </View>
  );
}

/** One morning's digest, as it was composed and sent. */
export function DigestCard({ approval }: { approval: PendingApproval }) {
  const router = useRouter();
  const payload = (approval.payload ?? {}) as DigestPayload;
  const counts = payload.counts ?? {};
  const tasks = payload.tasks ?? [];
  const when = stamp(payload.generated_at ?? approval.created_at);

  return (
    <View className="mb-2 rounded-xl border border-gray-200 bg-gray-50 p-4">
      <View className="mb-1.5 flex-row items-center justify-between">
        <Text className="text-xs font-semibold tracking-wide text-violet-600 uppercase">
          Daily digest
        </Text>
        {!!when && <Text className="text-xs text-gray-400">{when}</Text>}
      </View>

      {!!payload.digest && (
        <Text className="mb-2 text-sm leading-relaxed text-gray-800">{payload.digest}</Text>
      )}

      <View className="mb-2 flex-row flex-wrap gap-1.5">
        <CountPill label="overdue" value={counts.overdue ?? 0} tint="text-red-600" />
        <CountPill label="today" value={counts.today ?? 0} tint="text-violet-600" />
        <CountPill label="upcoming" value={counts.upcoming ?? 0} tint="text-blue-600" />
        <CountPill label="undated" value={counts.no_date ?? 0} tint="text-gray-500" />
      </View>

      {/* The snapshot is of that morning, not of now, so it is shown as history
          — a few titles for recognition — rather than as a live task list you
          could tick off. The agenda is one tap away for the live version. */}
      {tasks.length > 0 && (
        <View className="border-t border-gray-200 pt-2">
          {tasks.slice(0, 3).map((task) => (
            <Text key={task.id} className="text-xs text-gray-500" numberOfLines={1}>
              · {task.title}
            </Text>
          ))}
          {tasks.length > 3 && (
            <Text className="mt-0.5 text-xs text-gray-400">
              and {tasks.length - 3} more that morning
            </Text>
          )}
        </View>
      )}

      <TouchableOpacity
        onPress={() => router.push('/personal-assistant/agenda' as any)}
        className="mt-2"
        activeOpacity={0.7}
        accessibilityRole="button">
        <Text className="text-xs font-medium text-violet-600">Open today’s agenda →</Text>
      </TouchableOpacity>
    </View>
  );
}

/**
 * A delete proposal still awaiting a decision.
 *
 * Not actionable here on purpose: resuming one means resuming the paused graph
 * run it belongs to, which is the chat thread's job and needs that thread's
 * `thread_id`. Saying so is more useful than a button that 404s.
 */
export function PendingDeleteCard({ approval }: { approval: PendingApproval }) {
  const payload = (approval.payload ?? {}) as DeleteApprovalPayload;
  const tasks = payload.tasks ?? [];
  const when = stamp(approval.created_at);

  return (
    <View className="mb-2 rounded-xl border border-red-200 bg-red-50 p-4">
      <View className="mb-1.5 flex-row items-center justify-between">
        <Text className="text-xs font-semibold tracking-wide text-red-600 uppercase">
          Awaiting confirmation
        </Text>
        {!!when && <Text className="text-xs text-gray-400">{when}</Text>}
      </View>

      <Text className="mb-2 text-sm text-gray-800">
        {tasks.length === 1
          ? 'A request to delete 1 task.'
          : `A request to delete ${tasks.length} tasks.`}
      </Text>

      {tasks.slice(0, 4).map((task) => (
        <Text key={task.id} className="text-xs text-gray-600" numberOfLines={1}>
          · {task.title}
        </Text>
      ))}

      <Text className="mt-2 text-xs leading-relaxed text-gray-500">
        Confirm or cancel this in the chat it started in.
      </Text>
    </View>
  );
}
