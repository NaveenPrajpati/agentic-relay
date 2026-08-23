/**
 * Shared API & domain types for the Job Helper feature.
 * Mirrors the backend contract at `${BASE_URL}/job-helper`.
 *
 * TWO REPRESENTATIONS OF A RESUME
 * ──────────────────────────────
 * The server keeps the user's uploaded file untouched *and* a parsed structure.
 * The file is what they send to employers — their layout, their typography — so
 * nothing here ever offers to replace it. The structure is what the agent scores
 * and rewrites, and it can equally be typed in by someone with no file yet.
 *
 * That is why tailoring returns `ResumeEdit[]`: before/after pairs the user
 * applies inside their own document, rather than a generated replacement for it.
 */

// ─── job search ──────────────────────────────────────────────────────────────
export interface JobListing {
  title: string;
  company?: string | null;
  location?: string | null;
  remote: boolean;
  url: string;
  description: string;
  salary?: string | null;
  posted_at?: string | null;
  source?: string | null;
  /** The board returned a teaser; the full posting needs its URL fetched. */
  description_truncated?: boolean;
}

export interface JobSearchResponse {
  provider: string;
  listings: JobListing[];
  /** Coverage caveat from the board — surfaced verbatim, never swallowed. */
  note?: string | null;
}

// ─── applications ────────────────────────────────────────────────────────────
export type ApplicationStatus =
  'saved' | 'applied' | 'interviewing' | 'offer' | 'rejected' | 'withdrawn';

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'saved',
  'applied',
  'interviewing',
  'offer',
  'rejected',
  'withdrawn',
];

export interface JobAnalysis {
  company?: string | null;
  role_title?: string | null;
  location?: string | null;
  employment_type?: string | null;
  seniority?: string | null;
  min_years_experience?: number | null;
  required_skills: string[];
  preferred_skills: string[];
  responsibilities: string[];
  keywords: string[];
  salary_text?: string | null;
  deadline?: string | null;
}

export interface SkillGap {
  matched: string[];
  partial: string[];
  missing: string[];
  match_score: number;
  notes?: string | null;
  learn_first: string[];
  /** Which resume was scored — set when the server cached the gap. */
  resume_id?: string;
}

export interface ApplicationNote {
  content: string;
  created_at: string;
}

export interface Application {
  id: string;
  company?: string | null;
  role_title?: string | null;
  location?: string | null;
  source_url?: string | null;
  /** Absent from list responses — the server projects it away. */
  jd_text?: string;
  analysis?: JobAnalysis;
  gap?: SkillGap | null;
  status: ApplicationStatus;
  applied_at?: string | null;
  deadline?: string | null;
  notes?: ApplicationNote[];
  tailored_resume_id?: string | null;
  followup_nudged_at?: string | null;
  created_at: string;
  updated_at: string;
}

// ─── resumes ─────────────────────────────────────────────────────────────────
export interface ResumeContact {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  links: string[];
}

export interface ResumeExperience {
  company?: string | null;
  title?: string | null;
  location?: string | null;
  start?: string | null;
  end?: string | null;
  bullets: string[];
}

export interface ResumeEducation {
  institution?: string | null;
  degree?: string | null;
  year?: string | null;
  details?: string | null;
}

export interface ResumeProject {
  name?: string | null;
  link?: string | null;
  bullets: string[];
}

export interface ResumeContent {
  contact: ResumeContact;
  headline?: string | null;
  summary?: string | null;
  skills: string[];
  experience: ResumeExperience[];
  projects: ResumeProject[];
  education: ResumeEducation[];
  certifications: string[];
}

/** An empty resume, for the "type it in yourself" form. */
export const emptyResumeContent = (): ResumeContent => ({
  contact: { name: '', email: '', phone: '', location: '', links: [] },
  headline: '',
  summary: '',
  skills: [],
  experience: [],
  projects: [],
  education: [],
  certifications: [],
});

/** Where the untouched original lives. `url` is signed and short-lived. */
export interface ResumeFile {
  path?: string | null;
  url?: string | null;
  filename?: string | null;
  content_type?: string | null;
  size?: number | null;
  uploaded_at?: string | null;
}

/** One suggested change, applicable by hand inside the user's own document. */
export interface ResumeEdit {
  section: string;
  /** The exact existing line. Null means this is an addition. */
  before?: string | null;
  after: string;
  why?: string | null;
}

export interface Resume {
  id: string;
  kind: 'base' | 'tailored';
  label: string;
  /** Absent from list responses — the server projects it away. */
  content?: ResumeContent;
  source?: 'upload' | 'manual' | 'tailored';
  file?: ResumeFile | null;
  application_id?: string | null;
  base_resume_id?: string | null;
  edits?: ResumeEdit[];
  changes?: string[];
  keywords_added?: string[];
  created_at: string;
  updated_at: string;
}

export type DownloadFormat = 'original' | 'pdf' | 'docx';

// ─── chat ────────────────────────────────────────────────────────────────────
/** The HITL proposal this agent raises: a tailored resume awaiting approval. */
export interface TailoredResumeProposal {
  type: 'job_save_tailored_resume';
  approval_id: string;
  application_id?: string;
  company?: string | null;
  role_title?: string | null;
  changes?: string[];
  keywords_added?: string[];
  content?: ResumeContent;
}

export interface JobAgentResult {
  summary?: string;
  resume_status?: string;
  resume_version_id?: string;
  tailored?: unknown;
}

export type QueryResponse =
  | { status: 'done'; thread_id: string; result: JobAgentResult }
  | { status: 'needs_approval'; thread_id: string; proposal: TailoredResumeProposal };

export interface StreamEvent {
  /** 'thread' | 'step' | 'done' | 'needs_approval' | 'error'. */
  type: string;
  node?: string;
  thread_id?: string;
  result?: JobAgentResult;
  proposal?: TailoredResumeProposal;
  message?: string;
  [key: string]: unknown;
}

export interface PendingApproval {
  id?: string;
  thread_id?: string;
  action_type?: string;
  payload?: Record<string, unknown>;
  status?: string;
  created_at?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  result?: JobAgentResult;
  approval?: TailoredResumeProposal;
  resolved?: 'approved' | 'rejected';
  isError?: boolean;
  streaming?: boolean;
}

// ─── display helpers ─────────────────────────────────────────────────────────
export const STATUS_TONE: Record<
  ApplicationStatus,
  'neutral' | 'primary' | 'success' | 'warning' | 'danger'
> = {
  saved: 'neutral',
  applied: 'primary',
  interviewing: 'warning',
  offer: 'success',
  rejected: 'danger',
  withdrawn: 'neutral',
};

/** A role at a company, for a list row or a card title. */
export function applicationLabel(app: Pick<Application, 'role_title' | 'company'>): string {
  return [app.role_title, app.company].filter(Boolean).join(' · ') || 'Untitled role';
}
