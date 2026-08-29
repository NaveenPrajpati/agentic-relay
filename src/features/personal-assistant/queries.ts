/**
 * TanStack Query hooks for the Personal Assistant's server state.
 *
 * These cover the reads that are shared, cheap and cacheable — the digest
 * schedule, the approvals inbox, the learned-facts profile — rather than the
 * whole feature. The task list stays in the Zustand store because its writes
 * are optimistic across three screens and drive reminder scheduling as a side
 * effect; moving it here would be a bigger change than the bugs on this list
 * call for.
 *
 * The split is worth stating: this module owns data the server is the authority
 * on, the store owns data the *user* is mid-edit on. The digest toggle is the
 * clearest case for the former — it was previously initialised to `false` in
 * the store and only ever changed by tapping it, so it reported the digest as
 * off on every launch no matter what the server thought.
 */
import { useAuth } from '@/context/AuthContext';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as api from './personalAssistantApi';
import type { MemoryItem, PendingApproval, TriggerPatch, TriggerState } from './types';

/**
 * Query keys, in one place so an invalidation can't miss a cache by spelling
 * its key differently at the call site.
 */
export const paKeys = {
  all: ['personal-assistant'] as const,
  trigger: () => [...paKeys.all, 'trigger'] as const,
  approvals: () => [...paKeys.all, 'approvals'] as const,
  memory: () => [...paKeys.all, 'memory'] as const,
};

/**
 * The daily digest's schedule.
 *
 * This is the fix for the switch that lied. `GET /trigger` is new — the API had
 * only ever exposed the toggle — so the control is finally rendered from the
 * server's answer rather than from a client-side default of "off".
 */
export function useDigestTrigger() {
  const { token } = useAuth();
  return useQuery<TriggerState>({
    queryKey: paKeys.trigger(),
    queryFn: () => api.getTrigger(token),
    enabled: !!token,
  });
}

/**
 * Flips the digest, moving the switch immediately and putting it back if the
 * server disagrees.
 *
 * The optimistic update matters more than usual here: `POST /toggle-trigger` is
 * a *flip*, not a set. There is no idempotent "enable" to fall back on, so a
 * user who taps twice because the first tap looked like it did nothing has
 * turned the digest off again.
 */
export function useToggleDigest() {
  const { token } = useAuth();
  const client = useQueryClient();

  return useMutation({
    mutationFn: () => api.toggleTrigger(token),
    onMutate: async () => {
      await client.cancelQueries({ queryKey: paKeys.trigger() });
      const previous = client.getQueryData<TriggerState>(paKeys.trigger());
      if (previous) {
        client.setQueryData<TriggerState>(paKeys.trigger(), {
          ...previous,
          enabled: !previous.enabled,
          // The server recomputes this; blanking it is more honest than showing
          // the old value next to the new state while the request is in flight.
          next_run_at: null,
        });
      }
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) client.setQueryData(paKeys.trigger(), context.previous);
    },
    // Refetch either way: the response carries `enabled` but not the recomputed
    // `next_run_at`, and that is half of what the settings row shows.
    onSettled: () => client.invalidateQueries({ queryKey: paKeys.trigger() }),
  });
}

/**
 * Sets the digest's delivery settings — the hour, and the timezone that hour is
 * measured in.
 *
 * No optimistic update here, unlike the toggle. `PUT /trigger` recomputes
 * `next_run_at`, which is the sentence the settings row actually shows, and
 * guessing it client-side means reimplementing the scheduler's already-ran-today
 * rule. The write is fast and the row is small; showing the server's answer is
 * better than showing a plausible one.
 */
export function useSetTrigger() {
  const { token } = useAuth();
  const client = useQueryClient();

  return useMutation({
    mutationFn: (patch: TriggerPatch) => api.setTrigger(token, patch),
    onSuccess: (next) => client.setQueryData<TriggerState>(paKeys.trigger(), next),
  });
}

/**
 * The approvals inbox: past daily digests and any delete proposal still
 * awaiting a decision, newest first.
 */
export function useApprovals() {
  const { token } = useAuth();
  return useQuery<PendingApproval[]>({
    queryKey: paKeys.approvals(),
    queryFn: () => api.getApprovals(token),
    enabled: !!token,
    select: (rows) =>
      [...rows].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')),
  });
}

/**
 * Everything the assistant has learned about the user.
 *
 * `GET /memory` returns the whole learned-facts document — which is why the two
 * lists the graph has been quietly appending to for months (`pa_completed_history`
 * from every completed task, `pa_research_history` from every research turn)
 * turn out to need no new endpoint at all. They were already being served; the
 * client had simply never called this. See `partitionMemory` for the split.
 */
export function useMemory() {
  const { token } = useAuth();
  return useQuery<MemoryItem[]>({
    queryKey: paKeys.memory(),
    queryFn: () => api.getMemory(token),
    enabled: !!token,
  });
}
