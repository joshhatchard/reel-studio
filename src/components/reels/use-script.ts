import * as React from "react"
import { toast } from "sonner"

import { ApiError, api, type ScriptStatus, type ScriptVersion } from "@/lib/api"

import { changedLines } from "./meta"

export type SaveState = "idle" | "saving" | "saved" | "error"

const AUTOSAVE_MS = 1200
const POLL_MS = 1500
const HIGHLIGHT_MS = 2600

export type Revision = { instruction: string; previousId: number; changed: number }

/**
 * The script of one reel: local text with debounced autosave, generation status polling,
 * Ask AI revisions with undo, and version restore.
 */
export function useScript(reelId: number, onReelChanged: () => void) {
  const [text, setText] = React.useState<string | null>(null)
  const [version, setVersion] = React.useState<ScriptVersion | null>(null)
  const [status, setStatus] = React.useState<ScriptStatus>({ status: "idle" })
  const [saveState, setSaveState] = React.useState<SaveState>("idle")
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [revising, setRevising] = React.useState(false)
  const [lastRevision, setLastRevision] = React.useState<Revision | null>(null)
  const [highlight, setHighlight] = React.useState<Set<number>>(new Set())

  const textRef = React.useRef<string>("")
  const savedRef = React.useRef<string>("")
  const timer = React.useRef<number | undefined>(undefined)
  const seq = React.useRef(0)
  const hlTimer = React.useRef<number | undefined>(undefined)
  const onChangedRef = React.useRef(onReelChanged)
  React.useEffect(() => {
    onChangedRef.current = onReelChanged
  }, [onReelChanged])

  const applyServer = React.useCallback((t: string, v: ScriptVersion | null) => {
    textRef.current = t
    savedRef.current = t
    setText(t)
    setVersion(v)
  }, [])

  const flash = React.useCallback((prev: string, next: string) => {
    window.clearTimeout(hlTimer.current)
    setHighlight(changedLines(prev, next))
    hlTimer.current = window.setTimeout(() => setHighlight(new Set()), HIGHLIGHT_MS)
  }, [])

  const load = React.useCallback(async () => {
    try {
      const s = await api.getScript(reelId)
      applyServer(s.text, s.version)
      setStatus(s.status)
      setLoadError(null)
    } catch (e) {
      setLoadError((e as Error).message)
    }
  }, [reelId, applyServer])

  React.useEffect(() => {
    void load()
  }, [load])

  // ---- autosave
  const save = React.useCallback(async () => {
    window.clearTimeout(timer.current)
    const t = textRef.current
    if (t === savedRef.current) return true
    const n = ++seq.current
    setSaveState("saving")
    try {
      const res = await api.saveScript(reelId, t)
      savedRef.current = t
      if (n === seq.current) {
        setVersion(res.version)
        setSaveState("saved")
      }
      onChangedRef.current()
      return true
    } catch (e) {
      if (n === seq.current) setSaveState("error")
      toast.error("Script not saved", { description: (e as Error).message })
      return false
    }
  }, [reelId])

  const change = React.useCallback(
    (t: string) => {
      textRef.current = t
      setText(t)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void save(), AUTOSAVE_MS)
    },
    [save]
  )

  // Save on leave: route change unmounts us, a tab close fires pagehide.
  const saveRef = React.useRef(save)
  React.useEffect(() => {
    saveRef.current = save
  }, [save])
  React.useEffect(() => {
    const onHide = () => {
      if (textRef.current === savedRef.current) return
      void fetch(`/api/reels/${reelId}/script`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textRef.current }),
        keepalive: true,
      })
    }
    window.addEventListener("pagehide", onHide)
    return () => {
      window.removeEventListener("pagehide", onHide)
      void saveRef.current()
    }
  }, [reelId])

  // ---- generation status
  const generating = status.status === "generating"
  React.useEffect(() => {
    if (!generating) return
    let alive = true
    const t = window.setInterval(async () => {
      try {
        const st = await api.scriptStatus(reelId)
        if (!alive || st.status === "generating") return
        const before = textRef.current
        const s = await api.getScript(reelId)
        if (!alive) return
        applyServer(s.text, s.version)
        setStatus(s.status)
        onChangedRef.current()
        if (st.status === "idle") {
          if (before.trim()) flash(before, s.text)
          toast.success("Script ready", { description: `${s.stats.lines} lines, about ${Math.round(s.stats.seconds)} s` })
        } else {
          toast.error(st.kind === "offline" ? "Mac is offline" : "Script generation failed", { description: st.message })
        }
      } catch {
        // keep polling; a blip should not end the wait
      }
    }, POLL_MS)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [generating, reelId, applyServer, flash])

  const generate = React.useCallback(async () => {
    if (!(await save())) return
    try {
      setStatus(await api.generateScript(reelId))
      setLastRevision(null)
      onChangedRef.current()
    } catch (e) {
      toast.error("Could not start generating", { description: (e as Error).message })
    }
  }, [reelId, save])

  // ---- Ask AI
  const revise = React.useCallback(
    async (instruction: string) => {
      window.clearTimeout(timer.current)
      const before = textRef.current
      setRevising(true)
      try {
        const res = await api.reviseScript(reelId, instruction, before)
        if (res.unchanged) {
          savedRef.current = before
          setVersion(res.version)
          toast("No changes", { description: "Claude kept the script as it was. Try saying it another way." })
          return true
        }
        // The user may have typed while waiting; only replace text they have not touched since.
        if (textRef.current !== before) {
          toast.warning("You edited while Claude was working", { description: "Your newer text was kept. The AI version is in history." })
          return false
        }
        applyServer(res.text, res.version)
        flash(before, res.text)
        setSaveState("saved")
        const changed = changedLines(before, res.text).size
        if (res.previous_version_id) setLastRevision({ instruction, previousId: res.previous_version_id, changed })
        onChangedRef.current()
        return true
      } catch (e) {
        const err = e as ApiError
        void save() // the request may not have stored the text on screen
        if (err.status === 503) toast.error("Mac is offline", { description: "Wake the Mac or check ssh mac, then try again." })
        else toast.error("Ask AI failed", { description: err.message })
        return false
      } finally {
        setRevising(false)
      }
    },
    [reelId, applyServer, flash, save]
  )

  const restore = React.useCallback(
    async (versionId: number, label = "Version restored") => {
      if (!(await save())) return false
      const before = textRef.current
      try {
        const s = await api.restoreScript(reelId, versionId)
        applyServer(s.text, s.version)
        flash(before, s.text)
        setSaveState("saved")
        onChangedRef.current()
        toast.success(label)
        return true
      } catch (e) {
        toast.error("Could not restore", { description: (e as Error).message })
        return false
      }
    },
    [reelId, save, applyServer, flash]
  )

  const undo = React.useCallback(async () => {
    if (!lastRevision) return
    if (await restore(lastRevision.previousId, "Undone")) setLastRevision(null)
  }, [lastRevision, restore])

  const dismissFailure = React.useCallback(() => setStatus({ status: "idle" }), [])

  return {
    text,
    version,
    status,
    generating,
    saveState,
    loadError,
    revising,
    lastRevision,
    highlight,
    load,
    change,
    save,
    generate,
    revise,
    restore,
    undo,
    dismissFailure,
  }
}
