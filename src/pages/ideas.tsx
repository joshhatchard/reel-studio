import * as React from "react"
import { CloudOffIcon, LightbulbIcon, PlusIcon, RotateCwIcon, SearchXIcon, SparklesIcon } from "lucide-react"
import { useNavigate } from "react-router"
import { toast } from "sonner"

import { GenerateDialog } from "@/components/ideas/generate-dialog"
import type { CardActions } from "@/components/ideas/idea-card"
import { IdeaEditor } from "@/components/ideas/idea-editor"
import { IdeaBoard, IdeaList, IdeasSkeleton } from "@/components/ideas/idea-views"
import { IdeasToolbar, type Filters, type StatusFilter, type ViewMode } from "@/components/ideas/ideas-toolbar"
import { isTyping } from "@/components/ideas/meta"
import { QuickCapture } from "@/components/ideas/quick-capture"
import { useIdeas } from "@/components/ideas/use-ideas"
import { PageContainer, PageHeader } from "@/components/page"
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
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Kbd } from "@/components/ui/kbd"
import { useIsMobile } from "@/hooks/use-mobile"
import { ApiError, api, IDEA_STATUSES, type Idea } from "@/lib/api"
import { ALL_ITEMS } from "@/lib/nav"

const section = ALL_ITEMS.find((i) => i.url === "/ideas")!
const VIEW_KEY = "reel-engine-ideas-view"

export function IdeasPage() {
  const store = useIdeas()
  const { ideas, error, load, create, update, remove, prepend, replace } = store
  const navigate = useNavigate()
  const isMobile = useIsMobile()
  const [view, setViewState] = React.useState<ViewMode>(() =>
    localStorage.getItem(VIEW_KEY) === "board" ? "board" : "list"
  )
  const [filters, setFilters] = React.useState<Filters>({ status: "all", tags: [], search: "", sort: "pinned" })
  const [openId, setOpenId] = React.useState<number | null>(null)
  const [genOpen, setGenOpen] = React.useState(false)
  const [toDelete, setToDelete] = React.useState<Idea | null>(null)
  const captureRef = React.useRef<HTMLInputElement>(null)
  const searchRef = React.useRef<HTMLInputElement>(null)

  const board = view === "board" && !isMobile
  const setView = (v: ViewMode) => {
    setViewState(v)
    localStorage.setItem(VIEW_KEY, v)
  }

  const all = React.useMemo(() => ideas ?? [], [ideas])
  const allTags = React.useMemo(() => {
    const freq = new Map<string, number>()
    for (const i of all) for (const t of i.tags) freq.set(t, (freq.get(t) ?? 0) + 1)
    return [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
  }, [all])

  // Tag and search filters apply to both views; the status tab only to the list (the board has columns).
  const matching = React.useMemo(() => {
    const q = filters.search.trim().toLowerCase()
    const out = all.filter(
      (i) =>
        filters.tags.every((t) => i.tags.includes(t)) &&
        (!q || i.title.toLowerCase().includes(q) || i.note.toLowerCase().includes(q) || i.tags.some((t) => t.includes(q)))
    )
    return out.sort(
      (a, b) =>
        (filters.sort === "pinned" ? Number(b.pinned) - Number(a.pinned) : 0) ||
        b.created_at.localeCompare(a.created_at) ||
        b.id - a.id
    )
  }, [all, filters.search, filters.tags, filters.sort])

  const counts = React.useMemo(() => {
    const c = { all: matching.length } as Record<StatusFilter, number>
    for (const s of IDEA_STATUSES) c[s] = matching.filter((i) => i.status === s).length
    return c
  }, [matching])

  const visible = board || filters.status === "all" ? matching : matching.filter((i) => i.status === filters.status)
  const openIdea = openId === null ? null : (all.find((i) => i.id === openId) ?? null)
  const newCount = all.filter((i) => i.status === "new").length

  // Shortcuts: "/" search, "n" quick capture. Skipped while typing or when a dialog is open.
  React.useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return
      if (document.querySelector("[role=dialog], [role=alertdialog], [role=menu]")) return
      if (e.key === "/") {
        e.preventDefault()
        searchRef.current?.focus()
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault()
        captureRef.current?.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const actions: CardActions = {
    onOpen: (i) => setOpenId(i.id),
    onPin: (i) => void update(i.id, { pinned: !i.pinned }),
    onStatus: (i, status) => void update(i.id, { status }),
    onDelete: (i) => setToDelete(i),
    onSend: (i) => void sendToScript(i),
  }

  async function sendToScript(idea: Idea) {
    if (idea.reel_id) {
      navigate(`/reels/${idea.reel_id}/script`)
      return
    }
    try {
      const res = await api.sendToScript(idea.id)
      replace(res.idea)
      const url = `/reels/${res.reel.id}/script`
      setOpenId(null)
      if (!res.existing) {
        toast.success("Sent to Reels", {
          description: "The script is being written.",
          action: { label: "Open reel", onClick: () => navigate(url) },
        })
      }
      navigate(url)
    } catch (e) {
      toast.error("Could not send to script", { description: (e as Error).message })
    }
  }

  async function addQuick(title: string, openDetails: boolean) {
    const status = !board && filters.status !== "all" ? filters.status : undefined
    const tags = filters.tags.length ? filters.tags : undefined
    const saved = await create({ title, status, tags })
    if (saved && openDetails) setOpenId(saved.id)
  }

  async function deleteIdea(idea: Idea) {
    const ok = await remove([idea.id])
    if (ok) toast.success("Idea deleted")
    return ok
  }

  async function generate(prompt: string, count: number) {
    try {
      const res = await api.generateIdeas({ prompt: prompt || undefined, count })
      prepend(res.ideas)
      const ids = res.ideas.map((i) => i.id)
      toast.success(`Added ${ids.length} AI ${ids.length === 1 ? "idea" : "ideas"}`, {
        description: prompt ? `From "${prompt.length > 48 ? prompt.slice(0, 48) + "..." : prompt}"` : undefined,
        duration: 10000,
        action: {
          label: "Undo",
          onClick: async () => {
            if (await remove(ids)) toast("Removed that batch")
          },
        },
      })
      return true
    } catch (e) {
      const err = e as ApiError
      if (err.status === 503) {
        toast.error("Mac is offline", { description: "Wake the Mac or check `ssh mac`, then try again." })
      } else {
        toast.error("Generate failed", { description: err.message })
      }
      return false
    }
  }

  return (
    <PageContainer className="gap-5 lg:gap-6">
      <PageHeader
        title="Ideas"
        description={section.description}
        badge={ideas ? `${all.length} ${all.length === 1 ? "idea" : "ideas"}${newCount ? `, ${newCount} new` : ""}` : null}
        actions={
          <>
            <Button variant="outline" onClick={() => setGenOpen(true)} className="max-sm:flex-1">
              <SparklesIcon />
              Generate with AI
            </Button>
            <Button onClick={() => captureRef.current?.focus()} className="max-sm:flex-1">
              <PlusIcon />
              New idea
            </Button>
          </>
        }
      />

      <QuickCapture inputRef={captureRef} onAdd={addQuick} />

      {error && !ideas ? (
        <Empty className="border py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon" className="bg-destructive/10 text-destructive">
              <CloudOffIcon />
            </EmptyMedia>
            <EmptyTitle>Could not load ideas</EmptyTitle>
            <EmptyDescription>{error}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={() => void load()}>
              <RotateCwIcon />
              Try again
            </Button>
          </EmptyContent>
        </Empty>
      ) : !ideas ? (
        <IdeasSkeleton board={board} />
      ) : all.length === 0 ? (
        <FirstRun onGenerate={() => setGenOpen(true)} onCapture={() => captureRef.current?.focus()} />
      ) : (
        <>
          <IdeasToolbar
            filters={filters}
            setFilters={setFilters}
            counts={counts}
            allTags={allTags}
            view={view}
            setView={setView}
            showStatusTabs={!board}
            showViewToggle={!isMobile}
            searchRef={searchRef}
          />
          {visible.length === 0 && !board ? (
            <Empty className="border py-12">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchXIcon />
                </EmptyMedia>
                <EmptyTitle>No ideas match</EmptyTitle>
                <EmptyDescription>Try another status, tag or search.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button variant="outline" size="sm" onClick={() => setFilters({ ...filters, status: "all", tags: [], search: "" })}>
                  Clear filters
                </Button>
              </EmptyContent>
            </Empty>
          ) : board ? (
            <IdeaBoard ideas={visible} actions={actions} />
          ) : (
            <IdeaList ideas={visible} actions={actions} />
          )}
        </>
      )}

      <IdeaEditor idea={openIdea} allTags={allTags} onClose={() => setOpenId(null)} onSave={update} onDelete={deleteIdea} onSend={sendToScript} />
      <GenerateDialog open={genOpen} onOpenChange={setGenOpen} onGenerate={generate} />

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this idea?</AlertDialogTitle>
            <AlertDialogDescription>"{toDelete?.title}" will be gone for good.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => toDelete && void deleteIdea(toDelete)}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageContainer>
  )
}

function FirstRun({ onGenerate, onCapture }: { onGenerate: () => void; onCapture: () => void }) {
  return (
    <Empty className="border py-14 sm:py-20">
      <EmptyHeader className="max-w-md">
        <EmptyMedia variant="icon" className="size-11 rounded-xl bg-primary/10 text-brand [&_svg:not([class*='size-'])]:size-5">
          <LightbulbIcon />
        </EmptyMedia>
        <EmptyTitle className="text-base">No ideas yet</EmptyTitle>
        <EmptyDescription>
          Type a one-line hook in the box above and press Enter. Keep going, the box stays focused so you can dump ten in
          a row. Shortlist the good ones later.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center gap-2">
        <Button onClick={onCapture}>
          <PlusIcon />
          Write the first one
        </Button>
        <Button variant="outline" onClick={onGenerate}>
          <SparklesIcon />
          Generate with AI
        </Button>
      </EmptyContent>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        Press <Kbd>N</Kbd> anywhere on this page to jump to the box
      </p>
    </Empty>
  )
}
