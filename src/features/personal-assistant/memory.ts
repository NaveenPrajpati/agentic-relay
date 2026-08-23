/**
 * Making sense of `GET /memory`.
 *
 * The endpoint returns the user's whole learned-facts document flattened to
 * key/value pairs — every agent's contributions in one bag, with no schema on
 * the wire. Three different kinds of thing live in there and want three
 * different treatments:
 *
 *  - the PA's own **profile** (work hours, priorities, communication style),
 *    which the graph feeds into every reply it writes but which the user has
 *    never been shown;
 *  - two **history lists** the graph appends to and nothing has ever read —
 *    `pa_completed_history` on every completed task, `pa_research_history` on
 *    every research turn. Months of accumulated data behind no screen;
 *  - **everything else**, including other agents' memory and `pa_notes`, which
 *    already has a screen of its own.
 *
 * Kept apart from the hooks and the components so the partitioning rules — the
 * part with actual decisions in it — can be read and tested on their own.
 */
import type { MemoryItem } from './types';

/** Written by `PAMemoryExtract`; these are the facts the synthesis prompt reads. */
const PROFILE_LABELS: Record<string, string> = {
  work_hours: 'Work hours',
  timezone: 'Timezone',
  priorities: 'Standing priorities',
  communication_style: 'Preferred style',
  recurring_commitments: 'Recurring commitments',
};

const COMPLETED_KEY = 'pa_completed_history';
const RESEARCH_KEY = 'pa_research_history';

/**
 * Notes have their own screen, which can also add to them. Repeating all of
 * them here would be the same list twice, and the shorter of the two would be
 * the one that could be edited.
 */
const HANDLED_ELSEWHERE = new Set(['pa_notes']);

export interface MemoryFact {
  key: string;
  label: string;
  value: string;
}

export interface MemoryView {
  /** The PA's own learned profile, in a stable order. */
  profile: MemoryFact[];
  /** Titles of completed tasks, newest first. */
  completed: string[];
  /** Topics researched, newest first. */
  researched: string[];
  /** Anything else the document holds — other agents' facts, mostly. */
  other: MemoryFact[];
}

export const EMPTY_MEMORY_VIEW: MemoryView = {
  profile: [],
  completed: [],
  researched: [],
  other: [],
};

/** `work_hours` → `Work hours`, for a key no label was written for. */
function humanise(key: string): string {
  const words = key.replace(/^pa_/, '').replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * A renderable string for a value of unknown shape, or null when there isn't
 * one.
 *
 * Returning null rather than `String(value)` is the point: an object rendered
 * through the default coercion becomes "[object Object]", which is worse on
 * screen than the row simply not being there.
 */
export function formatMemoryValue(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    const parts = value.filter((v): v is string => typeof v === 'string' && !!v);
    return parts.length ? parts.join(', ') : null;
  }
  return null;
}

/** Strings out of a list-valued memory entry, newest first.
 *
 *  `append_memory_list` pushes onto the end and caps at 50, so the tail is the
 *  recent end — which is the end anyone reading "recently completed" means. */
function recentStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === 'string' && !!v).reverse();
}

export function partitionMemory(items: MemoryItem[] | undefined): MemoryView {
  if (!items?.length) return EMPTY_MEMORY_VIEW;

  const byKey = new Map(items.map((item) => [item.key, item.value]));
  const view: MemoryView = {
    profile: [],
    completed: recentStrings(byKey.get(COMPLETED_KEY)),
    researched: recentStrings(byKey.get(RESEARCH_KEY)),
    other: [],
  };

  // Declared order rather than document order, so the profile doesn't reshuffle
  // between visits as fields are learned.
  for (const [key, label] of Object.entries(PROFILE_LABELS)) {
    const value = formatMemoryValue(byKey.get(key));
    if (value) view.profile.push({ key, label, value });
  }

  for (const { key, value } of items) {
    if (key in PROFILE_LABELS) continue;
    if (key === COMPLETED_KEY || key === RESEARCH_KEY) continue;
    if (HANDLED_ELSEWHERE.has(key)) continue;
    const formatted = formatMemoryValue(value);
    if (formatted) view.other.push({ key, label: humanise(key), value: formatted });
  }

  return view;
}
