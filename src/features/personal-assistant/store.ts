/**
 * Single Zustand store for the Personal Assistant feature.
 *
 * Auth note: the app exposes the token via the `useAuth()` React context, but a
 * Zustand store can't call hooks. So screens push the current token in via
 * `setAuthToken` (wired once in the feature `_layout`), and actions keep the
 * clean `sendMessage(text)` / `loadTasks(filters)` signatures from the spec.
 *
 * All network access is delegated to `personalAssistantApi` — no fetch here.
 */
import { create } from 'zustand';
import { loadRemindersEnabled, loadThread, saveRemindersEnabled, saveThread } from './cache';
import * as api from './personalAssistantApi';
import { ensureReminderPermission, syncTaskReminders } from './reminders';
import type {
  Agenda,
  BulkTaskRequest,
  ChatMessage,
  DeleteProposal,
  Note,
  NotePatch,
  Priority,
  Task,
  TaskCreateInput,
  TaskFilters,
  TaskPatch,
  TaskStats,
} from './types';

const genId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

const errMsg = (e: any, fallback: string): string =>
  e?.response?.data?.detail ?? e?.message ?? fallback;

/** Human-friendly label for a graph node, shown live as the turn streams. */
const PA_STEP_LABELS: Record<string, string> = {
  load_memory: 'Loading your context…',
  classify_intent: 'Understanding your request…',
  todo_agent: 'Updating your tasks…',
  research_agent: 'Researching…',
  notes_agent: 'Saving to memory…',
  agenda_agent: 'Checking your agenda…',
  breakdown_agent: 'Breaking it down…',
  planner_agent: 'Planning your day…',
  review_agent: 'Looking back over your week…',
  synthesize: 'Wrapping up…',
};
const stepLabel = (node?: string): string => (node && PA_STEP_LABELS[node]) || 'Working…';

/** Applies `change` to a task wherever it appears in the parent → children map,
 *  leaving every other bucket referentially untouched. */
const patchSubtasks = (
  subtasks: Record<string, Task[]>,
  id: string,
  change: (task: Task) => Task
): Record<string, Task[]> => {
  let touched = false;
  const next = Object.fromEntries(
    Object.entries(subtasks).map(([parent, children]) => {
      if (!children.some((t) => t.id === id)) return [parent, children];
      touched = true;
      return [parent, children.map((t) => (t.id === id ? change(t) : t))];
    })
  );
  return touched ? next : subtasks;
};

/**
 * The new due date `days` from *today*, for snoozing.
 *
 * Relative to today rather than to the existing due date, which is the whole
 * point for the tasks people actually snooze: "tomorrow" on a task that went
 * overdue last week means tomorrow, not eight days ago plus one.
 *
 * The time of day survives the move, so a 4pm task snoozed to tomorrow is due
 * at 4pm. A task carrying no meaningful time — midnight, which is what a date
 * extracted from "on Friday" looks like — gets 9am instead.
 */
const shiftDue = (from: string | undefined, days: number): string => {
  const existing = from ? new Date(from) : null;
  const valid = existing && !Number.isNaN(existing.getTime()) ? existing : null;
  const next = new Date();
  next.setDate(next.getDate() + days);
  if (valid && (valid.getHours() !== 0 || valid.getMinutes() !== 0)) {
    next.setHours(valid.getHours(), valid.getMinutes(), 0, 0);
  } else {
    next.setHours(9, 0, 0, 0);
  }
  return next.toISOString();
};

interface PAState {
  // ── auth ──
  token: string | null;
  setAuthToken: (token: string | null) => void;

  // ── chat ──
  threadId: string;
  messages: ChatMessage[];
  chatLoading: boolean;
  pendingApproval: (DeleteProposal & { threadId: string }) | null;
  /** False until the persisted thread has been read from disk (or found absent),
   *  so the chat screen can tell "no conversation yet" from "not looked yet". */
  chatHydrated: boolean;
  hydrateChat: () => Promise<void>;
  sendMessage: (text: string) => Promise<void>;
  resolveApproval: (decision: 'approved' | 'rejected') => Promise<void>;
  newConversation: () => void;

  // ── tasks ──
  tasks: Task[];
  tasksLoading: boolean;
  tasksError: string;
  loadTasks: (filters?: TaskFilters) => Promise<void>;
  /** Fetch a single task (for deep-linked detail) and upsert it into `tasks`. */
  loadTask: (id: string) => Promise<Task | null>;
  /** Create a task directly — no agent turn. Returns the created task. */
  createTask: (input: TaskCreateInput) => Promise<Task>;
  updateTask: (id: string, patch: TaskPatch) => Promise<void>;
  /** Flip a task between pending and done. Replaces the old one-way
   *  `completeTask`: completing is reversible now — a task ticked off by
   *  mistake used to need the agent to undo it. */
  toggleTaskStatus: (id: string) => Promise<void>;
  /** Move a task's due date to `days` from today, keeping its time of day. */
  snoozeTask: (id: string, days: number) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  /**
   * Complete or delete many tasks in one request. `scope` lets the server
   * resolve the set — the sweeps ("everything overdue", "everything finished")
   * are defined by queries the client should not reproduce.
   * Returns how many were affected.
   */
  bulkTasks: (request: BulkTaskRequest) => Promise<number>;

  subtasks: Record<string, Task[]>;
  subtasksLoading: boolean;
  loadSubtasks: (id: string) => Promise<void>;

  // ── stats ──
  stats: TaskStats | null;
  statsLoading: boolean;
  loadStats: () => Promise<void>;

  // ── agenda ──
  agenda: Agenda | null;
  agendaLoading: boolean;
  agendaError: string;
  loadAgenda: () => Promise<void>;

  // ── notes ──
  notes: Note[];
  notesLoading: boolean;
  notesError: string;
  loadNotes: () => Promise<void>;
  addNote: (content: string, category?: string) => Promise<void>;
  /** Correct a remembered fact in place. */
  updateNote: (id: string, patch: NotePatch) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;

  // ── local due-date reminders ──
  remindersEnabled: boolean;
  remindersScheduled: number;
  /** Reads the saved preference and brings scheduled reminders in line with it. */
  hydrateReminders: () => Promise<void>;
  /** Turn reminders on or off. Returns false when the OS permission was refused,
   *  so the caller can leave the switch where the user found it. */
  setRemindersEnabled: (enabled: boolean) => Promise<boolean>;
}

export const usePersonalAssistantStore = create<PAState>((set, get) => ({
  // ── auth ──
  token: null,
  setAuthToken: (token) => set({ token }),

  // ── chat ──
  threadId: genId(),
  messages: [],
  chatLoading: false,
  pendingApproval: null,
  chatHydrated: false,

  hydrateChat: async () => {
    const stored = await loadThread();
    if (!stored) {
      set({ chatHydrated: true });
      return;
    }

    set((s) => {
      // A turn sent before the disk read finished is newer than anything here
      // by definition, so a live conversation is never overwritten by a stale
      // one. (AsyncStorage is a bridge round trip; the screen can beat it.)
      if (s.messages.length > 0) return { chatHydrated: true };

      // An unresolved approval cannot be resumed across a restart: the paused
      // graph run lives in the server's checkpointer, and `POST /approve`
      // answers 404 for a thread it can no longer find. Rendering the buttons
      // anyway would offer an action guaranteed to fail, so the card comes back
      // read-only and the user is told to ask again.
      const messages = s.messages.length
        ? s.messages
        : stored.messages.map((m) => (m.approval && !m.resolved ? { ...m, expired: true } : m));

      return {
        chatHydrated: true,
        threadId: stored.threadId,
        messages,
        // Same reasoning: nothing restored from disk is awaiting a decision.
        pendingApproval: null,
      };
    });
  },

  sendMessage: async (text) => {
    const { token, threadId } = get();
    const trimmed = text.trim();
    if (!trimmed) return;

    set((s) => ({
      messages: [...s.messages, { id: genId(), role: 'user', text: trimmed }],
      chatLoading: true,
    }));

    // A transient assistant bubble shows live per-node progress while the graph
    // runs; it's removed once a terminal event arrives so the existing done /
    // needs_approval handling can append the real reply unchanged.
    let progressId: string | null = null;
    const showProgress = (label: string) =>
      set((s) => {
        if (progressId) {
          return {
            messages: s.messages.map((m) => (m.id === progressId ? { ...m, text: label } : m)),
          };
        }
        progressId = genId();
        return {
          chatLoading: false,
          messages: [
            ...s.messages,
            { id: progressId, role: 'assistant', text: label, streaming: true },
          ],
        };
      });
    const clearProgress = () => {
      if (!progressId) return;
      const id = progressId;
      progressId = null;
      set((s) => ({ messages: s.messages.filter((m) => m.id !== id) }));
    };

    try {
      for await (const event of api.queryStream(token, { text: trimmed, thread_id: threadId })) {
        if (event.type === 'thread') {
          if (event.thread_id) set({ threadId: event.thread_id });
        } else if (event.type === 'step') {
          showProgress(stepLabel(event.node));
        } else if (event.type === 'needs_approval' && event.proposal) {
          clearProgress();
          set((s) => ({
            threadId: event.thread_id ?? s.threadId,
            pendingApproval: { ...event.proposal!, threadId: event.thread_id ?? s.threadId },
            messages: [
              ...s.messages,
              {
                id: genId(),
                role: 'assistant',
                text: 'Please confirm — this will permanently delete the following task(s).',
                approval: event.proposal,
              },
            ],
          }));
          return;
        } else if (event.type === 'done') {
          clearProgress();
          const result = event.result;
          set((s) => ({
            messages: [
              ...s.messages,
              {
                id: genId(),
                role: 'assistant',
                text: result?.response ?? '',
                result,
              },
            ],
          }));
          // A turn that changed the task list has already changed it server-side;
          // refresh the views built from it so a task added in chat is present
          // on Tasks and Agenda without a manual pull.
          if (result?.todos?.length || result?.subtasks?.length) {
            get().loadTasks();
            get().loadStats();
          }
          return;
        } else if (event.type === 'error') {
          throw new Error(event.message ?? 'Stream error');
        }
      }
    } catch (e: any) {
      clearProgress();
      const text = errMsg(e, 'Something went wrong. Please try again.');
      set((s) => ({
        messages: [...s.messages, { id: genId(), role: 'assistant', text, isError: true }],
      }));
    } finally {
      set({ chatLoading: false });
      // Written once per turn, at the only points the thread is settled. The
      // progress bubbles in between are filtered out by `saveThread` anyway,
      // and persisting each of them would be a disk write per graph node.
      saveThread(get().threadId, get().messages);
    }
  },

  resolveApproval: async (decision) => {
    const { token, pendingApproval } = get();
    if (!pendingApproval) return;

    set({ chatLoading: true });
    // Lock the inline card immediately.
    set((s) => ({
      messages: s.messages.map((m) =>
        m.approval && !m.resolved ? { ...m, resolved: decision } : m
      ),
    }));

    try {
      const result = await api.approve(token, pendingApproval.threadId, decision);
      set((s) => ({
        pendingApproval: null,
        messages: [
          ...s.messages,
          { id: genId(), role: 'assistant', text: result.response ?? '', result },
        ],
      }));
      // A delete may have happened — refresh task-derived views.
      if (decision === 'approved') {
        get().loadTasks();
        get().loadStats();
      }
    } catch (e: any) {
      // Roll the card back to unresolved so the user can retry.
      set((s) => ({
        messages: s.messages
          .map((m) => (m.resolved ? { ...m, resolved: undefined } : m))
          .concat({
            id: genId(),
            role: 'assistant',
            text: errMsg(e, 'Could not resolve this approval — it may have expired.'),
            isError: true,
          }),
      }));
    } finally {
      set({ chatLoading: false });
      saveThread(get().threadId, get().messages);
    }
  },

  newConversation: () => {
    const threadId = genId();
    set({ messages: [], threadId, pendingApproval: null, chatLoading: false });
    // Overwrite rather than leave the old thread on disk, or "New chat"
    // would be undone by the next cold start.
    saveThread(threadId, []);
  },

  // ── tasks ──
  tasks: [],
  tasksLoading: false,
  tasksError: '',
  loadTasks: async (filters = {}) => {
    set({ tasksLoading: true, tasksError: '' });
    try {
      const tasks = await api.getTasks(get().token, filters);
      set({ tasks });
      // Reminders are reconciled from whatever list is in hand, but only when
      // that list is a superset of the pending tasks. A load filtered to `done`
      // or to one priority is a view, not the whole picture, and syncing from
      // it would cancel reminders for everything outside the filter.
      if (!filters.priority && filters.status !== 'done') syncReminders(tasks);
    } catch (e: any) {
      set({ tasksError: errMsg(e, 'Failed to load tasks.') });
    } finally {
      set({ tasksLoading: false });
    }
  },

  loadTask: async (id) => {
    set({ tasksLoading: true, tasksError: '' });
    try {
      const task = await api.getTask(get().token, id);
      set((s) => ({
        tasks: s.tasks.some((t) => t.id === id)
          ? s.tasks.map((t) => (t.id === id ? task : t))
          : [...s.tasks, task],
      }));
      return task;
    } catch (e: any) {
      set({ tasksError: errMsg(e, 'Failed to load task.') });
      return null;
    } finally {
      set({ tasksLoading: false });
    }
  },

  createTask: async (input) => {
    try {
      const task = await api.createTask(get().token, input);
      // Prepended rather than refetched: the list is sorted newest-first, so
      // this is where the server would put it, and the row appears in the same
      // frame the sheet closes.
      set((s) => ({ tasks: [task, ...s.tasks] }));
      get().loadStats();
      if (task.due_at) syncReminders(get().tasks);
      return task;
    } catch (e: any) {
      throw new Error(errMsg(e, 'Failed to create task.'));
    }
  },

  updateTask: async (id, patch) => {
    const prev = get().tasks;
    const prevSubtasks = get().subtasks;
    // Optimistic, in both places a task can be on screen at once: the list and
    // the subtask block of whichever parent it belongs to. Updating only
    // `tasks` used to leave a subtask ticked off on the detail screen still
    // showing as pending under its parent.
    set({
      tasks: prev.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      subtasks: patchSubtasks(prevSubtasks, id, (t) => ({ ...t, ...patch })),
    });
    try {
      const updated = await api.updateTask(get().token, id, patch);
      set((s) => ({
        tasks: s.tasks.map((t) => (t.id === id ? updated : t)),
        subtasks: patchSubtasks(s.subtasks, id, () => updated),
      }));
      // A changed due date or status changes when — or whether — this task
      // should announce itself.
      if (patch.due_at !== undefined || patch.status) syncReminders(get().tasks);
    } catch (e: any) {
      set({ tasks: prev, subtasks: prevSubtasks }); // rollback
      throw new Error(errMsg(e, 'Failed to update task.'));
    }
  },

  toggleTaskStatus: async (id) => {
    const current =
      get().tasks.find((t) => t.id === id) ??
      Object.values(get().subtasks)
        .flat()
        .find((t) => t.id === id);
    if (!current) return;
    await get().updateTask(id, { status: current.status === 'done' ? 'pending' : 'done' });
  },

  snoozeTask: async (id, days) => {
    const current = get().tasks.find((t) => t.id === id);
    await get().updateTask(id, { due_at: shiftDue(current?.due_at, days) });
  },

  deleteTask: async (id) => {
    const prev = get().tasks;
    const prevSubtasks = get().subtasks;
    set({
      tasks: prev.filter((t) => t.id !== id),
      subtasks: Object.fromEntries(
        Object.entries(prevSubtasks).map(([parent, children]) => [
          parent,
          children.filter((t) => t.id !== id),
        ])
      ),
    }); // optimistic
    try {
      await api.deleteTask(get().token, id);
      syncReminders(get().tasks);
    } catch (e: any) {
      set({ tasks: prev, subtasks: prevSubtasks }); // rollback
      throw new Error(errMsg(e, 'Failed to delete task.'));
    }
  },

  bulkTasks: async (request) => {
    try {
      const result = await api.bulkTasks(get().token, request);
      // Refetched rather than patched in place. A scope sweep resolves its set
      // server-side so the client doesn't know which rows went, and completing
      // recurring tasks mints replacements that only the server can name.
      await get().loadTasks();
      get().loadStats();
      return result.completed ?? result.deleted ?? 0;
    } catch (e: any) {
      throw new Error(errMsg(e, 'Bulk action failed.'));
    }
  },

  subtasks: {},
  subtasksLoading: false,
  loadSubtasks: async (id) => {
    set({ subtasksLoading: true });
    try {
      const children = await api.getSubtasks(get().token, id);
      set((s) => ({ subtasks: { ...s.subtasks, [id]: children } }));
    } catch {
      set((s) => ({ subtasks: { ...s.subtasks, [id]: [] } }));
    } finally {
      set({ subtasksLoading: false });
    }
  },

  // ── stats ──
  stats: null,
  statsLoading: false,
  loadStats: async () => {
    set({ statsLoading: true });
    try {
      const stats = await api.getStats(get().token);
      set({ stats });
    } catch {
      /* stats are non-critical — fail silently */
    } finally {
      set({ statsLoading: false });
    }
  },

  // ── agenda ──
  agenda: null,
  agendaLoading: false,
  agendaError: '',
  loadAgenda: async () => {
    set({ agendaLoading: true, agendaError: '' });
    try {
      const agenda = await api.getAgenda(get().token);
      set({ agenda });
      // The agenda *is* the pending set, bucketed — the exact list reminders
      // are scheduled from, already fetched.
      syncReminders(Object.values(agenda.buckets).flat());
    } catch (e: any) {
      set({ agendaError: errMsg(e, 'Failed to load agenda.') });
    } finally {
      set({ agendaLoading: false });
    }
  },

  // ── notes ──
  notes: [],
  notesLoading: false,
  notesError: '',
  loadNotes: async () => {
    set({ notesLoading: true, notesError: '' });
    try {
      const notes = await api.getNotes(get().token);
      set({ notes });
    } catch (e: any) {
      set({ notesError: errMsg(e, 'Failed to load notes.') });
    } finally {
      set({ notesLoading: false });
    }
  },
  addNote: async (content, category) => {
    const trimmed = content.trim();
    if (!trimmed) return;
    const note = await api.addNote(get().token, trimmed, category?.trim() || undefined);
    set((s) => ({ notes: [note, ...s.notes] }));
  },

  updateNote: async (id, patch) => {
    const prev = get().notes;
    // Optimistic: an edit is a correction, and watching it lag is the thing
    // that makes people wonder whether it saved.
    set({ notes: prev.map((n) => (n.id === id ? { ...n, ...patch } : n)) });
    try {
      const updated = await api.updateNote(get().token, id, patch);
      set((s) => ({ notes: s.notes.map((n) => (n.id === id ? updated : n)) }));
    } catch (e: any) {
      set({ notes: prev }); // rollback
      throw new Error(errMsg(e, 'Failed to save that note.'));
    }
  },

  deleteNote: async (id) => {
    const prev = get().notes;
    set({ notes: prev.filter((n) => n.id !== id) }); // optimistic
    try {
      await api.deleteNote(get().token, id);
    } catch (e: any) {
      set({ notes: prev }); // rollback
      throw new Error(errMsg(e, 'Failed to delete that note.'));
    }
  },

  // The digest schedule and the approvals inbox used to live here. Both are
  // server state that more than one screen reads, and the digest slice in
  // particular was initialised to `false` and only ever changed by tapping the
  // switch — so it reported the digest as off on every launch regardless of
  // what the server held. They are TanStack Query hooks now; see `queries.ts`.

  // ── local due-date reminders ──
  remindersEnabled: false,
  remindersScheduled: 0,

  hydrateReminders: async () => {
    const enabled = await loadRemindersEnabled();
    set({ remindersEnabled: enabled });
    // Re-scheduling on launch is what makes the preference survive more than
    // the session that set it: the OS drops pending local notifications when
    // the app is reinstalled, and the task list has moved on since anyway.
    if (enabled) {
      const tasks = get().tasks.length
        ? get().tasks
        : await api.getTasks(get().token, { status: 'pending' }).catch(() => []);
      set({ remindersScheduled: await syncTaskReminders(tasks, true) });
    }
  },

  setRemindersEnabled: async (enabled) => {
    if (enabled) {
      const granted = await ensureReminderPermission();
      // Refused at the OS level: there is nothing to turn on, and reporting
      // success would leave a switch promising notifications that cannot
      // arrive.
      if (!granted) return false;
    }
    set({ remindersEnabled: enabled });
    await saveRemindersEnabled(enabled);

    const tasks = get().tasks.length
      ? get().tasks
      : await api.getTasks(get().token, { status: 'pending' }).catch(() => []);
    set({ remindersScheduled: await syncTaskReminders(tasks, enabled) });
    return true;
  },
}));

/**
 * Reconciles scheduled reminders with `tasks`, if the user has asked for them.
 *
 * Free-standing rather than a store action because every caller already holds
 * the list — it is the thing that just changed — and because it must be safe to
 * fire and forget: a reminder that fails to schedule is worth neither blocking
 * a UI update nor surfacing an error for.
 */
function syncReminders(tasks: Task[]): void {
  const { remindersEnabled } = usePersonalAssistantStore.getState();
  if (!remindersEnabled) return;
  syncTaskReminders(tasks, true)
    .then((remindersScheduled) => usePersonalAssistantStore.setState({ remindersScheduled }))
    .catch(() => {});
}

/** Re-exported helpers for screens. */
export const priorities: Priority[] = ['low', 'medium', 'high'];
