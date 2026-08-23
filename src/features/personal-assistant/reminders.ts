/**
 * On-device reminders for tasks that have a due date.
 *
 * The server already sends one push a day — the 8am digest raised by
 * `personal_assistant/triggers.py`. That is a summary of everything at once,
 * which is the wrong shape for a task due at 4pm: by the time it matters the
 * notification is eight hours old and buried. This schedules a local
 * notification per task instead, at the moment the task is actually due.
 *
 * Local, not push, and deliberately so — the due date is already on the device,
 * the delivery time is known, and nothing here needs the backend to grow an
 * endpoint or the scheduler to grow a job.
 *
 * Reconciliation is wholesale rather than incremental: `syncTaskReminders`
 * cancels everything this module owns and re-schedules from the task list it is
 * given. Tasks change underneath us in ways this module can't observe — the
 * agent completes one mid-conversation, a digest push lands, another device
 * edits a due date — so diffing against remembered state would drift. Cancelling
 * and re-adding a handful of notifications is cheap and always correct.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { ANDROID_CHANNEL_ID } from '../notifications/push';
import type { Task } from './types';

/** Marks the notifications this module owns, so reconciliation can cancel its
 *  own scheduled reminders without touching anything else the app schedules. */
const PREFIX = 'pa-task-';

const identifierFor = (taskId: string) => `${PREFIX}${taskId}`;

/**
 * iOS keeps at most 64 pending local notifications per app and silently drops
 * the rest, so the horizon is capped well under that — the soonest tasks are
 * the ones a reminder helps with, and a backlog 30 deep is a planning problem
 * rather than a notification problem.
 */
const MAX_SCHEDULED = 30;

/**
 * When a due date carries no time of day.
 *
 * Dates extracted from "remind me Friday" land on midnight, and a notification
 * at 00:00 arrives while the phone is face-down on a nightstand — read, if at
 * all, the following afternoon. 9am local is the first moment the reminder can
 * still be acted on.
 */
const DEFAULT_HOUR = 9;

/** When this reminder should actually fire, or null if that moment has passed. */
export function reminderTimeFor(task: Task): Date | null {
  if (!task.due_at || task.status === 'done') return null;
  const due = new Date(task.due_at);
  if (Number.isNaN(due.getTime())) return null;

  const at = new Date(due);
  if (at.getHours() === 0 && at.getMinutes() === 0 && at.getSeconds() === 0) {
    at.setHours(DEFAULT_HOUR, 0, 0, 0);
  }
  return at.getTime() > Date.now() ? at : null;
}

/**
 * Asks for notification permission, returning whether reminders can be
 * scheduled at all.
 *
 * Called when the user turns reminders on rather than at launch: a permission
 * prompt is only persuasive next to the thing it is for, and declining one
 * asked out of context is a decision iOS will not offer to revisit.
 */
export async function ensureReminderPermission(): Promise<boolean> {
  // Scheduled local notifications have no web implementation — the toggle is
  // hidden there, and this is the second line of defence.
  if (Platform.OS === 'web') return false;

  if (Platform.OS === 'android') {
    // The same channel the push notifications use. A notification posted to a
    // channel that doesn't exist is delivered at default importance, which
    // raises no banner — indistinguishable from one that never arrived.
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: 'Default',
      importance: Notifications.AndroidImportance.MAX,
    });
  }

  const { status } = await Notifications.getPermissionsAsync();
  if (status === 'granted') return true;
  return (await Notifications.requestPermissionsAsync()).status === 'granted';
}

/** Cancels every reminder this module has scheduled, leaving other scheduled
 *  notifications alone. */
export async function cancelAllTaskReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((n) => n.identifier.startsWith(PREFIX))
        .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {}))
    );
  } catch {
    // Best-effort: a reminder that outlives its task is noise, not damage.
  }
}

/**
 * Brings scheduled reminders in line with `tasks`.
 *
 * @param tasks the full list to schedule from. Completed and undated tasks are
 *   skipped here rather than by the caller, so passing everything is correct.
 * @param enabled the user's preference. Passing `false` is the off switch: it
 *   clears what is scheduled and adds nothing, which is also what sign-out and
 *   a revoked permission need.
 * @returns how many reminders are now scheduled.
 */
export async function syncTaskReminders(tasks: Task[], enabled: boolean): Promise<number> {
  if (Platform.OS === 'web') return 0;

  await cancelAllTaskReminders();
  if (!enabled) return 0;

  const due = tasks
    .map((task) => ({ task, at: reminderTimeFor(task) }))
    .filter((entry): entry is { task: Task; at: Date } => entry.at !== null)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX_SCHEDULED);

  let scheduled = 0;
  for (const { task, at } of due) {
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: identifierFor(task.id),
        content: {
          title: task.priority === 'high' ? '🔴 Task due' : 'Task due',
          body: task.title,
          // `pa_task_due` is routed to this task's detail screen — see
          // `features/notifications/routes`.
          data: { type: 'pa_task_due', taskId: task.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: at,
          channelId: ANDROID_CHANNEL_ID,
        },
      });
      scheduled += 1;
    } catch {
      // One task failing to schedule must not cost the rest of the list.
    }
  }
  return scheduled;
}
