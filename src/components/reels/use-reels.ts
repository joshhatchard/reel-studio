import * as React from "react"
import { toast } from "sonner"

import { api, type Reel } from "@/lib/api"

/** Reels for the file browser, with optimistic rename and delete. Polls while a script is generating. */
export function useReels() {
  const [reels, setReels] = React.useState<Reel[] | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const ref = React.useRef<Reel[]>([])
  React.useLayoutEffect(() => {
    ref.current = reels ?? []
  }, [reels])

  const load = React.useCallback(async () => {
    try {
      setReels(await api.listReels())
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  React.useEffect(() => {
    void load()
  }, [load])

  const generating = (reels ?? []).some((r) => r.script_status.status === "generating")
  React.useEffect(() => {
    if (!generating) return
    const t = window.setInterval(() => void load(), 2500)
    return () => window.clearInterval(t)
  }, [generating, load])

  const create = React.useCallback(async () => {
    try {
      const reel = await api.createReel()
      setReels((cur) => [reel, ...(cur ?? [])])
      return reel
    } catch (e) {
      toast.error("Could not create a reel", { description: (e as Error).message })
      return null
    }
  }, [])

  const rename = React.useCallback(async (id: number, title: string) => {
    const before = ref.current.find((r) => r.id === id)
    if (!before) return false
    setReels((cur) => (cur ?? []).map((r) => (r.id === id ? { ...r, title } : r)))
    try {
      const saved = await api.updateReel(id, { title })
      setReels((cur) => (cur ?? []).map((r) => (r.id === id ? saved : r)))
      return true
    } catch (e) {
      setReels((cur) => (cur ?? []).map((r) => (r.id === id ? { ...r, title: before.title } : r)))
      toast.error("Could not rename", { description: (e as Error).message })
      return false
    }
  }, [])

  const duplicate = React.useCallback(async (id: number) => {
    try {
      const copy = await api.duplicateReel(id)
      setReels((cur) => [copy, ...(cur ?? [])])
      toast.success("Reel duplicated", { description: copy.title })
      return copy
    } catch (e) {
      toast.error("Could not duplicate", { description: (e as Error).message })
      return null
    }
  }, [])

  const remove = React.useCallback(async (id: number) => {
    const index = ref.current.findIndex((r) => r.id === id)
    if (index < 0) return false
    const removed = ref.current[index]
    setReels((cur) => (cur ?? []).filter((r) => r.id !== id))
    try {
      await api.deleteReel(id)
      toast.success("Reel deleted", { description: removed.title })
      return true
    } catch (e) {
      setReels((cur) => {
        const next = [...(cur ?? [])]
        next.splice(Math.min(index, next.length), 0, removed)
        return next
      })
      toast.error("Could not delete", { description: (e as Error).message })
      return false
    }
  }, [])

  return { reels, error, load, create, rename, duplicate, remove }
}
