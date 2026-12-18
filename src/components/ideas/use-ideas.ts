import * as React from "react"
import { toast } from "sonner"

import { api, type Idea, type IdeaInput } from "@/lib/api"

/** Ideas state with optimistic create, update and delete. Failures roll back and toast. */
export function useIdeas() {
  const [ideas, setIdeas] = React.useState<Idea[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const ref = React.useRef<Idea[]>([])
  React.useLayoutEffect(() => {
    ref.current = ideas ?? []
  }, [ideas])

  const load = React.useCallback(async () => {
    setError(null)
    try {
      setIdeas(await api.listIdeas())
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  React.useEffect(() => {
    void load()
  }, [load])

  const create = React.useCallback(async (input: IdeaInput & { title: string }) => {
    const ts = new Date().toISOString()
    const temp: Idea = {
      id: -Date.now() - Math.floor(Math.random() * 1000),
      title: input.title.trim(),
      note: input.note ?? "",
      tags: input.tags ?? [],
      status: input.status ?? "new",
      pinned: input.pinned ?? false,
      source: "manual",
      batch: null,
      reel_id: null,
      created_at: ts,
      updated_at: ts,
    }
    setIdeas((cur) => [temp, ...(cur ?? [])])
    try {
      const saved = await api.createIdea(input)
      setIdeas((cur) => (cur ?? []).map((i) => (i.id === temp.id ? saved : i)))
      return saved
    } catch (e) {
      setIdeas((cur) => (cur ?? []).filter((i) => i.id !== temp.id))
      toast.error("Could not add idea", { description: (e as Error).message })
      return null
    }
  }, [])

  const update = React.useCallback(async (id: number, patch: IdeaInput) => {
    const before = ref.current.find((i) => i.id === id)
    if (!before || id < 0) return null
    setIdeas((cur) => (cur ?? []).map((i) => (i.id === id ? { ...i, ...patch } : i)))
    try {
      const saved = await api.updateIdea(id, patch)
      // Only take the server's copy of the fields we sent, so a newer local edit is not overwritten.
      setIdeas((cur) =>
        (cur ?? []).map((i) => {
          if (i.id !== id) return i
          const next = { ...i, updated_at: saved.updated_at }
          for (const k of Object.keys(patch) as (keyof IdeaInput)[]) {
            ;(next as Record<string, unknown>)[k] = saved[k]
          }
          return next
        })
      )
      return saved
    } catch (e) {
      setIdeas((cur) =>
        (cur ?? []).map((i) => {
          if (i.id !== id) return i
          const reverted = { ...i }
          for (const k of Object.keys(patch) as (keyof IdeaInput)[]) {
            ;(reverted as Record<string, unknown>)[k] = before[k]
          }
          return reverted
        })
      )
      toast.error("Could not save", { description: (e as Error).message })
      return null
    }
  }, [])

  const remove = React.useCallback(async (ids: number[], quiet = false) => {
    const removed = ref.current.filter((i) => ids.includes(i.id))
    if (!removed.length) return false
    setIdeas((cur) => (cur ?? []).filter((i) => !ids.includes(i.id)))
    const results = await Promise.allSettled(removed.map((i) => api.deleteIdea(i.id)))
    const failed = removed.filter(
      (_, n) => results[n].status === "rejected" && (results[n] as PromiseRejectedResult).reason?.status !== 404
    )
    if (failed.length) {
      setIdeas((cur) => [...failed, ...(cur ?? [])])
      if (!quiet) toast.error(failed.length > 1 ? `Could not delete ${failed.length} ideas` : "Could not delete idea")
      return false
    }
    return true
  }, [])

  /** Adds already-saved ideas (from generate) to the top of the list. */
  const prepend = React.useCallback((added: Idea[]) => {
    setIdeas((cur) => [...added, ...(cur ?? [])])
  }, [])

  /** Swaps in a server copy of one idea (after send to script). */
  const replace = React.useCallback((idea: Idea) => {
    setIdeas((cur) => (cur ?? []).map((i) => (i.id === idea.id ? idea : i)))
  }, [])

  return { ideas, error, load, create, update, remove, prepend, replace }
}

export type IdeasStore = ReturnType<typeof useIdeas>
