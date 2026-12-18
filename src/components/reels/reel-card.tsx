import { CopyIcon, ExternalLinkIcon, MoreHorizontalIcon, PenLineIcon, PencilIcon, Trash2Icon } from "lucide-react"
import { Link } from "react-router"

import { timeAgo } from "@/components/ideas/meta"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Reel, StageSlug } from "@/lib/api"
import { REEL_STAGES } from "@/lib/nav"
import { cn } from "@/lib/utils"

import { formatSeconds, reelGradient, reelStatus, reelUrl } from "./meta"

export type ReelActions = {
  onOpen: (reel: Reel) => void
  onRename: (reel: Reel) => void
  onDuplicate: (reel: Reel) => void
  onDelete: (reel: Reel) => void
}

/** 9:16 placeholder frame: the first script line as a big caption on a dark gradient. */
export function ReelThumb({ reel, className, small = false }: { reel: Reel; className?: string; small?: boolean }) {
  const generating = reel.script_status.status === "generating"
  return (
    <div
      className={cn("@container relative aspect-[9/16] w-full overflow-hidden bg-zinc-900 text-white", className)}
      style={{ backgroundImage: reelGradient(reel.id) }}
      aria-hidden
    >
      <div className="absolute inset-0 bg-[radial-gradient(120%_70%_at_50%_0%,rgba(255,255,255,0.10),transparent_60%)]" />
      {!small && reel.first_line ? (
        <p
          className="absolute inset-x-[9%] top-[58%] line-clamp-5 -translate-y-1/2 text-center leading-[1.08] font-black tracking-tight break-words uppercase [text-shadow:0_2px_0_rgba(0,0,0,0.55),0_0_18px_rgba(0,0,0,0.35)]"
          style={{ fontSize: "10.5cqi" }}
        >
          {reel.first_line}
        </p>
      ) : !small ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-5 text-center text-white/55">
          {generating ? <Spinner className="size-5" /> : <PenLineIcon className="size-5" />}
          <span className="text-xs font-medium">{generating ? "Writing script" : "No script yet"}</span>
        </div>
      ) : generating ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <Spinner className="size-3.5 text-white/70" />
        </div>
      ) : null}
      {!small && generating && reel.first_line && (
        <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-0.5 text-[0.7rem] font-medium backdrop-blur">
          <Spinner className="size-3" />
          Writing
        </div>
      )}
    </div>
  )
}

export function StageDots({ reel, className }: { reel: Reel; className?: string }) {
  return (
    <div className={cn("flex items-center gap-1", className)} role="img" aria-label={stageSummary(reel)}>
      {REEL_STAGES.map((s) => {
        const state = reel.stages[s.slug as StageSlug]
        return (
          <span
            key={s.slug}
            title={`${s.title}: ${state}`}
            className={cn(
              "size-1.5 rounded-full",
              state === "done" ? "bg-brand" : state === "draft" ? "bg-amber-500" : "bg-muted-foreground/25"
            )}
          />
        )
      })}
    </div>
  )
}

function stageSummary(reel: Reel) {
  return REEL_STAGES.map((s) => `${s.title} ${reel.stages[s.slug as StageSlug]}`).join(", ")
}

function StatusText({ reel }: { reel: Reel }) {
  const st = reelStatus(reel)
  return (
    <span
      className={cn(
        "truncate",
        st.tone === "error" ? "text-destructive" : st.tone === "brand" ? "text-brand" : "text-muted-foreground"
      )}
    >
      {st.label}
    </span>
  )
}

function metaLine(reel: Reel) {
  const s = reel.script_stats
  const parts = [`Edited ${timeAgo(reel.updated_at)}`]
  if (s.words) parts.push(`${s.words} words`, formatSeconds(s.seconds))
  return parts.join(" · ")
}

/** The same four actions, for the right-click menu and the three-dots menu. */
function MenuItems({ reel, actions, kind }: { reel: Reel; actions: ReelActions; kind: "context" | "dropdown" }) {
  const Item = kind === "context" ? ContextMenuItem : DropdownMenuItem
  const Sep = kind === "context" ? ContextMenuSeparator : DropdownMenuSeparator
  return (
    <>
      <Item onSelect={() => actions.onOpen(reel)}>
        <ExternalLinkIcon />
        Open
      </Item>
      <Item onSelect={() => actions.onRename(reel)}>
        <PencilIcon />
        Rename
      </Item>
      <Item onSelect={() => actions.onDuplicate(reel)}>
        <CopyIcon />
        Duplicate
      </Item>
      <Sep />
      <Item variant="destructive" onSelect={() => actions.onDelete(reel)}>
        <Trash2Icon />
        Delete
      </Item>
    </>
  )
}

function MoreMenu({ reel, actions, className }: { reel: Reel; actions: ReelActions; className?: string }) {
  return (
    <DropdownMenu modal={false}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary" size="icon-sm" aria-label={`Actions for ${reel.title}`} className={className}>
              <MoreHorizontalIcon />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>More</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-40">
        <MenuItems reel={reel} actions={actions} kind="dropdown" />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function ReelCard({ reel, actions }: { reel: Reel; actions: ReelActions }) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <Card
          data-testid="reel-card"
          data-reel-id={reel.id}
          className="group/reel relative gap-0 overflow-hidden py-0 transition-[border-color,box-shadow] hover:border-foreground/20 hover:shadow-md has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50"
        >
          <Link to={reelUrl(reel)} className="flex flex-col outline-none" aria-label={`Open ${reel.title}`}>
            <ReelThumb reel={reel} className="border-b transition-[filter] group-hover/reel:brightness-110" />
            <div className="flex min-w-0 flex-col gap-1.5 px-3 pt-2.5 pb-3">
              <p className="truncate text-sm font-medium" title={reel.title}>
                {reel.title}
              </p>
              <div className="flex min-w-0 items-center gap-2 text-xs">
                <StageDots reel={reel} className="shrink-0" />
                <StatusText reel={reel} />
              </div>
              <p className="truncate text-xs text-muted-foreground tabular-nums">{metaLine(reel)}</p>
            </div>
          </Link>
          <MoreMenu
            reel={reel}
            actions={actions}
            className="absolute top-2 right-2 bg-black/45 text-white opacity-0 backdrop-blur transition-opacity group-hover/reel:opacity-100 hover:bg-black/65 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
          />
        </Card>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-40">
        <MenuItems reel={reel} actions={actions} kind="context" />
      </ContextMenuContent>
    </ContextMenu>
  )
}

export function ReelRow({ reel, actions }: { reel: Reel; actions: ReelActions }) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          data-testid="reel-row"
          data-reel-id={reel.id}
          className="group/reel relative flex items-center gap-3 px-2 py-2 transition-colors hover:bg-muted/50 has-[a:focus-visible]:bg-muted/50 sm:px-3"
        >
          <Link to={reelUrl(reel)} className="flex min-w-0 flex-1 items-center gap-3 outline-none" aria-label={`Open ${reel.title}`}>
            <ReelThumb reel={reel} small className="w-9 shrink-0 rounded-md" />
            <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
              <p className="min-w-0 truncate text-sm font-medium sm:flex-1">{reel.title}</p>
              <div className="flex min-w-0 items-center gap-2 text-xs sm:w-44">
                <StageDots reel={reel} className="shrink-0" />
                <StatusText reel={reel} />
              </div>
              <p className="hidden w-28 text-right text-xs text-muted-foreground tabular-nums md:block">
                {reel.script_stats.words ? `${reel.script_stats.words} words · ${formatSeconds(reel.script_stats.seconds)}` : "Empty"}
              </p>
              <p className="text-xs text-muted-foreground tabular-nums sm:w-24 sm:text-right">{timeAgo(reel.updated_at)}</p>
            </div>
          </Link>
          <MoreMenu
            reel={reel}
            actions={actions}
            className="shrink-0 bg-transparent opacity-0 transition-opacity group-hover/reel:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
          />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-40">
        <MenuItems reel={reel} actions={actions} kind="context" />
      </ContextMenuContent>
    </ContextMenu>
  )
}
