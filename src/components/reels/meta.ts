import * as React from "react"

import type { Reel, ScriptSource, StageSlug } from "@/lib/api"
import { REEL_STAGES } from "@/lib/nav"

export const TARGET_MIN = 30
export const TARGET_MAX = 40
export const WPM = 170

export function scriptStats(text: string) {
  const lines = text.split("\n").filter((l) => l.trim())
  const words = lines.reduce((n, l) => n + l.trim().split(/\s+/).length, 0)
  return { lines: lines.length, words, seconds: Math.round((words / WPM) * 600) / 10 }
}

export const reelUrl = (reel: Pick<Reel, "id">, stage = "script") => `/reels/${reel.id}/${stage}`

export function formatSeconds(s: number) {
  return `${Math.round(s)} s`
}

export const SOURCE_LABEL: Record<ScriptSource, string> = {
  ai_generate: "AI draft",
  ai_edit: "AI edit",
  manual: "Your edit",
}

/** One short line describing where the reel is. */
export function reelStatus(reel: Reel): { label: string; tone: "muted" | "brand" | "busy" | "error" } {
  const st = reel.script_status.status
  if (st === "generating") return { label: "Writing script", tone: "busy" }
  if (st === "failed") return { label: "Script failed", tone: "error" }
  for (const stage of REEL_STAGES) {
    const state = reel.stages[stage.slug as StageSlug]
    if (state === "done") continue
    if (state === "draft") return { label: `${stage.title} draft`, tone: "muted" }
    if (stage.slug === "script") return { label: "No script yet", tone: "muted" }
    return { label: `Ready for ${stage.title.toLowerCase()}`, tone: "brand" }
  }
  return { label: "Exported", tone: "brand" }
}

/** A stable dark gradient per reel, so cards are told apart at a glance. */
export function reelGradient(id: number) {
  const hue = (id * 47 + 200) % 360
  return `linear-gradient(160deg, oklch(0.36 0.09 ${hue}) 0%, oklch(0.2 0.06 ${(hue + 40) % 360}) 55%, oklch(0.13 0.03 ${(hue + 70) % 360}) 100%)`
}

// --- current reel title, so the breadcrumb in the site header can show it

let currentTitle: string | null = null
const listeners = new Set<() => void>()

export function setCurrentReelTitle(title: string | null) {
  currentTitle = title
  listeners.forEach((l) => l())
}

export function useCurrentReelTitle() {
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => currentTitle
  )
}

/** Lines in `next` that are not part of the longest common subsequence with `prev`. */
export function changedLines(prev: string, next: string): Set<number> {
  const a = prev.split("\n")
  const b = next.split("\n")
  const n = a.length
  const m = b.length
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const same = new Set<number>()
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      same.add(j)
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++
    else j++
  }
  const out = new Set<number>()
  b.forEach((line, k) => !same.has(k) && line.trim() && out.add(k))
  return out
}
