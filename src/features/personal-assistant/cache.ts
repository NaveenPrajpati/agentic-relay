/**
 * What the Personal Assistant remembers between launches.
 *
 * The store backing the chat is memory-only, which means every cold start opens
 * on an empty thread — and, worse, on a *new* `thread_id`. That second part is
 * the real cost: the backend keys its LangGraph checkpoint on that id, so the
 * conversation history the graph uses to resolve "make that one high priority"
 * is discarded along with the bubbles on screen. Restarting the app silently
 * turned a follow-up into a non-sequitur.
 *
 * So this persists both halves — the rendered turns and the thread they belong
 * to — under one record, following the same shape as `features/learning/cache`:
 * flatten the live slice into something serialisable, keep store imports out of
 * here so the module can be tested on its own, and let the store decide when to
 * read and write.
 *
 * The cache is disposable by design. Every failure is swallowed, because losing
 * it costs an empty thread — exactly what the app did before — and there is no
 * user-facing place to report it from a state subscription.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ChatMessage } from './types';

/** Bumped when a field's *meaning* changes. An older record is dropped rather
 *  than migrated: it is a cache, and the next turn rebuilds it. */
const THREAD_VERSION = 1;

const THREAD_KEY = 'pa.cache.thread';

/**
 * How many turns are kept. The thread is replayed for the reader, not for the
 * model — the server holds the authoritative history — so this only has to be
 * deep enough to scroll back through, and shallow enough that a JSON parse on
 * launch stays off the critical path.
 */
export const MAX_PERSISTED_MESSAGES = 60;

export type StoredThread = {
  threadId: string;
  messages: ChatMessage[];
  savedAt: string;
};

/**
 * Writes the thread, dropping anything that only made sense live.
 *
 * A `streaming` bubble is the progress placeholder the store puts up between
 * node events and deletes on the terminal one. Persisting one would restore a
 * conversation permanently stuck on "Understanding your request…", so they are
 * filtered here rather than at every call site.
 */
export async function saveThread(threadId: string, messages: ChatMessage[]): Promise<void> {
  try {
    const durable = messages.filter((m) => !m.streaming).slice(-MAX_PERSISTED_MESSAGES);
    const stored: StoredThread & { version: number } = {
      version: THREAD_VERSION,
      threadId,
      messages: durable,
      savedAt: new Date().toISOString(),
    };
    await AsyncStorage.setItem(THREAD_KEY, JSON.stringify(stored));
  } catch {
    // Losing one write costs an empty thread on the next cold start.
  }
}

/**
 * Reads the last thread, or null when there is nothing usable — never written,
 * written by an incompatible build, or corrupt. The caller does the same thing
 * in all three cases: start a fresh conversation.
 */
export async function loadThread(): Promise<StoredThread | null> {
  try {
    const raw = await AsyncStorage.getItem(THREAD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredThread> & { version?: number };
    if (parsed.version !== THREAD_VERSION) return null;
    if (!parsed.threadId || !Array.isArray(parsed.messages)) return null;
    return {
      threadId: parsed.threadId,
      messages: parsed.messages,
      savedAt: parsed.savedAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Drops everything this module owns.
 *
 * Called on sign-out, for the same reason the Learning cache is: the thread
 * holds one account's conversation verbatim, and the next person to sign in on
 * this device must not be shown it.
 */
export async function clearPersonalAssistantCache(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([THREAD_KEY, REMINDERS_ENABLED_KEY]);
  } catch {
    // Nothing useful to do — the session is ending either way.
  }
}

/* ─── local reminders preference ─────────────────────────────────────────── */

const REMINDERS_ENABLED_KEY = 'pa.reminders.enabled';

/** Whether the user has opted into on-device due-date reminders. Defaults to
 *  off: scheduling notifications nobody asked for is the kind of thing an app
 *  only gets to do once. */
export async function loadRemindersEnabled(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(REMINDERS_ENABLED_KEY)) === 'true';
  } catch {
    return false;
  }
}

export async function saveRemindersEnabled(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(REMINDERS_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // The toggle still reflects the session; it just won't survive a restart.
  }
}
