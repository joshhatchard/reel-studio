import * as React from "react"
import { ArrowRightIcon, CheckIcon, CircleAlertIcon, PinIcon, SparklesIcon, Trash2Icon } from "lucide-react"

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
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useIsMobile } from "@/hooks/use-mobile"
import { IDEA_STATUSES, type Idea, type IdeaInput, type IdeaStatus } from "@/lib/api"
import { cn } from "@/lib/utils"

import { STATUS_META, timeAgo } from "./meta"
import { TagInput } from "./tag-input"

type SaveState = "idle" | "saving" | "saved" | "error"

export function IdeaEditor({
  idea,
  allTags,
  onClose,
  onSave,
  onDelete,
}: {
  idea: Idea | null
  allTags: string[]
  onClose: () => void
  onSave: (id: number, patch: IdeaInput) => Promise<Idea | null>
  onDelete: (idea: Idea) => Promise<boolean>
}) {
  const isMobile = useIsMobile()
  return (
    <Sheet open={!!idea} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        className={cn(
          "gap-0 p-0",
          isMobile ? "max-h-[92svh] rounded-t-2xl" : "w-full sm:max-w-lg"
        )}
        onOpenAutoFocus={(e) => {
          // On phones, opening the keyboard immediately hides half the sheet.
          if (isMobile) e.preventDefault()
        }}
      >
        {idea && <EditorBody key={idea.id} idea={idea} allTags={allTags} onSave={onSave} onDelete={onDelete} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  )
}

function EditorBody({
  idea,
  allTags,
  onSave,
  onDelete,
  onClose,
}: {
  idea: Idea
  allTags: string[]
  onSave: (id: number, patch: IdeaInput) => Promise<Idea | null>
  onDelete: (idea: Idea) => Promise<boolean>
  onClose: () => void
}) {
  const [title, setTitle] = React.useState(idea.title)
  const [note, setNote] = React.useState(idea.note)
  const [tags, setTags] = React.useState(idea.tags)
  const [status, setStatus] = React.useState(idea.status)
  const [pinned, setPinned] = React.useState(idea.pinned)
  const [saveState, setSaveState] = React.useState<SaveState>("idle")
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  // Controlled so it closes on pointer leave; inside the modal sheet Radix can miss that and the open
  // tooltip would then swallow the first Esc meant for the sheet.
  const [tipOpen, setTipOpen] = React.useState(false)
  const pending = React.useRef<IdeaInput>({})
  const timer = React.useRef<number | undefined>(undefined)
  const inflight = React.useRef(0)

  const flush = React.useCallback(async () => {
    window.clearTimeout(timer.current)
    const patch = pending.current
    pending.current = {}
    if (patch.title !== undefined && !patch.title.trim()) delete patch.title
    if (!Object.keys(patch).length) return
    const n = ++inflight.current
    setSaveState("saving")
    const ok = await onSave(idea.id, patch)
    if (n === inflight.current) setSaveState(ok ? "saved" : "error")
  }, [idea.id, onSave])

  const queue = React.useCallback(
    (patch: IdeaInput, delay: number) => {
      pending.current = { ...pending.current, ...patch }
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void flush(), delay)
    },
    [flush]
  )

  // Save anything still waiting when the editor closes.
  const flushRef = React.useRef(flush)
  React.useEffect(() => {
    flushRef.current = flush
  }, [flush])
  React.useEffect(() => () => void flushRef.current(), [])

  const titleEmpty = !title.trim()

  return (
    <>
      <SheetHeader className="gap-1 border-b px-5 pt-5 pb-3.5 pr-12">
        <SheetTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          Edit idea
          <SaveIndicator state={saveState} />
        </SheetTitle>
        <SheetDescription className="flex items-center gap-1.5 text-xs">
          {idea.source === "ai" && <SparklesIcon className="size-3" />}
          {`${idea.source === "ai" ? "Generated" : "Added"} ${timeAgo(idea.created_at)}`}
          {idea.updated_at !== idea.created_at && `, edited ${timeAgo(idea.updated_at)}`}
        </SheetDescription>
      </SheetHeader>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
        <Field data-invalid={titleEmpty || undefined}>
          <FieldLabel htmlFor="idea-title">Title</FieldLabel>
          <Input
            id="idea-title"
            value={title}
            maxLength={200}
            aria-invalid={titleEmpty || undefined}
            onChange={(e) => {
              setTitle(e.target.value)
              queue({ title: e.target.value }, 600)
            }}
            onBlur={() => void flush()}
            onKeyDown={(e) => e.key === "Enter" && void flush()}
            className="h-10 text-base font-medium"
          />
          {titleEmpty && <FieldError>A title is required. The last saved title is kept.</FieldError>}
        </Field>

        <Field>
          <FieldLabel htmlFor="idea-note">Note</FieldLabel>
          <Textarea
            id="idea-note"
            value={note}
            maxLength={5000}
            placeholder="The angle, the beat that lands, who is in it"
            onChange={(e) => {
              setNote(e.target.value)
              queue({ note: e.target.value }, 800)
            }}
            onBlur={() => void flush()}
            className="min-h-32 resize-y"
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="idea-tags">Tags</FieldLabel>
          <TagInput
            id="idea-tags"
            value={tags}
            suggestions={allTags}
            onChange={(next) => {
              setTags(next)
              queue({ tags: next }, 0)
            }}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field>
            <FieldLabel htmlFor="idea-status">Status</FieldLabel>
            <Select
              value={status}
              onValueChange={(v) => {
                setStatus(v as IdeaStatus)
                queue({ status: v as IdeaStatus }, 0)
              }}
            >
              <SelectTrigger id="idea-status" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {IDEA_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    <span className={cn("size-2 rounded-full", STATUS_META[s].dot)} />
                    {STATUS_META[s].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="idea-pinned">Pinned</FieldLabel>
            <label className="flex h-9 cursor-pointer items-center gap-2.5 rounded-lg border border-input px-3 text-sm dark:bg-input/30">
              <PinIcon className={cn("size-4 text-muted-foreground", pinned && "fill-current text-brand")} />
              <span className="flex-1">{pinned ? "Pinned" : "Not pinned"}</span>
              <Switch
                id="idea-pinned"
                checked={pinned}
                onCheckedChange={(v) => {
                  setPinned(v)
                  queue({ pinned: v }, 0)
                }}
              />
            </label>
          </Field>
        </div>
      </div>

      <SheetFooter className="flex-row items-center gap-2 border-t px-5 py-3.5">
        <Button variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setConfirmDelete(true)}>
          <Trash2Icon />
          Delete
        </Button>
        <Tooltip open={tipOpen} onOpenChange={setTipOpen}>
          <TooltipTrigger asChild>
            <span tabIndex={0} onPointerLeave={() => setTipOpen(false)} className="ml-auto rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              <Button disabled className="pointer-events-none">
                Send to script
                <ArrowRightIcon />
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>Script is not built yet</TooltipContent>
        </Tooltip>
      </SheetFooter>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this idea?</AlertDialogTitle>
            <AlertDialogDescription>"{idea.title}" will be gone for good.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                pending.current = {}
                window.clearTimeout(timer.current)
                onClose()
                await onDelete(idea)
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "idle") return null
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-1 text-xs font-normal",
        state === "error" ? "text-destructive" : "text-muted-foreground"
      )}
    >
      {state === "saving" && <Spinner className="size-3" />}
      {state === "saved" && <CheckIcon className="size-3 text-brand" />}
      {state === "error" && <CircleAlertIcon className="size-3" />}
      {state === "saving" ? "Saving" : state === "saved" ? "Saved" : "Not saved"}
    </span>
  )
}
