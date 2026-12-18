import * as React from "react"
import {
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  CloudOffIcon,
  HistoryIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SparklesIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react"

import { timeAgo } from "@/components/ideas/meta"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Kbd } from "@/components/ui/kbd"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { api, type ScriptVersion } from "@/lib/api"
import { MOD_KEY } from "@/lib/nav"
import { cn } from "@/lib/utils"
import type { WorkspaceApi } from "@/pages/reel-workspace"

import { SOURCE_LABEL, TARGET_MAX, TARGET_MIN, WPM, formatSeconds, scriptStats } from "./meta"
import { useScript } from "./use-script"

const CHIPS = [
  { label: "Tighter", instruction: "Tighten it: cut filler and the weakest line so it lands around 32 seconds. Keep the best jokes." },
  { label: "Funnier", instruction: "Make it funnier: sharper, more specific details and reactions. Keep the story and the shape." },
  { label: "Punchier hook", instruction: "Make line 1 a punchier hook: state the situation faster so nobody scrolls past. Change only line 1 unless line 2 must follow." },
  { label: "Stronger ending", instruction: "Make the last line land harder as a short, dry button. Change only the ending." },
]

export function ScriptStage({ ws }: { ws: WorkspaceApi }) {
  const { reel } = ws
  const script = useScript(reel.id, ws.refresh)
  const { setScriptSave } = ws
  React.useEffect(() => setScriptSave(script.saveState), [script.saveState, setScriptSave])

  const text = script.text ?? ""
  const stats = React.useMemo(() => scriptStats(text), [text])
  const busy = script.generating || script.revising
  const [confirmRegen, setConfirmRegen] = React.useState(false)
  const scriptDone = reel.stages.script === "done"

  if (script.loadError) {
    return (
      <Card className="items-center gap-3 py-12 text-center">
        <CloudOffIcon className="size-5 text-destructive" />
        <p className="text-sm">Could not load the script. {script.loadError}</p>
        <Button variant="outline" size="sm" onClick={() => void script.load()}>
          Try again
        </Button>
      </Card>
    )
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-6">
      <div className="flex min-w-0 flex-col gap-4">
        <BriefPanel brief={reel.brief} fromIdea={reel.idea_id != null} onSave={(brief) => ws.patch({ brief })} />

        {script.status.status === "failed" && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3.5 sm:flex-row sm:items-center"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              {script.status.kind === "offline" ? (
                <CloudOffIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
              ) : (
                <CircleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
              )}
              <div className="min-w-0 text-sm">
                <p className="font-medium">{script.status.kind === "offline" ? "Mac is offline" : "The script was not written"}</p>
                <p className="text-muted-foreground">
                  {script.status.kind === "offline"
                    ? "Claude runs on the Mac. Wake it or check ssh mac, then retry. You can also write the script yourself below."
                    : script.status.message}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2 max-sm:justify-end">
              <Button variant="ghost" size="sm" onClick={script.dismissFailure}>
                Dismiss
              </Button>
              <Button size="sm" onClick={() => void script.generate()}>
                <RotateCcwIcon />
                Retry
              </Button>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="text-sm font-medium">Script</h2>
            <VersionLine version={script.version} />
            <div className="ml-auto flex items-center gap-1">
              <HistoryPopover reelId={reel.id} current={script.version} disabled={busy} onRestore={(id) => script.restore(id)} />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => (text.trim() ? setConfirmRegen(true) : void script.generate())}
                  >
                    <RefreshCwIcon />
                    <span className="max-sm:hidden">{text.trim() ? "Regenerate" : "Generate"}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Write a new draft from the brief</TooltipContent>
              </Tooltip>
              <Button
                variant={scriptDone ? "secondary" : "outline"}
                size="sm"
                disabled={!text.trim() || busy}
                aria-pressed={scriptDone}
                onClick={() => void ws.patch({ stages: { script: scriptDone ? "draft" : "done" } })}
                className={cn(scriptDone && "text-brand")}
              >
                <CheckIcon />
                {scriptDone ? "Done" : "Mark done"}
              </Button>
            </div>
          </div>

          <StatsStrip stats={stats} className="lg:hidden" />

          {script.text === null ? (
            <Skeleton className="h-80 w-full rounded-xl" />
          ) : (
            <ScriptEditor
              value={text}
              onChange={script.change}
              onBlur={() => void script.save()}
              highlight={script.highlight}
              generating={script.generating}
              revising={script.revising}
            />
          )}
        </div>

        <AskAi
          disabled={busy || !text.trim()}
          busy={script.revising}
          emptyScript={!text.trim()}
          onAsk={script.revise}
          lastRevision={script.lastRevision}
          onUndo={() => void script.undo()}
        />
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-[6.5rem] flex flex-col gap-4">
          <StatsCard stats={stats} />
          <Card className="gap-2 px-4 py-3.5 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">How it works</p>
            <p>One spoken line per line. It saves itself a moment after you stop typing.</p>
            <p>Ask AI rewrites the whole script as a new version. Undo or History brings any version back.</p>
          </Card>
        </div>
      </aside>

      <AlertDialog open={confirmRegen} onOpenChange={setConfirmRegen}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Write a new draft from the brief?</AlertDialogTitle>
            <AlertDialogDescription>
              Claude writes a fresh script from the brief. The current one stays in version history, nothing is lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void script.generate()}>
              <RefreshCwIcon />
              Regenerate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ---------------------------------------------------------------------------- brief

function BriefPanel({ brief, fromIdea, onSave }: { brief: string; fromIdea: boolean; onSave: (b: string) => Promise<boolean> }) {
  const [open, setOpen] = React.useState(() => !brief)
  const [value, setValue] = React.useState(brief)
  const timer = React.useRef<number | undefined>(undefined)
  const last = React.useRef(brief)
  const commit = (v: string) => {
    window.clearTimeout(timer.current)
    if (v.trim() === last.current.trim()) return
    last.current = v
    void onSave(v)
  }
  const preview = value.trim().split("\n")[0]

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-xl border bg-card">
      <CollapsibleTrigger className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className="shrink-0 text-xs font-medium tracking-wide text-muted-foreground uppercase">Brief</span>
        {fromIdea && (
          <Badge variant="outline" className="shrink-0 font-normal text-muted-foreground max-sm:hidden">
            From idea
          </Badge>
        )}
        <span className={cn("min-w-0 flex-1 truncate text-sm", open && "invisible", !preview && "text-muted-foreground")}>
          {preview || "What is this reel about? Regenerate writes from this."}
        </span>
        <ChevronDownIcon className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </CollapsibleTrigger>
      <CollapsibleContent className="px-3.5 pb-3.5">
        <Textarea
          value={value}
          maxLength={5000}
          aria-label="Brief"
          placeholder="The situation, who is in it, the beat that lands. Generate and Regenerate write from this."
          onChange={(e) => {
            const v = e.target.value
            setValue(v)
            window.clearTimeout(timer.current)
            timer.current = window.setTimeout(() => commit(v), 900)
          }}
          onBlur={() => commit(value)}
          className="min-h-20 resize-none text-sm"
        />
      </CollapsibleContent>
    </Collapsible>
  )
}

// ---------------------------------------------------------------------------- editor

/**
 * One textarea over a mirror of the same text. The mirror sets the height (so the box grows with the
 * script), draws the line numbers in the gutter, and paints the briefly highlighted changed lines.
 */
function ScriptEditor({
  value,
  onChange,
  onBlur,
  highlight,
  generating,
  revising,
}: {
  value: string
  onChange: (v: string) => void
  onBlur: () => void
  highlight: Set<number>
  generating: boolean
  revising: boolean
}) {
  const lines = value.split("\n")
  const numbers = lines.reduce<(number | null)[]>((acc, l) => {
    const prev = acc.reduce<number>((m, n) => (n ?? m), 0)
    return [...acc, l.trim() ? prev + 1 : null]
  }, [])
  const shared = "px-4 py-3.5 pl-11 text-[0.95rem] leading-[1.65rem] sm:py-4 sm:pl-14 sm:text-base sm:leading-8 md:text-base whitespace-pre-wrap break-words"

  return (
    <div
      className={cn(
        "relative grid rounded-xl border bg-card shadow-xs transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
        (generating || revising) && "border-dashed"
      )}
    >
      <div aria-hidden className={cn(shared, "pointer-events-none col-start-1 row-start-1 min-h-72 text-transparent")}>
        {lines.map((l, i) => (
          <div
            key={i}
            className={cn(
              "relative -mx-2 rounded-md px-2 transition-colors duration-700",
              highlight.has(i) ? "bg-brand/15 duration-150" : "bg-transparent"
            )}
          >
            {numbers[i] != null && (
              <span className="absolute top-0 -left-8 w-6 text-right font-mono text-xs leading-[inherit] text-muted-foreground/60 tabular-nums select-none sm:-left-10">
                {numbers[i]}
              </span>
            )}
            {l || "​"}
          </div>
        ))}
        {"​"}
      </div>
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        readOnly={generating || revising}
        aria-label="Script, one spoken line per line"
        data-testid="script-editor"
        spellCheck
        placeholder={generating ? "" : "Write the script here, one spoken line per line.\nThe first line is the hook."}
        className={cn(
          shared,
          "col-start-1 row-start-1 field-sizing-fixed h-full min-h-0 resize-none overflow-hidden rounded-xl border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent",
          (generating || revising) && "opacity-50"
        )}
      />
      {generating && <GeneratingOverlay hasText={!!value.trim()} />}
    </div>
  )
}

function GeneratingOverlay({ hasText }: { hasText: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-start gap-5 overflow-hidden rounded-xl px-6 pt-10" role="status">
      <div className="flex items-center gap-2.5 rounded-full border bg-background/90 px-4 py-2 text-sm shadow-sm backdrop-blur">
        <Spinner className="size-4 text-brand" />
        <span className="font-medium">Writing the script from the brief</span>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">Usually 20 to 60 seconds. You can leave this page, it keeps going.</p>
      {!hasText && (
        <div className="flex w-full max-w-lg flex-col gap-3 pt-2">
          {[92, 70, 84, 58, 76].map((w, i) => (
            <Skeleton key={i} className="h-4" style={{ width: `${w}%`, animationDelay: `${i * 90}ms` }} />
          ))}
        </div>
      )}
    </div>
  )
}

function VersionLine({ version }: { version: ScriptVersion | null }) {
  if (!version) return <span className="text-xs text-muted-foreground">No versions yet</span>
  return (
    <span className="truncate text-xs text-muted-foreground">
      {SOURCE_LABEL[version.source]}, {timeAgo(version.created_at)}
    </span>
  )
}

// ---------------------------------------------------------------------------- stats

type Stats = { lines: number; words: number; seconds: number }

function gauge(seconds: number) {
  const inRange = seconds >= TARGET_MIN && seconds <= TARGET_MAX
  const label =
    seconds === 0
      ? `Target ${TARGET_MIN} to ${TARGET_MAX} s`
      : inRange
        ? "In range"
        : seconds < TARGET_MIN
          ? `${Math.ceil(TARGET_MIN - seconds)} s short`
          : `${Math.ceil(seconds - TARGET_MAX)} s over`
  return { inRange, label, value: Math.min(100, (seconds / 60) * 100) }
}

function Gauge({ seconds, className }: { seconds: number; className?: string }) {
  const g = gauge(seconds)
  return (
    <div className={cn("relative", className)}>
      <Progress
        value={g.value}
        aria-label={`Estimated ${Math.round(seconds)} seconds, target ${TARGET_MIN} to ${TARGET_MAX}`}
        className={cn(
          "h-1.5",
          seconds === 0
            ? "[&>[data-slot=progress-indicator]]:bg-muted-foreground/30"
            : g.inRange
              ? "[&>[data-slot=progress-indicator]]:bg-brand"
              : "[&>[data-slot=progress-indicator]]:bg-amber-500"
        )}
      />
      {/* Target band, 30 to 40 s on a 0 to 60 s scale */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-1 -bottom-1 rounded-sm border border-foreground/25"
        style={{ left: `${(TARGET_MIN / 60) * 100}%`, width: `${((TARGET_MAX - TARGET_MIN) / 60) * 100}%` }}
      />
    </div>
  )
}

function StatsCard({ stats }: { stats: Stats }) {
  const g = gauge(stats.seconds)
  return (
    <Card className="gap-4 px-4 py-4" data-testid="script-stats">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Length</span>
        <span
          className={cn(
            "text-xs font-medium",
            stats.seconds === 0 ? "text-muted-foreground" : g.inRange ? "text-brand" : "text-amber-600 dark:text-amber-400"
          )}
        >
          {g.label}
        </span>
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-4xl font-semibold tracking-tight tabular-nums">{Math.round(stats.seconds)}</span>
        <span className="text-sm text-muted-foreground">seconds</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <Gauge seconds={stats.seconds} />
        <div className="flex justify-between text-[0.65rem] text-muted-foreground tabular-nums">
          <span>0</span>
          <span className="-ml-3">
            {TARGET_MIN} to {TARGET_MAX}
          </span>
          <span>60 s</span>
        </div>
      </div>
      <Separator />
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Lines" value={stats.lines} />
        <Stat label="Words" value={stats.words} />
      </div>
      <p className="text-[0.7rem] text-muted-foreground">Estimated at {WPM} words per minute.</p>
    </Card>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col">
      <span className="text-xl font-semibold tabular-nums">{value}</span>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  )
}

function StatsStrip({ stats, className }: { stats: Stats; className?: string }) {
  const g = gauge(stats.seconds)
  return (
    <div className={cn("flex items-center gap-3 text-xs text-muted-foreground tabular-nums", className)} data-testid="script-stats-strip">
      <span>
        <b className="font-semibold text-foreground">{stats.lines}</b> lines
      </span>
      <span>
        <b className="font-semibold text-foreground">{stats.words}</b> words
      </span>
      <span className={cn(stats.seconds > 0 && (g.inRange ? "text-brand" : "text-amber-600 dark:text-amber-400"))}>
        <b className="font-semibold">{formatSeconds(stats.seconds)}</b>
      </span>
      <Gauge seconds={stats.seconds} className="ml-auto w-24 sm:w-32" />
    </div>
  )
}

// ---------------------------------------------------------------------------- Ask AI

function AskAi({
  disabled,
  busy,
  emptyScript,
  onAsk,
  lastRevision,
  onUndo,
}: {
  disabled: boolean
  busy: boolean
  emptyScript: boolean
  onAsk: (instruction: string) => Promise<boolean>
  lastRevision: { instruction: string; changed: number } | null
  onUndo: () => void
}) {
  const [value, setValue] = React.useState("")
  const ref = React.useRef<HTMLTextAreaElement>(null)
  const submit = async (instruction = value) => {
    const clean = instruction.trim()
    if (!clean || disabled) return
    if (await onAsk(clean)) setValue("")
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div
        className={cn(
          "flex items-end gap-2 rounded-xl border bg-card p-2 pl-3 shadow-xs transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
          busy && "border-brand/40"
        )}
      >
        <SparklesIcon className="mb-2 size-4 shrink-0 text-brand" />
        <Textarea
          ref={ref}
          rows={1}
          value={value}
          maxLength={1000}
          aria-label="Ask AI to change the script"
          data-testid="ask-ai"
          disabled={busy}
          placeholder={emptyScript ? "Write or generate a script first, then ask for changes" : 'Ask AI: "make line 3 funnier", "tighten to 35 seconds"'}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey || !e.shiftKey)) {
              e.preventDefault()
              void submit()
            }
          }}
          className="max-h-40 min-h-8 resize-none border-0 bg-transparent px-0 py-1.5 shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
        <span className="mb-1.5 hidden shrink-0 items-center gap-0.5 sm:flex">
          <Kbd>{MOD_KEY}</Kbd>
          <Kbd>Enter</Kbd>
        </span>
        <Button size="icon-sm" aria-label="Send to AI" disabled={disabled || !value.trim()} onClick={() => void submit()} className="mb-0.5">
          {busy ? <Spinner /> : <ArrowUpIcon />}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {CHIPS.map((c) => (
          <Button
            key={c.label}
            variant="outline"
            size="xs"
            disabled={disabled}
            onClick={() => void submit(c.instruction)}
            className="rounded-full px-2.5"
          >
            {c.label}
          </Button>
        ))}
        {busy && <span className="ml-1 text-xs text-muted-foreground">Claude is rewriting the script</span>}
      </div>

      {lastRevision && !busy && (
        <div className="flex items-center gap-2 rounded-lg bg-brand/10 px-3 py-2 text-xs" role="status" data-testid="revision-note">
          <CheckIcon className="size-3.5 shrink-0 text-brand" />
          <span className="min-w-0 flex-1 truncate">
            Applied "{lastRevision.instruction}". {lastRevision.changed} {lastRevision.changed === 1 ? "line" : "lines"} changed.
          </span>
          <Button variant="ghost" size="xs" onClick={onUndo} className="shrink-0">
            <Undo2Icon />
            Undo
          </Button>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------- history

function HistoryPopover({
  reelId,
  current,
  disabled,
  onRestore,
}: {
  reelId: number
  current: ScriptVersion | null
  disabled: boolean
  onRestore: (id: number) => Promise<boolean>
}) {
  const [open, setOpen] = React.useState(false)
  const [versions, setVersions] = React.useState<ScriptVersion[] | null>(null)
  const [preview, setPreview] = React.useState<number | null>(null)

  React.useEffect(() => {
    if (!open) return
    setVersions(null)
    setPreview(null)
    api
      .scriptVersions(reelId)
      .then(setVersions)
      .catch(() => setVersions([]))
  }, [open, reelId, current?.id])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" disabled={disabled || !current}>
          <HistoryIcon />
          <span className="max-sm:hidden">History</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] gap-0 p-0">
        <div className="flex items-center justify-between border-b px-3.5 py-2.5">
          <p className="text-sm font-medium">Version history</p>
          <Button variant="ghost" size="icon-xs" aria-label="Close" onClick={() => setOpen(false)}>
            <XIcon />
          </Button>
        </div>
        <ScrollArea className="max-h-[min(26rem,60svh)]">
          {!versions ? (
            <div className="flex flex-col gap-2 p-3.5">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : versions.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No versions yet.</p>
          ) : (
            <ul className="flex flex-col p-1.5" data-testid="version-list">
              {versions.map((v) => {
                const isCurrent = v.id === current?.id
                const open = preview === v.id
                return (
                  <li key={v.id} className={cn("rounded-lg", open && "bg-muted/60")}>
                    <button
                      type="button"
                      onClick={() => setPreview(open ? null : v.id)}
                      className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <span
                        className={cn(
                          "mt-1.5 size-2 shrink-0 rounded-full",
                          v.source === "manual" ? "bg-muted-foreground/50" : "bg-violet-500"
                        )}
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex items-center gap-2 text-sm">
                          <span className="font-medium">{SOURCE_LABEL[v.source]}</span>
                          <span className="text-xs text-muted-foreground">{timeAgo(v.created_at)}</span>
                          {isCurrent && (
                            <Badge variant="outline" className="ml-auto h-5 border-brand/30 font-normal text-brand">
                              Current
                            </Badge>
                          )}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {v.note || v.text.split("\n").find((l) => l.trim()) || "Empty"}
                        </span>
                      </span>
                    </button>
                    {open && (
                      <div className="flex flex-col gap-2 px-2.5 pb-2.5">
                        <pre className="max-h-48 overflow-auto rounded-md border bg-background p-2.5 font-sans text-xs leading-relaxed whitespace-pre-wrap">
                          {v.text || "Empty"}
                        </pre>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {v.stats.lines} lines, {v.stats.words} words, {formatSeconds(v.stats.seconds)}
                          </span>
                          <Button
                            size="xs"
                            disabled={isCurrent}
                            onClick={async () => {
                              if (await onRestore(v.id)) setOpen(false)
                            }}
                          >
                            <RotateCcwIcon />
                            {isCurrent ? "Current" : "Restore"}
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}
