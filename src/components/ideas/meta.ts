import type { IdeaStatus } from "@/lib/api"

export const STATUS_META: Record<IdeaStatus, { label: string; dot: string; badge: string }> = {
  new: {
    label: "New",
    dot: "bg-sky-500",
    badge: "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  shortlisted: {
    label: "Shortlisted",
    dot: "bg-amber-500",
    badge: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  scripted: {
    label: "Scripted",
    dot: "bg-brand",
    badge: "border-brand/30 bg-brand/10 text-brand",
  },
  dropped: {
    label: "Dropped",
    dot: "bg-muted-foreground/50",
    badge: "border-border bg-muted text-muted-foreground",
  },
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 45) return "just now"
  const m = Math.round(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24)
  if (d < 7) return `${d}d ago`
  if (d < 30) return `${Math.round(d / 7)}w ago`
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" })
}

/** True when focus is in a text field, so single-key shortcuts should not fire. */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)
}
