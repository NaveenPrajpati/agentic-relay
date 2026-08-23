/**
 * Single Zustand store for the Job Helper feature.
 *
 * Auth note: the app exposes the token via `useAuth()`, but a Zustand store
 * can't call hooks. Screens push the current token in via `setAuthToken` (wired
 * once in the feature `_layout`), so actions keep clean signatures.
 *
 * All network access is delegated to `jobHelperApi` — no fetch here.
 */
import { create } from 'zustand';
import * as api from './jobHelperApi';
import type {
  Application,
  ApplicationStatus,
  ChatMessage,
  JobListing,
  JobSearchResponse,
  Resume,
  ResumeContent,
  SkillGap,
  TailoredResumeProposal,
} from './types';

const genId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

const errMsg = (e: any, fallback: string): string =>
  e?.response?.data?.detail ?? e?.message ?? fallback;

/**
 * Human-friendly label for a graph node, shown live as the turn streams.
 *
 * `agent` covers most of a turn because the tool loop runs inside one node —
 * the trade this agent makes for reaching everything over MCP. The label stays
 * vague on purpose rather than claiming a step it cannot see.
 */
const STEP_LABELS: Record<string, string> = {
  load_memory: 'Loading your profile…',
  agent: 'Working through your job search…',
  approve_resume: 'Preparing the changes for review…',
  finalize: 'Wrapping up…',
};
const stepLabel = (node?: string): string => (node && STEP_LABELS[node]) || 'Working…';

interface JobHelperState {
  // ── auth ──
  token: string | null;
  setAuthToken: (token: string | null) => void;

  // ── chat ──
  threadId: string;
  messages: ChatMessage[];
  chatLoading: boolean;
  pendingApproval: (TailoredResumeProposal & { threadId: string }) | null;
  sendMessage: (
    text: string,
    refs?: { applicationId?: string; resumeId?: string }
  ) => Promise<void>;
  resolveApproval: (decision: 'approved' | 'rejected') => Promise<void>;
  newConversation: () => void;

  // ── search ──
  search: JobSearchResponse | null;
  searchLoading: boolean;
  searchError: string;
  lastQuery: string;
  runSearch: (params: {
    q: string;
    location?: string;
    remote?: boolean;
    limit?: number;
  }) => Promise<void>;
  clearSearch: () => void;

  // ── applications ──
  applications: Application[];
  applicationsLoading: boolean;
  applicationsError: string;
  loadApplications: (status?: ApplicationStatus) => Promise<void>;
  loadApplication: (id: string) => Promise<Application | null>;
  trackPosting: (body: {
    jd_text?: string;
    source_url?: string;
    status?: ApplicationStatus;
  }) => Promise<Application>;
  setStatus: (id: string, status: ApplicationStatus) => Promise<void>;
  addNote: (id: string, note: string) => Promise<void>;
  removeApplication: (id: string) => Promise<void>;

  // ── fit ──
  fitLoading: string | null;
  assessFit: (id: string, resumeId?: string) => Promise<SkillGap | null>;

  // ── resumes ──
  resumes: Resume[];
  resumesLoading: boolean;
  resumesError: string;
  uploadWarning: string;
  loadResumes: () => Promise<void>;
  loadResume: (id: string) => Promise<Resume | null>;
  uploadResume: (
    file: { uri: string; name: string; mimeType?: string | null },
    label?: string
  ) => Promise<Resume>;
  createResume: (content: ResumeContent, label?: string) => Promise<Resume>;
  saveResumeContent: (id: string, content: Partial<ResumeContent>) => Promise<void>;
  removeResume: (id: string) => Promise<void>;

  // ── settings ──
  followupsEnabled: boolean;
  followupsToggling: boolean;
  toggleFollowups: () => Promise<void>;
}

export const useJobHelperStore = create<JobHelperState>((set, get) => ({
  // ── auth ──
  token: null,
  setAuthToken: (token) => set({ token }),

  // ── chat ──
  threadId: genId(),
  messages: [],
  chatLoading: false,
  pendingApproval: null,

  sendMessage: async (text, refs = {}) => {
    const { token, threadId } = get();
    const trimmed = text.trim();
    if (!trimmed) return;

    set((s) => ({
      messages: [...s.messages, { id: genId(), role: 'user', text: trimmed }],
      chatLoading: true,
    }));

    // A transient assistant bubble shows live per-node progress while the graph
    // runs; it is removed once a terminal event arrives so the done /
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
            { id: progressId, role: 'assistant' as const, text: label, streaming: true },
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
      for await (const event of api.queryStream(token, {
        text: trimmed,
        thread_id: threadId,
        ...(refs.applicationId ? { application_id: refs.applicationId } : {}),
        ...(refs.resumeId ? { resume_id: refs.resumeId } : {}),
      })) {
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
                text: 'Here is what I would change. Nothing is saved until you approve it — your original resume file stays as it is either way.',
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
              { id: genId(), role: 'assistant', text: result?.summary ?? '', result },
            ],
          }));
          return;
        } else if (event.type === 'error') {
          throw new Error(event.message ?? 'Stream error');
        }
      }
    } catch (e: any) {
      clearProgress();
      const message = errMsg(e, 'Something went wrong. Please try again.');
      set((s) => ({
        messages: [...s.messages, { id: genId(), role: 'assistant', text: message, isError: true }],
      }));
    } finally {
      set({ chatLoading: false });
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
      const result = (await api.approve(token, pendingApproval.threadId, decision)) as {
        summary?: string;
      };
      set((s) => ({
        pendingApproval: null,
        messages: [
          ...s.messages,
          { id: genId(), role: 'assistant', text: result?.summary ?? '', result },
        ],
      }));
      // An approval creates a new resume version — refresh the list behind it.
      if (decision === 'approved') get().loadResumes();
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
    }
  },

  newConversation: () =>
    set({ messages: [], threadId: genId(), pendingApproval: null, chatLoading: false }),

  // ── search ──
  search: null,
  searchLoading: false,
  searchError: '',
  lastQuery: '',
  runSearch: async (params) => {
    set({ searchLoading: true, searchError: '', lastQuery: params.q });
    try {
      const search = await api.searchJobs(get().token, params);
      set({ search });
    } catch (e: any) {
      set({ searchError: errMsg(e, 'Could not reach the job board.'), search: null });
    } finally {
      set({ searchLoading: false });
    }
  },
  clearSearch: () => set({ search: null, searchError: '', lastQuery: '' }),

  // ── applications ──
  applications: [],
  applicationsLoading: false,
  applicationsError: '',
  loadApplications: async (status) => {
    set({ applicationsLoading: true, applicationsError: '' });
    try {
      const applications = await api.getApplications(get().token, status);
      set({ applications });
    } catch (e: any) {
      set({ applicationsError: errMsg(e, 'Failed to load applications.') });
    } finally {
      set({ applicationsLoading: false });
    }
  },

  loadApplication: async (id) => {
    try {
      const app = await api.getApplication(get().token, id);
      set((s) => ({
        applications: s.applications.some((a) => a.id === id)
          ? s.applications.map((a) => (a.id === id ? app : a))
          : [app, ...s.applications],
      }));
      return app;
    } catch (e: any) {
      set({ applicationsError: errMsg(e, 'Failed to load this application.') });
      return null;
    }
  },

  trackPosting: async (body) => {
    const app = await api.trackApplication(get().token, body);
    set((s) => ({ applications: [app, ...s.applications] }));
    return app;
  },

  setStatus: async (id, status) => {
    const prev = get().applications;
    // Optimistic: a status chip that waits on the network feels broken.
    set({ applications: prev.map((a) => (a.id === id ? { ...a, status } : a)) });
    try {
      const updated = await api.updateApplication(get().token, id, { status });
      set((s) => ({ applications: s.applications.map((a) => (a.id === id ? updated : a)) }));
    } catch (e: any) {
      set({ applications: prev });
      throw new Error(errMsg(e, 'Failed to update status.'));
    }
  },

  addNote: async (id, note) => {
    const updated = await api.updateApplication(get().token, id, { note });
    set((s) => ({ applications: s.applications.map((a) => (a.id === id ? updated : a)) }));
  },

  removeApplication: async (id) => {
    const prev = get().applications;
    set({ applications: prev.filter((a) => a.id !== id) });
    try {
      await api.deleteApplication(get().token, id);
    } catch (e: any) {
      set({ applications: prev });
      throw new Error(errMsg(e, 'Failed to delete this application.'));
    }
  },

  // ── fit ──
  fitLoading: null,
  assessFit: async (id, resumeId) => {
    set({ fitLoading: id });
    try {
      const gap = await api.assessFit(get().token, id, resumeId);
      set((s) => ({
        applications: s.applications.map((a) => (a.id === id ? { ...a, gap } : a)),
      }));
      return gap;
    } catch (e: any) {
      set({ applicationsError: errMsg(e, 'Could not score this posting.') });
      return null;
    } finally {
      set({ fitLoading: null });
    }
  },

  // ── resumes ──
  resumes: [],
  resumesLoading: false,
  resumesError: '',
  uploadWarning: '',
  loadResumes: async () => {
    set({ resumesLoading: true, resumesError: '' });
    try {
      const resumes = await api.getResumes(get().token);
      set({ resumes });
    } catch (e: any) {
      set({ resumesError: errMsg(e, 'Failed to load resumes.') });
    } finally {
      set({ resumesLoading: false });
    }
  },

  loadResume: async (id) => {
    try {
      const resume = await api.getResume(get().token, id);
      set((s) => ({
        resumes: s.resumes.some((r) => r.id === id)
          ? s.resumes.map((r) => (r.id === id ? resume : r))
          : [resume, ...s.resumes],
      }));
      return resume;
    } catch (e: any) {
      set({ resumesError: errMsg(e, 'Failed to load this resume.') });
      return null;
    }
  },

  uploadResume: async (file, label) => {
    set({ resumesLoading: true, resumesError: '', uploadWarning: '' });
    try {
      const res = await api.uploadResume(file, label);
      set((s) => ({
        resumes: [res.result, ...s.resumes],
        // Surfaced rather than swallowed: the resume is usable either way, but
        // the user should know their original was not kept.
        uploadWarning: res.original_stored ? '' : (res.warning ?? ''),
      }));
      return res.result;
    } catch (e: any) {
      const message = errMsg(e, 'Could not read that file.');
      set({ resumesError: message });
      throw new Error(message);
    } finally {
      set({ resumesLoading: false });
    }
  },

  createResume: async (content, label) => {
    const resume = await api.createResume(get().token, content, label);
    set((s) => ({ resumes: [resume, ...s.resumes] }));
    return resume;
  },

  saveResumeContent: async (id, content) => {
    const updated = await api.updateResume(get().token, id, content);
    set((s) => ({ resumes: s.resumes.map((r) => (r.id === id ? updated : r)) }));
  },

  removeResume: async (id) => {
    const prev = get().resumes;
    set({ resumes: prev.filter((r) => r.id !== id) });
    try {
      await api.deleteResume(get().token, id);
    } catch (e: any) {
      set({ resumes: prev });
      throw new Error(errMsg(e, 'Failed to delete this resume.'));
    }
  },

  // ── settings ──
  followupsEnabled: false,
  followupsToggling: false,
  toggleFollowups: async () => {
    set({ followupsToggling: true });
    try {
      const enabled = await api.toggleTrigger(get().token);
      set({ followupsEnabled: enabled });
    } finally {
      set({ followupsToggling: false });
    }
  },
}));

/** The base resume a tailoring run starts from: the most recent one. */
export function selectBaseResume(resumes: Resume[]): Resume | undefined {
  return resumes.find((r) => r.kind === 'base');
}

/** Listings are keyed by URL — boards reuse ids across pages, URLs are stable. */
export const listingKey = (listing: JobListing, index: number): string =>
  listing.url || `${listing.title}-${index}`;
