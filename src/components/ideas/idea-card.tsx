import { FilmIcon, MoreHorizontalIcon, PenLineIcon, PinIcon, PinOffIcon, SparklesIcon, Trash2Icon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { IDEA_STATUSES, type Idea, type IdeaStatus } from "@/lib/api"
import { cn } from "@/lib/utils"

import { STATUS_META, timeAgo } from "./meta"

export type CardActions = {
  onOpen: (idea: Idea) => void
  onPin: (idea: Idea) => void
  onStatus: (idea: Idea, status: IdeaStatus) => void
  onDelete: (idea: Idea) => void
  onSend: (idea: Idea) => void
}

export function StatusBadge({ status, className }: { status: IdeaStatus; className?: string }) {
  const m = STATUS_META[status]
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-normal", m.badge, className)}>
      <span className={cn("size-1.5 rounded-full", m.dot)} />
      {m.label}
    </Badge>
  )
}

export function IdeaCard({
  idea,
  actions,
  variant = "list",
  draggable = false,
  dragging = false,
  onDragStart,
  onDragEnd,
}: {
  idea: Idea
  actions: CardActions
  variant?: "list" | "board"
  draggable?: boolean
  dragging?: boolean
  onDragStart?: (e: React.DragEvent) => void
  onDragEnd?: () => void
}) {
  const pending = idea.id < 0
  const dropped = idea.status === "dropped"

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Open idea: ${idea.title}`}
      data-testid="idea-card"
      data-idea-id={idea.id}
      draggable={draggable && !pending}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={() => !pending && actions.onOpen(idea)}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget && !pending) {
          e.preventDefault()
          actions.onOpen(idea)
        }
      }}
      className={cn(
        "group/idea relative flex cursor-pointer flex-col gap-2 rounded-xl border bg-card p-3.5 text-left shadow-xs transition-[border-color,box-shadow,opacity] outline-none",
        "hover:border-foreground/20 hover:shadow-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        idea.pinned && "border-brand/35 hover:border-brand/55",
        draggable && "active:cursor-grabbing",
        dragging && "opacity-40",
        pending && "cursor-default opacity-70"
      )}
    >
      <div className="flex items-start gap-2">
        <p
          className={cn(
            "min-w-0 flex-1 text-[0.925rem] leading-snug font-medium text-pretty break-words max-md:pr-24",
            idea.pinned && "pr-7",
            dropped && "text-muted-foreground line-through decoration-muted-foreground/40"
          )}
        >
          {idea.title}
        </p>
        {/* Actions float over the title's end so they don't take width when hidden. */}
        {idea.pinned && (
          <PinIcon aria-hidden className="absolute top-4 right-4 size-3.5 fill-current text-brand max-md:hidden" />
        )}
        <div
          className={cn(
            "absolute top-2 right-2 flex items-center rounded-lg bg-card transition-opacity",
            "opacity-0 group-hover/idea:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100 max-md:opacity-100"
          )}
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={idea.reel_id ? "Open reel" : "Send to script"}
                data-testid="send-to-script"
                disabled={pending}
                onClick={(e) => {
                  e.stopPropagation()
                  actions.onSend(idea)
                }}
                className={cn("text-muted-foreground", idea.reel_id && "text-brand hover:text-brand")}
              >
                {idea.reel_id ? <FilmIcon /> : <PenLineIcon />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{idea.reel_id ? "Open reel" : "Send to script"}</TooltipContent>
          </Tooltip>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={idea.pinned ? "Unpin" : "Pin"}
            aria-pressed={idea.pinned}
            disabled={pending}
            onClick={(e) => {
              e.stopPropagation()
              actions.onPin(idea)
            }}
            className={cn("text-muted-foreground", idea.pinned && "text-brand hover:text-brand")}
          >
            <PinIcon className={cn(idea.pinned && "fill-current")} />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Idea actions"
                disabled={pending}
                onClick={(e) => e.stopPropagation()}
                className="text-muted-foreground"
              >
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44" onClick={(e) => e.stopPropagation()}>
              <DropdownMenuLabel className="text-xs text-muted-foreground">Status</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={idea.status} onValueChange={(v) => actions.onStatus(idea, v as IdeaStatus)}>
                {IDEA_STATUSES.map((s) => (
                  <DropdownMenuRadioItem key={s} value={s}>
                    {STATUS_META[s].label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => actions.onSend(idea)}>
                {idea.reel_id ? <FilmIcon /> : <PenLineIcon />}
                {idea.reel_id ? "Open reel" : "Send to script"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => actions.onPin(idea)}>
                {idea.pinned ? <PinOffIcon /> : <PinIcon />}
                {idea.pinned ? "Unpin" : "Pin"}
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => actions.onDelete(idea)}>
                <Trash2Icon />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {idea.note && (
        <p className={cn("line-clamp-2 text-sm text-muted-foreground", variant === "board" && "line-clamp-3")}>{idea.note}</p>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {variant === "list" && <StatusBadge status={idea.status} />}
        {idea.source === "ai" && (
          <Badge variant="outline" className="gap-1 border-violet-500/30 bg-violet-500/10 font-normal text-violet-700 dark:text-violet-300">
            <SparklesIcon />
            AI
          </Badge>
        )}
        {idea.tags.map((t) => (
          <Badge key={t} variant="secondary" className="font-normal">
            {t}
          </Badge>
        ))}
        <span className="ml-auto pl-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {pending ? "Saving" : timeAgo(idea.created_at)}
        </span>
      </div>
    </div>
  )
}
