/** Tiny JSON client for serve.py's /api. */

export const IDEA_STATUSES = ["new", "shortlisted", "scripted", "dropped"] as const
export type IdeaStatus = (typeof IDEA_STATUSES)[number]

export type Idea = {
  id: number
  title: string
  note: string
  tags: string[]
  status: IdeaStatus
  pinned: boolean
  source: "manual" | "ai"
  batch: string | null
  reel_id: number | null
  created_at: string
  updated_at: string
}

export type IdeaInput = Partial<Pick<Idea, "title" | "note" | "tags" | "status" | "pinned">>

export class ApiError extends Error {
  status: number
  field?: string
  constructor(status: number, message: string, field?: string) {
    super(message)
    this.status = status
    this.field = field
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, "Can't reach the server. Check that serve.py is running.")
  }
  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    // non-JSON reply, handled below
  }
  if (!res.ok) {
    const err = (data ?? {}) as { error?: string; field?: string }
    throw new ApiError(res.status, err.error ?? `Request failed (${res.status})`, err.field)
  }
  return data as T
}

export const STAGE_SLUGS = ["script", "voice", "storyboard", "render", "compare", "export"] as const
export type StageSlug = (typeof STAGE_SLUGS)[number]
export type StageState = "empty" | "draft" | "done"

export type ScriptStats = { lines: number; words: number; seconds: number }
export type ScriptStatus =
  | { status: "idle" }
  | { status: "generating"; started_at: string }
  | { status: "failed"; kind: "offline" | "error"; message: string; at: string }

export type Reel = {
  id: number
  title: string
  idea_id: number | null
  brief: string
  stages: Record<StageSlug, StageState>
  first_line: string
  script_stats: ScriptStats
  script_status: ScriptStatus
  created_at: string
  updated_at: string
}

export type ReelPatch = Partial<{ title: string; brief: string; stages: Partial<Record<StageSlug, StageState>> }>

export type ScriptSource = "ai_generate" | "ai_edit" | "manual"
export type ScriptVersion = {
  id: number
  reel_id: number
  text: string
  source: ScriptSource
  note: string
  created_at: string
  stats: ScriptStats
}

export type Script = {
  reel_id: number
  text: string
  version: ScriptVersion | null
  stats: ScriptStats
  status: ScriptStatus
}

export type ScriptSave = Script & { coalesced: boolean; changed: boolean }
export type ScriptRevision = Script & { previous_version_id: number | null; unchanged: boolean }

export const api = {
  listIdeas: () => request<{ ideas: Idea[] }>("GET", "/ideas").then((r) => r.ideas),
  createIdea: (input: IdeaInput & { title: string }) => request<Idea>("POST", "/ideas", input),
  updateIdea: (id: number, patch: IdeaInput) => request<Idea>("PATCH", `/ideas/${id}`, patch),
  deleteIdea: (id: number) => request<{ deleted: number }>("DELETE", `/ideas/${id}`),
  generateIdeas: (input: { prompt?: string; count?: number }) =>
    request<{ batch: string; ideas: Idea[] }>("POST", "/ideas/generate", input),
  sendToScript: (ideaId: number) =>
    request<{ reel: Reel; idea: Idea; existing: boolean }>("POST", `/ideas/${ideaId}/send-to-script`),

  listReels: () => request<{ reels: Reel[] }>("GET", "/reels").then((r) => r.reels),
  getReel: (id: number) => request<Reel>("GET", `/reels/${id}`),
  createReel: (input: { title?: string; brief?: string } = {}) => request<Reel>("POST", "/reels", input),
  updateReel: (id: number, patch: ReelPatch) => request<Reel>("PATCH", `/reels/${id}`, patch),
  deleteReel: (id: number) => request<{ deleted: number }>("DELETE", `/reels/${id}`),
  duplicateReel: (id: number) => request<Reel>("POST", `/reels/${id}/duplicate`),

  getScript: (id: number) => request<Script>("GET", `/reels/${id}/script`),
  saveScript: (id: number, text: string) => request<ScriptSave>("PUT", `/reels/${id}/script`, { text }),
  scriptVersions: (id: number) =>
    request<{ versions: ScriptVersion[] }>("GET", `/reels/${id}/script/versions`).then((r) => r.versions),
  restoreScript: (id: number, versionId: number) =>
    request<Script>("POST", `/reels/${id}/script/restore`, { version_id: versionId }),
  scriptStatus: (id: number) => request<ScriptStatus>("GET", `/reels/${id}/script/status`),
  generateScript: (id: number) => request<ScriptStatus>("POST", `/reels/${id}/script/generate`),
  reviseScript: (id: number, instruction: string, text?: string) =>
    request<ScriptRevision>("POST", `/reels/${id}/script/revise`, { instruction, text }),
}
