import * as React from "react"
import { ArrowLeftIcon, CheckIcon, CircleAlertIcon, CloudOffIcon, RotateCwIcon } from "lucide-react"
import { Link, Navigate, useNavigate, useParams } from "react-router"
import { toast } from "sonner"

import { isTyping } from "@/components/ideas/meta"
import { ComingSoon } from "@/components/page"
import { setCurrentReelTitle } from "@/components/reels/meta"
import { ScriptStage } from "@/components/reels/script-stage"
import type { SaveState } from "@/components/reels/use-script"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ApiError, api, type Reel, type ReelPatch, type StageSlug } from "@/lib/api"
import { REEL_STAGES, findStage } from "@/lib/nav"
import { cn } from "@/lib/utils"

/** /reels/:id with no stage, or an old /reels/script style url. */
export function ReelIndexRedirect() {
  const { id = "" } = useParams()
  return <Navigate to={/^\d+$/.test(id) ? `/reels/${id}/script` : "/reels"} replace />
}

export function ReelWorkspacePage() {
  const { id = "", stage = "" } = useParams()
  if (!/^\d+$/.test(id)) return <Navigate to="/reels" replace />
  if (!findStage(stage)) return <Navigate to={`/reels/${id}/script`} replace />
  return <Workspace key={id} reelId={Number(id)} stage={stage as StageSlug} />
}

export type WorkspaceApi = {
  reel: Reel
  patch: (patch: ReelPatch) => Promise<boolean>
  refresh: () => void
  setScriptSave: (s: SaveState) => void
}

function Workspace({ reelId, stage }: { reelId: number; stage: StageSlug }) {
  const navigate = useNavigate()
  const [reel, setReel] = React.useState<Reel | null>(null)
  const [error, setError] = React.useState<ApiError | null>(null)
  const [metaSave, setMetaSave] = React.useState<SaveState>("idle")
  const [scriptSave, setScriptSave] = React.useState<SaveState>("idle")

  const refresh = React.useCallback(async () => {
    try {
      setReel(await api.getReel(reelId))
      setError(null)
    } catch (e) {
      setError(e as ApiError)
    }
  }, [reelId])

  React.useEffect(() => {
    void refresh()
  }, [refresh])

  React.useEffect(() => {
    setCurrentReelTitle(reel?.title ?? null)
  }, [reel?.title])
  React.useEffect(() => () => setCurrentReelTitle(null), [])

  const patch = React.useCallback(
    async (p: ReelPatch) => {
      setMetaSave("saving")
      try {
        const saved = await api.updateReel(reelId, p)
        setReel((cur) => (cur ? { ...cur, ...pick(saved, p) } : saved))
        setMetaSave("saved")
        return true
      } catch (e) {
        setMetaSave("error")
        toast.error("Not saved", { description: (e as Error).message })
        return false
      }
    },
    [reelId]
  )

  // Esc: leave a text field first, then go back to the files.
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented) return
      if (document.querySelector("[role=dialog], [role=alertdialog], [role=menu], [role=listbox]")) return
      if (isTyping(e.target)) {
        ;(e.target as HTMLElement).blur()
        return
      }
      navigate("/reels")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [navigate])

  if (error) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <Empty className="border py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon" className={error.status === 404 ? undefined : "bg-destructive/10 text-destructive"}>
              <CloudOffIcon />
            </EmptyMedia>
            <EmptyTitle>{error.status === 404 ? "This reel does not exist" : "Could not open this reel"}</EmptyTitle>
            <EmptyDescription>{error.status === 404 ? "It may have been deleted." : error.message}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center gap-2">
            <Button variant="outline" asChild>
              <Link to="/reels">
                <ArrowLeftIcon />
                All reels
              </Link>
            </Button>
            {error.status !== 404 && (
              <Button onClick={() => void refresh()}>
                <RotateCwIcon />
                Try again
              </Button>
            )}
          </EmptyContent>
        </Empty>
      </div>
    )
  }

  const save = combine(metaSave, scriptSave)
  const stageMeta = findStage(stage)!
  const ws: WorkspaceApi | null = reel ? { reel, patch, refresh: () => void refresh(), setScriptSave } : null

  return (
    <div className="flex min-h-full flex-col">
      <div className="sticky top-0 z-[5] border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/75">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 pt-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" asChild className="-ml-2 shrink-0 text-muted-foreground">
                  <Link to="/reels" aria-label="Back to all reels">
                    <ArrowLeftIcon />
                    <span className="hidden sm:inline">Files</span>
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                Back to all reels <span className="ml-1 opacity-70">Esc</span>
              </TooltipContent>
            </Tooltip>
            {reel ? (
              <TitleInput key={reel.id} title={reel.title} onSave={(title) => patch({ title })} />
            ) : (
              <Skeleton className="h-7 w-56" />
            )}
            <SaveIndicator state={save} className="ml-auto shrink-0" />
          </div>
          <Tabs value={stage} onValueChange={(v) => navigate(`/reels/${reelId}/${v}`)} className="-mx-1 overflow-x-auto">
            <TabsList variant="line" className="h-10 gap-0.5 px-1">
              {REEL_STAGES.map((s, i) => {
                const state = reel?.stages[s.slug as StageSlug] ?? "empty"
                return (
                  <TabsTrigger key={s.slug} value={s.slug} className="gap-1.5 px-2.5 text-[0.8rem] sm:px-3">
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-4 items-center justify-center rounded-full text-[0.6rem] font-semibold tabular-nums",
                        state === "done"
                          ? "bg-brand text-white dark:text-black"
                          : state === "draft"
                            ? "bg-amber-500/20 text-amber-700 ring-1 ring-amber-500/50 dark:text-amber-300"
                            : "bg-muted text-muted-foreground"
                      )}
                    >
                      {state === "done" ? <CheckIcon className="size-2.5" strokeWidth={3} /> : i + 1}
                    </span>
                    {s.title}
                    <span className="sr-only">, {state}</span>
                  </TabsTrigger>
                )
              })}
            </TabsList>
          </Tabs>
        </div>
      </div>

      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        {!ws ? (
          <WorkspaceSkeleton />
        ) : stage === "script" ? (
          <ScriptStage key={reelId} ws={ws} />
        ) : (
          <ComingSoon
            icon={stageMeta.icon}
            title={`${stageMeta.title} stage`}
            line="Nothing here yet. This stage gets built from scratch."
          />
        )}
      </div>
    </div>
  )
}

function pick(saved: Reel, p: ReelPatch): Partial<Reel> {
  const out: Partial<Reel> = { updated_at: saved.updated_at }
  if (p.title !== undefined) out.title = saved.title
  if (p.brief !== undefined) out.brief = saved.brief
  if (p.stages !== undefined) out.stages = saved.stages
  return out
}

function combine(a: SaveState, b: SaveState): SaveState {
  if (a === "saving" || b === "saving") return "saving"
  if (a === "error" || b === "error") return "error"
  return "saved"
}

function TitleInput({ title, onSave }: { title: string; onSave: (t: string) => Promise<boolean> }) {
  const [value, setValue] = React.useState(title)
  const timer = React.useRef<number | undefined>(undefined)
  const last = React.useRef(title)

  const commit = React.useCallback(
    (v: string) => {
      window.clearTimeout(timer.current)
      const clean = v.trim().replace(/\s+/g, " ")
      if (!clean || clean === last.current) return
      last.current = clean
      void onSave(clean)
    },
    [onSave]
  )

  return (
    <input
      value={value}
      maxLength={200}
      aria-label="Reel title"
      spellCheck={false}
      onChange={(e) => {
        const v = e.target.value
        setValue(v)
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => commit(v), 800)
      }}
      onBlur={() => {
        if (!value.trim()) setValue(last.current)
        commit(value)
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur()
        if (e.key === "Escape") {
          e.preventDefault()
          window.clearTimeout(timer.current)
          setValue(last.current)
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur())
        }
      }}
      className="h-8 min-w-0 flex-1 truncate rounded-md border border-transparent bg-transparent px-1.5 text-lg font-semibold tracking-tight outline-none hover:border-border focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-xl"
    />
  )
}

function SaveIndicator({ state, className }: { state: SaveState; className?: string }) {
  return (
    <span
      role="status"
      aria-live="polite"
      data-testid="save-indicator"
      className={cn(
        "inline-flex items-center gap-1.5 text-xs",
        state === "error" ? "text-destructive" : "text-muted-foreground",
        className
      )}
    >
      {state === "saving" ? (
        <Spinner className="size-3" />
      ) : state === "error" ? (
        <CircleAlertIcon className="size-3.5" />
      ) : (
        <CheckIcon className="size-3.5 text-brand" />
      )}
      {state === "saving" ? "Saving" : state === "error" ? "Not saved" : "Saved"}
    </span>
  )
}

function WorkspaceSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-96 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
      <Skeleton className="hidden h-56 lg:block" />
    </div>
  )
}
