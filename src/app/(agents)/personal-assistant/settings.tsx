import {
  DigestCard,
  PendingDeleteCard,
} from '@/features/personal-assistant/components/DigestCards';
import {
  useApprovals,
  useDigestTrigger,
  useSetTrigger,
  useToggleDigest,
} from '@/features/personal-assistant/queries';
import { usePersonalAssistantStore } from '@/features/personal-assistant/store';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  RefreshControl,
  ScrollView,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

/** Every hour the scheduler can fire on — it sweeps hourly, so there is no
 *  minute to offer. */
const HOURS = Array.from({ length: 24 }, (_, i) => i);

const formatHour = (hour: number): string => {
  const at = new Date();
  at.setHours(hour, 0, 0, 0);
  return at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

/**
 * The device's IANA zone, or '' where the runtime can't say.
 *
 * Read once at module scope: it does not change while the screen is open, and
 * `resolvedOptions()` is not free.
 */
const deviceZone = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
})();

/** "tomorrow at 8:00 AM" — what the user gets from the digest being on. */
function describeNextRun(iso: string | null): string {
  if (!iso) return '';
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const today = new Date();
  const sameDay =
    at.getFullYear() === today.getFullYear() &&
    at.getMonth() === today.getMonth() &&
    at.getDate() === today.getDate();
  const time = at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `Next: today at ${time}`;
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow =
    at.getFullYear() === tomorrow.getFullYear() &&
    at.getMonth() === tomorrow.getMonth() &&
    at.getDate() === tomorrow.getDate();
  if (isTomorrow) return `Next: tomorrow at ${time}`;
  return `Next: ${at.toLocaleDateString(undefined, { weekday: 'long' })} at ${time}`;
}

export default function PASettingsScreen() {
  const router = useRouter();

  // Server state — read from the server rather than assumed. The switch below
  // used to be initialised to `false` on every launch, so anyone who had turned
  // the digest on saw it as off and their next tap turned it back off.
  const trigger = useDigestTrigger();
  const toggleDigest = useToggleDigest();
  const setTrigger = useSetTrigger();
  const approvals = useApprovals();
  const [editingHour, setEditingHour] = useState(false);

  // Local device state stays in the store — it is not something the server
  // knows about.
  const { remindersEnabled, remindersScheduled, setRemindersEnabled } = usePersonalAssistantStore();

  const [remindersBusy, setRemindersBusy] = useState(false);
  const [remindersNote, setRemindersNote] = useState('');

  const handleRemindersToggle = async (next: boolean) => {
    setRemindersBusy(true);
    setRemindersNote('');
    try {
      const ok = await setRemindersEnabled(next);
      // The switch stays where the user found it when the OS said no — flipping
      // it on regardless would promise notifications that cannot be delivered.
      if (!ok) {
        setRemindersNote('Notifications are turned off for this app in your device settings.');
      }
    } finally {
      setRemindersBusy(false);
    }
  };

  const digestEnabled = trigger.data?.enabled ?? false;
  const rows = approvals.data ?? [];
  const digests = rows.filter((r) => r.action_type === 'pa_digest');
  const pendingDeletes = rows.filter((r) => r.action_type === 'pa_delete_task');

  const refreshing = trigger.isFetching || approvals.isFetching;

  return (
    <View className="flex-1 bg-gray-50">
      <View className="border-b border-gray-200 bg-white px-5 py-4">
        <TouchableOpacity onPress={() => router.back()} className="mb-2">
          <Text className="text-sm text-violet-600">← Assistant</Text>
        </TouchableOpacity>
        <Text className="text-xl font-bold text-gray-900">Settings</Text>
      </View>

      <ScrollView
        className="flex-1 p-4"
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing && (!!trigger.data || rows.length > 0)}
            onRefresh={() => {
              trigger.refetch();
              approvals.refetch();
            }}
          />
        }>
        {/* Daily digest */}
        <View className="mb-4 rounded-xl border border-gray-200 bg-white p-4">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-4">
              <Text className="text-sm font-semibold text-gray-900">Daily task digest</Text>
              <Text className="mt-0.5 text-xs leading-relaxed text-gray-500">
                A summary of your tasks each day
                {trigger.data ? ` at ${formatHour(trigger.data.schedule_hour)}` : ''}.
              </Text>
              {digestEnabled && !!trigger.data?.next_run_at && (
                <Text className="mt-1 text-xs font-medium text-violet-600">
                  {describeNextRun(trigger.data.next_run_at)}
                </Text>
              )}
            </View>
            {/* Held until the server has answered: a switch rendered from a
                guess is what this screen is being fixed for. */}
            {trigger.isPending || toggleDigest.isPending ? (
              <ActivityIndicator size="small" />
            ) : (
              <Switch
                value={digestEnabled}
                onValueChange={() => toggleDigest.mutate()}
                trackColor={{ true: '#7c3aed', false: '#e5e7eb' }}
                thumbColor="#ffffff"
                accessibilityLabel="Toggle daily task digest"
              />
            )}
          </View>

          {trigger.isError && (
            <View className="mt-2 flex-row items-center justify-between">
              <Text className="flex-1 text-xs text-red-700">
                Couldn’t read your digest setting.
              </Text>
              <TouchableOpacity onPress={() => trigger.refetch()} accessibilityRole="button">
                <Text className="text-xs font-medium text-red-600">Retry</Text>
              </TouchableOpacity>
            </View>
          )}
          {toggleDigest.isError && (
            <Text className="mt-2 text-xs text-red-700">
              That didn’t save — the switch has been put back.
            </Text>
          )}

          {/* Delivery time. The scheduler has always fired at each user's own
              hour in their own zone; nothing ever let them pick either. */}
          {digestEnabled && !!trigger.data && (
            <View className="mt-3 border-t border-gray-100 pt-3">
              <View className="mb-2 flex-row items-center justify-between">
                <Text className="text-xs font-semibold text-gray-500">Delivery time</Text>
                <TouchableOpacity
                  onPress={() => setEditingHour((v) => !v)}
                  accessibilityRole="button">
                  <Text className="text-xs font-medium text-violet-600">
                    {editingHour ? 'Done' : 'Change'}
                  </Text>
                </TouchableOpacity>
              </View>

              {editingHour && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  className="mb-2"
                  contentContainerStyle={{ gap: 8 }}>
                  {HOURS.map((hour) => (
                    <TouchableOpacity
                      key={hour}
                      onPress={() => {
                        setEditingHour(false);
                        // The zone rides along with the hour. A row that has
                        // never had one defaults to UTC server-side, which is
                        // how "8am" has been arriving at 8am UTC.
                        setTrigger.mutate({ schedule_hour: hour, timezone: deviceZone });
                      }}
                      className={`rounded-full border px-3 py-1.5 ${
                        trigger.data?.schedule_hour === hour
                          ? 'border-violet-300 bg-violet-50'
                          : 'border-gray-200 bg-white'
                      }`}
                      activeOpacity={0.7}
                      accessibilityRole="button">
                      <Text
                        className={`text-xs font-medium ${
                          trigger.data?.schedule_hour === hour ? 'text-violet-700' : 'text-gray-500'
                        }`}>
                        {formatHour(hour)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              <Text className="text-xs text-gray-500">
                {formatHour(trigger.data.schedule_hour)} · {trigger.data.timezone}
              </Text>

              {/* A zone the user never chose is the difference between 8am and
                  the middle of the night, so it is worth saying out loud. */}
              {!!deviceZone && trigger.data.timezone !== deviceZone && (
                <TouchableOpacity
                  onPress={() => setTrigger.mutate({ timezone: deviceZone })}
                  disabled={setTrigger.isPending}
                  className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5"
                  activeOpacity={0.7}
                  accessibilityRole="button">
                  <Text className="text-xs leading-relaxed text-amber-800">
                    Scheduled in {trigger.data.timezone}, but this device is in {deviceZone}. Tap to
                    use {deviceZone}.
                  </Text>
                </TouchableOpacity>
              )}

              {setTrigger.isError && (
                <Text className="mt-2 text-xs text-red-700">Couldn’t save that schedule.</Text>
              )}
            </View>
          )}
        </View>

        {/*
          Per-task reminders, scheduled on the device.

          Distinct from the digest above, which is one server push summarising
          everything at 8am. A task due at 4pm is unhelped by that: by the time
          it matters the notification is eight hours old. Hidden on web, where
          scheduled local notifications have no implementation.
        */}
        {Platform.OS !== 'web' && (
          <View className="mb-4 rounded-xl border border-gray-200 bg-white p-4">
            <View className="flex-row items-center justify-between">
              <View className="flex-1 pr-4">
                <Text className="text-sm font-semibold text-gray-900">Due-date reminders</Text>
                <Text className="mt-0.5 text-xs leading-relaxed text-gray-500">
                  A notification on this device when each task falls due.
                  {remindersEnabled && remindersScheduled > 0
                    ? ` ${remindersScheduled} scheduled.`
                    : ''}
                </Text>
              </View>
              {remindersBusy ? (
                <ActivityIndicator size="small" />
              ) : (
                <Switch
                  value={remindersEnabled}
                  onValueChange={handleRemindersToggle}
                  trackColor={{ true: '#7c3aed', false: '#e5e7eb' }}
                  thumbColor="#ffffff"
                  accessibilityLabel="Toggle due-date reminders"
                />
              )}
            </View>
            {!!remindersNote && (
              <Text className="mt-2 text-xs leading-relaxed text-amber-700">{remindersNote}</Text>
            )}
          </View>
        )}

        {/* What the assistant has learned */}
        <TouchableOpacity
          onPress={() => router.push('/personal-assistant/memory' as any)}
          className="mb-4 flex-row items-center justify-between rounded-xl border border-gray-200 bg-white p-4"
          activeOpacity={0.7}
          accessibilityRole="button">
          <View className="flex-1 pr-4">
            <Text className="text-sm font-semibold text-gray-900">What the assistant knows</Text>
            <Text className="mt-0.5 text-xs leading-relaxed text-gray-500">
              Your learned profile, what you’ve completed, and what you’ve researched.
            </Text>
          </View>
          <Text className="text-sm text-gray-400">→</Text>
        </TouchableOpacity>

        {/* Anything still awaiting a decision, then the digest archive. */}
        {pendingDeletes.length > 0 && (
          <View className="mb-4">
            <Text className="mb-2 text-xs font-bold tracking-wide text-gray-500 uppercase">
              Awaiting you · {pendingDeletes.length}
            </Text>
            {pendingDeletes.map((approval) => (
              <PendingDeleteCard key={approval.id} approval={approval} />
            ))}
          </View>
        )}

        <View>
          <View className="mb-2 flex-row items-center justify-between">
            <Text className="text-xs font-bold tracking-wide text-gray-500 uppercase">
              Past digests
            </Text>
            {approvals.isFetching && <ActivityIndicator size="small" />}
          </View>

          {approvals.isPending && (
            <View className="items-center py-6">
              <ActivityIndicator />
            </View>
          )}

          {approvals.isError && !approvals.isPending && (
            <View className="rounded-xl border border-red-200 bg-red-50 p-4">
              <Text className="mb-2 text-sm text-red-700">Couldn’t load your inbox.</Text>
              <TouchableOpacity onPress={() => approvals.refetch()} accessibilityRole="button">
                <Text className="text-sm font-medium text-red-600">Retry</Text>
              </TouchableOpacity>
            </View>
          )}

          {!approvals.isPending && !approvals.isError && digests.length === 0 && (
            <View className="items-center rounded-xl border border-dashed border-gray-300 bg-white p-8">
              <Text className="mb-2 text-3xl">📭</Text>
              <Text className="text-sm font-semibold text-gray-900">No digests yet</Text>
              <Text className="mt-1 text-center text-xs text-gray-500">
                {digestEnabled
                  ? 'Your first one arrives at the next scheduled time.'
                  : 'Turn the daily digest on to start receiving them.'}
              </Text>
            </View>
          )}

          {digests.map((approval) => (
            <DigestCard key={approval.id} approval={approval} />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
