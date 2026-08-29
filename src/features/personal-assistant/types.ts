/**
 * Shared API & domain types for the Personal Assistant feature.
 * Mirrors the backend contract at `${BASE_URL}/personal-assistant`.
 */

export type Priority = 'low' | 'medium' | 'high';
export type TaskStatus = 'pending' | 'done';
export type Recurrence = 'daily' | 'weekly' | 'monthly';

export interface Task {
  id: string;
  title: string;
  details?: string;
  priority: Priority;
  due_at?: string; // ISO date string
  recurrence?: Recurrence;
  parent_id?: string;
  status: TaskStatus;
  created_at: string;
  updated_at: string;
  /**
   * Provenance, set when another agent created this task on the PA's behalf
   * (`server/app/agents/personal_assistant/service.py`): the originating agent
   * and its own id for the thing the task came from. Absent for tasks the user
   * asked the PA for directly.
   */
  source?: string;
  source_ref?: string;
}

export interface Note {
  /**
   * Optional because notes predate having ids. The server mints one on write
   * and backfills older notes the first time they are read, so anything coming
   * back from `GET /notes` now carries one — but a note echoed from an older
   * cached payload may not, and only an identified note can be edited.
   */
  id?: string;
  content: string;
  category?: string;
  created_at: string;
  updated_at?: string;
}

/**
 * One entry from `GET /memory` — the user's whole learned-facts document,
 * flattened to key/value pairs.
 *
 * `value` is deliberately `unknown` rather than `string`: the endpoint returns
 * every field `memory_store.get_profile` holds, and those are a mix of strings
 * (`communication_style`), string lists (`priorities`, and the completed/
 * research histories the PA appends to) and objects (`pa_notes`). Typing it as
 * a string was a claim nothing upheld.
 */
export interface MemoryItem {
  key: string;
  value: unknown;
}

/** Agenda buckets — the shape embedded in both /tasks/agenda and AgentResult.agenda. */
export interface AgendaBuckets {
  overdue: Task[];
  today: Task[];
  upcoming: Task[];
  no_date: Task[];
}

export interface AgendaCounts {
  overdue: number;
  today: number;
  upcoming: number;
  no_date: number;
}

export interface Agenda {
  counts: AgendaCounts;
  buckets: AgendaBuckets;
}

export interface ResearchResult {
  summary: string;
  key_points: string[];
  sources: string[];
}

export interface TaskStats {
  total: number;
  by_status: Record<string, number>;
  by_priority: Record<string, number>;
  /**
   * Counts per originating agent — `learning_tracker`, `job_helper`, and
   * `self` for tasks entered here. What a source filter is built from: the
   * list cannot offer "Learning" as a choice without knowing there are 31 of
   * them sitting in it. Optional until the server change is deployed.
   */
  by_source?: Record<string, number>;
}

/** One slot in a day plan, from the `plan` intent. */
export interface PlanBlock {
  /** Local wall-clock, "HH:MM". The plan is for today by construction, so the
   *  server deliberately never mints a date here. */
  start: string;
  end: string;
  title: string;
  /** The task this block is for, when it is for one — breaks and buffers
   *  legitimately have none. Present means the block is tappable. */
  task_id?: string | null;
  reason?: string | null;
}

export interface PlanResult {
  blocks: PlanBlock[];
  /** Tasks that did not fit today. Surfaced rather than dropped, so the plan
   *  can't quietly lose work. */
  unscheduled: string[];
  notes?: string | null;
}

/** A look back over the last week, from the `review` intent. */
export interface ReviewResult {
  summary: string;
  highlights: string[];
  carry_over: string[];
  suggestions: string[];
  completed_count: number;
}

/** Free-text agent reply. Every field but `response` is optional / intent-dependent. */
export interface AgentResult {
  response: string;
  intent?: string;
  task_status?: string;
  todos?: Task[];
  subtasks?: Task[];
  agenda?: AgendaBuckets;
  notes?: Note[];
  research?: ResearchResult;
  /** Present on a `plan` turn — the graph builds a full schedule and, until
   *  these two fields existed, the client dropped it and rendered only the
   *  sentence the synthesiser wrote about it. */
  plan?: PlanResult;
  /** Present on a `review` turn. */
  review?: ReviewResult;
  suggestions?: string[];
}

/** Human-in-the-loop delete proposal returned by POST /query. */
export interface DeleteProposal {
  type: 'pa_delete_task';
  approval_id: string;
  tasks: { id: string; title: string }[];
  /**
   * How many tasks matched, and the rule that matched them — e.g. `12 tasks
   * whose title contains "Learn:"`. Optional: a card restored from a thread
   * saved before the server sent these has neither.
   */
  count?: number;
  scope?: string | null;
}

export type QueryResponse =
  | { status: 'done'; result: AgentResult }
  | { status: 'needs_approval'; thread_id: string; proposal: DeleteProposal };

/**
 * SSE event from POST /personal-assistant/query/stream. The PA graph uses
 * structured output (no text tokens), so streaming surfaces per-node `step`
 * progress, then a terminal `done` result or `needs_approval` proposal.
 */
export interface StreamEvent {
  /** 'thread' | 'step' | 'done' | 'needs_approval' | 'error' (others ignored). */
  type: string;
  node?: string;
  thread_id?: string;
  result?: AgentResult;
  proposal?: DeleteProposal;
  message?: string;
  [key: string]: unknown;
}

/**
 * One row from `GET /approve` — a mix of daily digests and pending delete
 * approvals, both of which are rows in the shared `approvals` collection.
 *
 * These field names are the ones `approval_store.to_legacy` actually projects.
 * The previous shape guessed at `type`, `title` and a top-level `tasks`, none
 * of which the server has ever sent: the real discriminator is `action_type`
 * and the real content is nested under `payload`. Every read of the old fields
 * was therefore undefined, which is why the settings inbox rendered every row —
 * digests included — as the fallback string "Pending item".
 */
export interface PendingApproval {
  id: string;
  user_id?: string;
  thread_id?: string;
  action_type?: 'pa_digest' | 'pa_delete_task' | string;
  payload?: DigestPayload | DeleteApprovalPayload | Record<string, unknown>;
  status?: string;
  created_at?: string;
  resolved_at?: string | null;
}

/** `payload` of a `pa_digest` row, as written by `personal_assistant/triggers.py`. */
export interface DigestPayload {
  /** The composed one-line summary — the same text the push notification carried. */
  digest?: string;
  generated_at?: string;
  pending_count?: number;
  counts?: Partial<AgendaCounts>;
  /** Snapshot of the pending tasks at the moment the digest ran. */
  tasks?: Task[];
}

/** `payload` of a `pa_delete_task` row. */
export interface DeleteApprovalPayload {
  tasks?: { id: string; title: string }[];
}

/** Fields `PUT /notes/{id}` accepts. An empty `category` clears it. */
export interface NotePatch {
  content?: string;
  category?: string;
}

/**
 * A `POST /tasks/bulk` request: either name the ids, or name a `scope` the
 * server resolves. The scope exists because the useful sweeps are defined by a
 * query the client would otherwise have to reproduce — and "overdue" is
 * bucketed on the date portion only, so a naive client version would sweep up
 * tasks due later today.
 */
export interface BulkTaskRequest {
  action: 'complete' | 'delete';
  ids?: string[];
  scope?: 'overdue' | 'completed';
}

export interface BulkTaskResult {
  action: 'complete' | 'delete';
  completed?: number;
  deleted?: number;
  next_occurrences?: Task[];
  tasks?: Task[];
}

/** Fields `PUT /trigger` accepts. */
export interface TriggerPatch {
  enabled?: boolean;
  schedule_hour?: number;
  timezone?: string;
}

/** State of the daily digest schedule, from `GET /trigger`. */
export interface TriggerState {
  enabled: boolean;
  schedule_hour: number;
  timezone: string;
  /** Null when the digest is off — nothing to count down to. */
  next_run_at: string | null;
  last_run_at: string | null;
}

export interface TaskFilters {
  status?: TaskStatus;
  priority?: Priority;
  /**
   * Which agent's tasks to show: an agent name, or `self` for the ones the
   * user created here. Omitted means all of them, which is what the list did
   * unconditionally — so a roadmap's worth of "Learn:" tasks arrived beside
   * the handful someone typed and buried them.
   */
  source?: string;
}

/**
 * How the task list is ordered. Still applied client-side over the fetched list
 * by `sortTasks` in `components/common`, but no longer because it has to be:
 * `GET /tasks` now takes `sort` and `order` (created_at, updated_at, due_at,
 * priority, title) and pages the result. Moving this to the server is what
 * makes the ordering correct past one fetch — the client can only ever reorder
 * the rows it happens to hold, and it ranks priority alphabetically, which puts
 * "low" between "high" and "medium".
 */
export type SortKey = 'created' | 'due' | 'priority';

export type TaskPatch = Partial<Pick<Task, 'title' | 'details' | 'priority' | 'due_at' | 'status'>>;

/**
 * A task typed in directly rather than described to the agent, for
 * `POST /tasks`. Only the title is required; the server fills the rest.
 */
export interface TaskCreateInput {
  title: string;
  details?: string;
  priority?: Priority;
  due_at?: string;
  recurrence?: Recurrence;
  parent_id?: string;
}

/** A single rendered chat turn. */
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  /** Natural-language text — `result.response` for assistant turns. */
  text: string;
  /** Rich payload that drives card rendering (assistant turns only). */
  result?: AgentResult;
  /** Present when this turn is an inline HITL delete confirmation. */
  approval?: DeleteProposal;
  /** Set once a HITL approval has been resolved, to lock the card. */
  resolved?: 'approved' | 'rejected';
  /**
   * An approval restored from disk whose paused graph run no longer exists.
   * The card is rendered read-only rather than offering buttons that would
   * fail — see `hydrateChat` in the store.
   */
  expired?: boolean;
  isError?: boolean;
  /** True while a transient progress bubble is streaming step updates. */
  streaming?: boolean;
}
