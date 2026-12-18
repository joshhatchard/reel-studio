import * as React from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { IDEA_STATUSES, type Idea, type IdeaStatus } from "@/lib/api"
import { cn } from "@/lib/utils"

import { IdeaCard, type CardActions } from "./idea-card"
import { STATUS_META } from "./meta"

export function IdeaList({ ideas, actions }: { ideas: Idea[]; actions: CardActions }) {
  return (
    <div className="flex flex-col gap-2" data-testid="idea-list">
      {ideas.map((idea) => (
        <IdeaCard key={idea.id} idea={idea} actions={actions} />
      ))}
    </div>
  )
}

/** Four status columns. Cards move between columns with native HTML5 drag and drop. */
export function IdeaBoard({ ideas, actions }: { ideas: Idea[]; actions: CardActions }) {
  const [dragId, setDragId] = React.useState<number | null>(null)
  const [over, setOver] = React.useState<IdeaStatus | null>(null)

  function drop(status: IdeaStatus, e: React.DragEvent) {
    e.preventDefault()
    const id = Number(e.dataTransfer.getData("text/x-idea-id") || dragId)
    const idea = ideas.find((i) => i.id === id)
    if (idea && idea.status !== status) actions.onStatus(idea, status)
    setDragId(null)
    setOver(null)
  }

  return (
    <div className="grid grid-cols-4 items-start gap-3" data-testid="idea-board">
      {IDEA_STATUSES.map((status) => {
        const col = ideas.filter((i) => i.status === status)
        const m = STATUS_META[status]
        return (
          <section
            key={status}
            aria-label={`${m.label} column`}
            data-testid={`column-${status}`}
            onDragOver={(e) => {
              if (dragId === null) return
              e.preventDefault()
              e.dataTransfer.dropEffect = "move"
              if (over !== status) setOver(status)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === status ? null : o))
            }}
            onDrop={(e) => drop(status, e)}
            className={cn(
              "flex min-h-64 flex-col gap-2 rounded-2xl border border-transparent bg-muted/40 p-2 transition-colors dark:bg-muted/25",
              over === status && "border-dashed border-brand/50 bg-brand/5 dark:bg-brand/10"
            )}
          >
            <header className="flex items-center gap-2 px-1.5 pt-1 pb-0.5">
              <span className={cn("size-2 rounded-full", m.dot)} />
              <h2 className="text-sm font-medium">{m.label}</h2>
              <span className="text-sm text-muted-foreground tabular-nums">{col.length}</span>
            </header>
            {col.map((idea) => (
              <IdeaCard
                key={idea.id}
                idea={idea}
                actions={actions}
                variant="board"
                draggable
                dragging={dragId === idea.id}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/x-idea-id", String(idea.id))
                  e.dataTransfer.effectAllowed = "move"
                  setDragId(idea.id)
                }}
                onDragEnd={() => {
                  setDragId(null)
                  setOver(null)
                }}
              />
            ))}
            {col.length === 0 && (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed px-3 py-8 text-center text-xs text-muted-foreground">
                {dragId !== null ? `Drop to move to ${m.label}` : "Nothing here yet"}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

export function IdeasSkeleton({ board }: { board: boolean }) {
  const card = (i: number) => (
    <div key={i} className="flex flex-col gap-2.5 rounded-xl border bg-card p-3.5">
      <Skeleton className="h-4" style={{ width: `${60 + ((i * 17) % 35)}%` }} />
      <Skeleton className="h-3 w-4/5" />
      <div className="flex gap-1.5">
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-5 w-12 rounded-full" />
      </div>
    </div>
  )
  if (board) {
    return (
      <div className="grid grid-cols-4 gap-3" aria-busy="true" aria-label="Loading ideas">
        {[0, 1, 2, 3].map((c) => (
          <div key={c} className="flex flex-col gap-2 rounded-2xl bg-muted/40 p-2 dark:bg-muted/25">
            <Skeleton className="m-1.5 h-4 w-24" />
            {Array.from({ length: 3 - (c % 2) }).map((_, i) => card(c * 3 + i))}
          </div>
        ))}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading ideas">
      {Array.from({ length: 5 }).map((_, i) => card(i))}
    </div>
  )
}
