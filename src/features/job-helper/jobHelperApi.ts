/**
 * Thin network layer for the Job Helper feature.
 *
 * Every call goes through the app's authenticated axios client (`apiClient(token)`)
 * and targets `${BASE_URL}/job-helper`. The two exceptions are the ones axios
 * cannot do in React Native: the SSE stream, and the resume download — both use
 * `fetch` with the same bearer header.
 */
import { apiClient } from '@/context/AuthContext';
import { BASE_URL } from '@/services/api';
import { authedFetch } from '@/services/http';
import { Platform } from 'react-native';
import type {
  Application,
  ApplicationStatus,
  DownloadFormat,
  JobSearchResponse,
  PendingApproval,
  QueryResponse,
  Resume,
  ResumeContent,
  SkillGap,
  StreamEvent,
} from './types';

// BASE_URL already ends with `/api`, so the feature root is `/api/job-helper`.
const JOBS = `${BASE_URL}/job-helper`;

export type Token = string | null | undefined;

// ─── chat ────────────────────────────────────────────────────────────────────
/** POST /query — free-text turn. May return a done result or a HITL proposal. */
export async function query(
  token: Token,
  text: string,
  threadId?: string,
  refs: { application_id?: string; resume_id?: string } = {}
): Promise<QueryResponse> {
  const res = await apiClient(token).post(`${JOBS}/query`, {
    text,
    ...(threadId ? { thread_id: threadId } : {}),
    ...refs,
  });
  return res.data as QueryResponse;
}

/**
 * POST /query/stream — the same turn as `query`, streamed as Server-Sent Events.
 * axios can't read a streaming body in React Native, so this uses `fetch`
 * directly with the same `Authorization: Bearer …` header.
 */
export async function* queryStream(
  token: Token,
  body: { text: string; thread_id?: string; application_id?: string; resume_id?: string },
  signal?: AbortSignal
): AsyncGenerator<StreamEvent> {
  const res = await fetch(`${JOBS}/query/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new Error(`Error ${res.status}`);

  const reader = res.body?.getReader();
  if (!reader) throw new Error('Response body is not readable');
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    // Buffer across chunk boundaries so a line split mid-chunk isn't dropped.
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        yield JSON.parse(payload) as StreamEvent;
      } catch {
        // Ignore keep-alive pings / non-JSON lines.
      }
    }
  }
}

/** POST /approve — resolve the pending tailored-resume proposal. */
export async function approve(
  token: Token,
  threadId: string,
  decision: 'approved' | 'rejected'
): Promise<Record<string, unknown>> {
  const res = await apiClient(token).post(`${JOBS}/approve`, {
    thread_id: threadId,
    decision,
  });
  return res.data.result ?? {};
}

/** GET /approve — tailored resumes awaiting a decision. */
export async function getApprovals(token: Token): Promise<PendingApproval[]> {
  const res = await apiClient(token).get(`${JOBS}/approve`);
  return (res.data.result ?? []) as PendingApproval[];
}

// ─── search ──────────────────────────────────────────────────────────────────
/** GET /search — browse job boards. Saves nothing. */
export async function searchJobs(
  token: Token,
  params: { q: string; location?: string; remote?: boolean; limit?: number }
): Promise<JobSearchResponse> {
  const res = await apiClient(token).get(`${JOBS}/search`, {
    params: {
      q: params.q,
      ...(params.location ? { location: params.location } : {}),
      ...(params.remote ? { remote: true } : {}),
      ...(params.limit ? { limit: params.limit } : {}),
    },
  });
  return res.data as JobSearchResponse;
}

/** GET /search/providers — which boards are usable, best first. */
export async function getProviders(token: Token): Promise<{ available: string[]; active: string }> {
  const res = await apiClient(token).get(`${JOBS}/search/providers`);
  return res.data.result;
}

// ─── applications ────────────────────────────────────────────────────────────
/** POST /applications — analyse a posting and start tracking it. */
export async function trackApplication(
  token: Token,
  body: { jd_text?: string; source_url?: string; status?: ApplicationStatus }
): Promise<Application> {
  const res = await apiClient(token).post(`${JOBS}/applications`, body);
  return res.data.result as Application;
}

/** GET /applications */
export async function getApplications(
  token: Token,
  status?: ApplicationStatus
): Promise<Application[]> {
  const res = await apiClient(token).get(`${JOBS}/applications`, {
    params: status ? { status } : {},
  });
  return (res.data.result ?? []) as Application[];
}

/** GET /applications/{id} — the full record, including the stored posting. */
export async function getApplication(token: Token, id: string): Promise<Application> {
  const res = await apiClient(token).get(`${JOBS}/applications/${id}`);
  return res.data.result as Application;
}

/** PATCH /applications/{id} — status, deadline, or an appended note. */
export async function updateApplication(
  token: Token,
  id: string,
  patch: { status?: ApplicationStatus; note?: string; deadline?: string }
): Promise<Application> {
  const res = await apiClient(token).patch(`${JOBS}/applications/${id}`, patch);
  return res.data.result as Application;
}

/** DELETE /applications/{id} */
export async function deleteApplication(token: Token, id: string): Promise<void> {
  await apiClient(token).delete(`${JOBS}/applications/${id}`);
}

/** POST /applications/{id}/fit — score a resume against the posting. */
export async function assessFit(token: Token, id: string, resumeId?: string): Promise<SkillGap> {
  const res = await apiClient(token).post(`${JOBS}/applications/${id}/fit`, {
    resume_id: resumeId ?? null,
  });
  return res.data.result as SkillGap;
}

/** POST /applications/{id}/followups — push next steps to the task list. */
export async function addFollowups(
  token: Token,
  id: string,
  titles: string[]
): Promise<{ title: string }[]> {
  const res = await apiClient(token).post(`${JOBS}/applications/${id}/followups`, { titles });
  return (res.data.result ?? []) as { title: string }[];
}

// ─── resumes ─────────────────────────────────────────────────────────────────
/**
 * POST /resumes/upload — multipart.
 *
 * Two shapes, one per platform, the same split the RAG uploader makes. On
 * native, `expo-document-picker` hands back a file URI and React Native's
 * FormData takes `{ uri, name, type }` for it. On web that same object is
 * serialised as "[object Object]" — the picker's URI is a blob URL there, so it
 * has to be read into a real Blob first.
 *
 * Content-Type is left unset on purpose: the runtime fills in the multipart
 * boundary, and setting it by hand produces a body the server cannot parse.
 * `authedFetch` carries the bearer token and retries once after refreshing it.
 */
export async function uploadResume(
  file: { uri: string; name: string; mimeType?: string | null },
  label?: string
): Promise<{ result: Resume; original_stored: boolean; warning?: string }> {
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = await fetch(file.uri).then((r) => r.blob());
    form.append('file', blob, file.name);
  } else {
    form.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.mimeType || 'application/octet-stream',
    } as unknown as Blob);
  }
  if (label) form.append('label', label);

  const res = await authedFetch(`${JOBS}/resumes/upload`, { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || `Upload failed (${res.status})`);
  return data;
}

/** POST /resumes — save a resume the user typed in. */
export async function createResume(
  token: Token,
  content: ResumeContent,
  label?: string
): Promise<Resume> {
  const res = await apiClient(token).post(`${JOBS}/resumes`, {
    content,
    ...(label ? { label } : {}),
  });
  return res.data.result as Resume;
}

/**
 * PATCH /resumes/{id} — edit the structure.
 *
 * Sections sent replace their old value; sections left out are untouched. The
 * uploaded original is never modified by this.
 */
export async function updateResume(
  token: Token,
  id: string,
  content: Partial<ResumeContent>,
  label?: string
): Promise<Resume> {
  const res = await apiClient(token).patch(`${JOBS}/resumes/${id}`, {
    content,
    ...(label ? { label } : {}),
  });
  return res.data.result as Resume;
}

/** GET /resumes */
export async function getResumes(
  token: Token,
  kind?: 'base' | 'tailored',
  applicationId?: string
): Promise<Resume[]> {
  const res = await apiClient(token).get(`${JOBS}/resumes`, {
    params: {
      ...(kind ? { kind } : {}),
      ...(applicationId ? { application_id: applicationId } : {}),
    },
  });
  return (res.data.result ?? []) as Resume[];
}

/** GET /resumes/{id} — includes the parsed content. */
export async function getResume(token: Token, id: string): Promise<Resume> {
  const res = await apiClient(token).get(`${JOBS}/resumes/${id}`);
  return res.data.result as Resume;
}

/** DELETE /resumes/{id} — removes the stored file too. */
export async function deleteResume(token: Token, id: string): Promise<void> {
  await apiClient(token).delete(`${JOBS}/resumes/${id}`);
}

/**
 * The download URL for a stored resume.
 *
 * Returned rather than fetched because the caller decides what to do with it:
 * `Linking.openURL` on native (the OS handles the file), a new tab on web. The
 * route requires a bearer token, so `downloadResume` below is the path for
 * anywhere that cannot attach one.
 */
export function resumeDownloadUrl(id: string, fmt: DownloadFormat = 'original'): string {
  return `${JOBS}/resumes/${id}/download?fmt=${fmt}`;
}

/**
 * Fetch a resume's bytes as an object URL (web) — for opening a download that
 * needs the Authorization header, which a plain link cannot carry.
 */
export async function downloadResume(
  id: string,
  fmt: DownloadFormat = 'original'
): Promise<{ blob: Blob; filename: string }> {
  const res = await authedFetch(resumeDownloadUrl(id, fmt));
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.detail || `Download failed (${res.status})`);
  }
  // The server names the file in Content-Disposition; fall back to the id so a
  // proxy that strips the header still produces something openable.
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = /filename="?([^"]+)"?/.exec(disposition);
  return { blob: await res.blob(), filename: match?.[1] ?? `resume-${id}` };
}

/** POST /toggle-trigger — flip the follow-up nudge. Returns the new state. */
export async function toggleTrigger(token: Token): Promise<boolean> {
  const res = await apiClient(token).post(`${JOBS}/toggle-trigger`);
  return Boolean(res.data.enabled);
}
