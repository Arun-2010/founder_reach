export type Mode = 'local' | 'demo'
export type Project = { id: string; title: string; description: string; tags: string[]; url: string | null }
export type Profile = {
  name: string; email: string | null; summary: string; skills: string[]; projects: Project[];
  education: string[]; experience: string[]; interests: string[];
  preferred_roles: string[]; preferred_locations: string[]; preferred_industries: string[];
}
export const emptyProfile: Profile = {
  name: '', email: null, summary: '', skills: [], projects: [], education: [], experience: [],
  interests: [], preferred_roles: [], preferred_locations: [], preferred_industries: [],
}
export type Parsed = { draft: Profile; warnings: string[]; missing: string[]; engine: 'ollama' | 'deterministic' }
export type VideoType = 'intro' | 'project_demo'
export type VideoInput = { title: string; type: VideoType; project_id: string | null; url: string; duration_seconds: number | null }
export type Video = VideoInput & { id: string; created_at: string; updated_at: string }
export type Source = { url: string; checked_at: string; label: string }
export type Match = {
  score: number | null; raw_score: number | null; coverage: number;
  components: { key: string; label: string; weight: number; value: number | null; evidence: string; source: Source | null }[];
  reasons: string[]; project_id: string | null;
}
export type Founder = {
  id: string; name: string; title: string; background: string; education: string[]; past_companies: string[];
  professional_profile_url: string | null; source_urls: Source[]; checked_at: string | null; is_demo: boolean; saved: boolean; match: Match;
  startup: { name: string; website: string | null; industry: string; location: string; description: string; product: string;
    product_tags: string[]; technology_tags: string[]; source_urls: Source[]; checked_at: string | null };
  contact: { email: string | null; source_url: string | null; provenance: string; ownership: string; syntax_status: string;
    domain_status: string; mailbox_status: string; checked_at: string | null; notes: string };
}
export type Quality = {
  status: 'scored' | 'unavailable'; mode: 'ollama_hybrid' | 'rule_based'; overall: number | null;
  dimensions: Record<string, number> | null; suggestions: string[]; flags: { excerpt: string; reason: string }[]; draft_hash: string;
}
export type Evidence = { id: string; kind: 'candidate' | 'company' | 'founder' | 'match'; text: string; source: Source | null }
export type Generation = {
  subject: string; body: string; outcome: 'ready_for_review' | 'needs_attention'; engine_used: 'ollama' | 'template';
  template_type: string; evidence: Evidence[]; repair_count: number; checks: { code: string; passed: boolean; detail: string }[];
  warnings: string[]; trace: { step: string; outcome: string }[]; quality_report: Quality | null; fallback_reason: string | null;
}
export type Status = 'draft' | 'test_sent' | 'follow_up' | 'replied'
export const statusLabel: Record<Status, string> = { draft: 'Draft', test_sent: 'Test sent', follow_up: 'Follow-up · manual', replied: 'Replied · manual' }
export type Attempt = { id: string; transport: string; actual_recipient: string; outcome: string; sanitized_error: string | null; created_at: string }
export type Draft = {
  id: string; founder_id: string; founder_name: string; company_name: string; subject: string; body: string;
  video_id: string | null; video_url_snapshot: string | null; evidence_snapshot: Evidence[]; status: Status;
  generation_metadata: Partial<Generation> & { user_edited?: boolean }; actual_test_recipient: string | null;
  transport: string | null; created_at: string; updated_at: string; sent_at: string | null; attempts: Attempt[];
}
export type Dashboard = {
  matched: number; saved: number; drafts: number; test_sent: number; videos: number; profile_complete: boolean; name: string;
  recent: { id: string; founder: string; startup: string; status: Status; at: string }[];
}
export type Settings = {
  workspace: Mode; founders: number; data_source: string; mail_mode: string; mail_ready: boolean;
  test_recipient: string | null; ollama_status: 'disabled' | 'ready' | 'offline' | 'model_missing'; ollama_model: string;
}
export type Sent = { id: string; status: Status; outcome: string; transport: string; recipient: string; detail: string | null }

const body = (value: unknown) => JSON.stringify(value)

export async function api<T>(mode: Mode, path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  headers.set('X-Workspace', mode)
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  let response: Response
  try {
    response = await fetch('/api' + path, { ...options, headers })
  } catch {
    throw new Error('Could not reach the FounderReach server. Check that the backend is running.')
  }
  if (!response.ok) {
    const data: { detail?: string | { msg: string }[] } = await response.json().catch(() => ({}))
    const message = Array.isArray(data.detail) ? data.detail.map(item => item.msg).join(' ') : data.detail
    throw new Error(message || 'The request failed (' + response.status + ').')
  }
  if (response.status === 204) return undefined as T
  return response.json()
}

export const write = (method: string, value?: unknown): RequestInit => ({ method, body: value === undefined ? undefined : body(value) })
export const dateTime = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
export const initials = (value: string) => value.trim().split(/\s+/).slice(0, 2).map(word => word[0] ?? '').join('').toUpperCase() || 'FR'
