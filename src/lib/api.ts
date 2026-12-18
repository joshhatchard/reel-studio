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

export const api = {
  listIdeas: () => request<{ ideas: Idea[] }>("GET", "/ideas").then((r) => r.ideas),
  createIdea: (input: IdeaInput & { title: string }) => request<Idea>("POST", "/ideas", input),
  updateIdea: (id: number, patch: IdeaInput) => request<Idea>("PATCH", `/ideas/${id}`, patch),
  deleteIdea: (id: number) => request<{ deleted: number }>("DELETE", `/ideas/${id}`),
  generateIdeas: (input: { prompt?: string; count?: number }) =>
    request<{ batch: string; ideas: Idea[] }>("POST", "/ideas/generate", input),
}
