import * as React from "react"
import {
  ArrowDownAZIcon,
  ClockIcon,
  CloudOffIcon,
  FilmIcon,
  LayoutGridIcon,
  ListIcon,
  PlusIcon,
  RotateCwIcon,
  SearchIcon,
  SearchXIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react"
import { Link, useNavigate } from "react-router"

import { isTyping } from "@/components/ideas/meta"
import { PageContainer, PageHeader } from "@/components/page"
import { reelUrl } from "@/components/reels/meta"
import { ReelCard, ReelRow, type ReelActions } from "@/components/reels/reel-card"
import { useReels } from "@/components/reels/use-reels"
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
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Reel } from "@/lib/api"
import { ALL_ITEMS } from "@/lib/nav"

const section = ALL_ITEMS.find((i) => i.url === "/reels")!
const VIEW_KEY = "reel-engine-reels-view"
type View = "grid" | "list"
type Sort = "recent" | "name"

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5"

export function ReelsPage() {
  const { reels, error, load, create, rename, duplicate, remove } = useReels()
  const navigate = useNavigate()
  const [view, setViewState] = React.useState<View>(() => (localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid"))
  const [sort, setSort] = React.useState<Sort>("recent")
  const [search, setSearch] = React.useState("")
  const [creating, setCreating] = React.useState(false)
  const [renaming, setRenaming] = React.useState<Reel | null>(null)
  const [deleting, setDeleting] = React.useState<Reel | null>(null)
  const searchRef = React.useRef<HTMLInputElement>(null)

  const setView = (v: View) => {
    setViewState(v)
    localStorage.setItem(VIEW_KEY, v)
  }

  const newReel = React.useCallback(async () => {
    if (creating) return
    setCreating(true)
    const reel = await create()
    setCreating(false)
    if (reel) navigate(reelUrl(reel))
  }, [create, creating, navigate])

  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return
      if (document.querySelector("[role=dialog], [role=alertdialog], [role=menu]")) return
      if (e.key === "n" || e.key === "N") {
        e.preventDefault()
        void newReel()
      } else if (e.key === "/") {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [newReel])

  const visible = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = (reels ?? []).filter(
      (r) => !q || r.title.toLowerCase().includes(q) || r.first_line.toLowerCase().includes(q) || r.brief.toLowerCase().includes(q)
    )
    return list.sort((a, b) =>
      sort === "name" ? a.title.localeCompare(b.title, undefined, { sensitivity: "base" }) : b.updated_at.localeCompare(a.updated_at)
    )
  }, [reels, search, sort])

  const actions: ReelActions = {
    onOpen: (r) => navigate(reelUrl(r)),
    onRename: (r) => setRenaming(r),
    onDuplicate: (r) => void duplicate(r.id),
    onDelete: (r) => setDeleting(r),
  }

  const count = reels?.length ?? 0

  return (
    <PageContainer className="gap-5 lg:gap-6">
      <PageHeader
        title="Reels"
        description={section.description}
        badge={reels ? `${count} ${count === 1 ? "reel" : "reels"}` : null}
        actions={
          <Button onClick={() => void newReel()} disabled={creating} className="max-sm:flex-1">
            {creating ? <Spinner /> : <PlusIcon />}
            New reel
            <Kbd className="ml-1 hidden bg-primary-foreground/15 text-primary-foreground sm:inline-flex">N</Kbd>
          </Button>
        }
      />

      {error && !reels ? (
        <Empty className="border py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="bg-destructive/10 text-destructive">
              <CloudOffIcon />
            </EmptyMedia>
            <EmptyTitle>Could not load reels</EmptyTitle>
            <EmptyDescription>{error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void load()}>
              <RotateCwIcon />
              Try again
            </Button>
          </EmptyContent>
        </Empty>
      ) : !reels ? (
        <ReelsSkeleton />
      ) : count === 0 ? (
        <FirstRun onNew={() => void newReel()} creating={creating} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <InputGroup className="h-8 w-full sm:w-72">
              <InputGroupAddon>
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                ref={searchRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation()
                    setSearch("")
                    e.currentTarget.blur()
                  }
                }}
                placeholder="Search reels"
                aria-label="Search reels"
              />
              {search && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => setSearch("")}>
                    <XIcon />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
            <div className="flex flex-1 items-center justify-end gap-2">
              <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
                <SelectTrigger size="sm" className="w-36 max-sm:flex-1" aria-label="Sort">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  <SelectItem value="recent">
                    <ClockIcon />
                    Last edited
                  </SelectItem>
                  <SelectItem value="name">
                    <ArrowDownAZIcon />
                    Name
                  </SelectItem>
                </SelectContent>
              </Select>
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={view}
                onValueChange={(v) => v && setView(v as View)}
                aria-label="View"
              >
                <ToggleGroupItem value="grid" aria-label="Grid view" className="h-8 px-2.5">
                  <LayoutGridIcon />
                </ToggleGroupItem>
                <ToggleGroupItem value="list" aria-label="List view" className="h-8 px-2.5">
                  <ListIcon />
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
          </div>

          {visible.length === 0 ? (
            <Empty className="border py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchXIcon />
                </EmptyMedia>
                <EmptyTitle>No reels match "{search.trim()}"</EmptyTitle>
                <EmptyDescription>Search looks at titles, briefs and the first line of each script.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button variant="outline" size="sm" onClick={() => setSearch("")}>
                  Clear search
                </Button>
              </EmptyContent>
            </Empty>
          ) : view === "grid" ? (
            <div className={GRID}>
              {visible.map((r) => (
                <ReelCard key={r.id} reel={r} actions={actions} />
              ))}
            </div>
          ) : (
            <Card className="gap-0 divide-y overflow-hidden py-0">
              {visible.map((r) => (
                <ReelRow key={r.id} reel={r} actions={actions} />
              ))}
            </Card>
          )}
        </>
      )}

      <RenameDialog
        reel={renaming}
        onClose={() => setRenaming(null)}
        onRename={(title) => renaming && void rename(renaming.id, title)}
      />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this reel?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleting?.title}" and every version of its script will be gone for good.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => deleting && void remove(deleting.id)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageContainer>
  )
}

function RenameDialog({ reel, onClose, onRename }: { reel: Reel | null; onClose: () => void; onRename: (t: string) => void }) {
  const [title, setTitle] = React.useState("")
  React.useEffect(() => {
    if (reel) setTitle(reel.title)
  }, [reel])
  const clean = title.trim()
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!clean) return
    if (reel && clean !== reel.title) onRename(clean)
    onClose()
  }
  return (
    <Dialog open={!!reel} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="contents">
          <DialogHeader>
            <DialogTitle>Rename reel</DialogTitle>
            <DialogDescription className="sr-only">Give this reel a new title</DialogDescription>
          </DialogHeader>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
            aria-label="Reel title"
            onFocus={(e) => e.currentTarget.select()}
            autoFocus
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!clean}>
              Rename
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ReelsSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy aria-label="Loading reels">
      <div className="flex items-center gap-2">
        <Skeleton className="h-8 w-full sm:w-72" />
        <Skeleton className="ml-auto hidden h-8 w-36 sm:block" />
        <Skeleton className="hidden h-8 w-[4.5rem] sm:block" />
      </div>
      <div className={GRID}>
        {Array.from({ length: 10 }, (_, i) => (
          <div key={i} className={i >= 6 ? "max-sm:hidden" : undefined}>
            <Skeleton className="aspect-[9/16] w-full rounded-xl rounded-b-none" />
            <div className="flex flex-col gap-2 rounded-b-xl border border-t-0 px-3 py-3">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function FirstRun({ onNew, creating }: { onNew: () => void; creating: boolean }) {
  return (
    <Empty className="border py-14 sm:py-20">
      <div className="mb-2 flex items-end justify-center gap-2" aria-hidden>
        {[0.55, 0.8, 0.55].map((o, i) => (
          <div
            key={i}
            className="aspect-[9/16] rounded-md border bg-gradient-to-b from-muted to-muted/30"
            style={{ width: i === 1 ? 56 : 44, opacity: o }}
          >
            {i === 1 && (
              <div className="flex h-full items-center justify-center text-brand">
                <FilmIcon className="size-5" />
              </div>
            )}
          </div>
        ))}
      </div>
      <EmptyHeader className="max-w-md">
        <EmptyTitle className="text-base">No reels yet</EmptyTitle>
        <EmptyDescription>
          Every reel is a file here. Start an empty one and write the script yourself, or send an idea from Ideas and
          the script gets written for you.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center gap-2">
        <Button onClick={onNew} disabled={creating}>
          {creating ? <Spinner /> : <PlusIcon />}
          New reel
        </Button>
        <Button variant="outline" asChild>
          <Link to="/ideas">
            <SparklesIcon />
            Pick an idea
          </Link>
        </Button>
      </EmptyContent>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        Press <Kbd>N</Kbd> to start a new reel
      </p>
    </Empty>
  )
}
