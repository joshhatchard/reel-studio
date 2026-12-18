import * as React from "react"
import { SparklesIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"

const COUNTS = [3, 5, 8, 10, 15]

export function GenerateDialog({
  open,
  onOpenChange,
  onGenerate,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Resolves true when ideas were added, so the dialog can close. */
  onGenerate: (prompt: string, count: number) => Promise<boolean>
}) {
  const [prompt, setPrompt] = React.useState("")
  const [count, setCount] = React.useState(8)
  const [busy, setBusy] = React.useState(false)

  async function submit() {
    if (busy) return
    setBusy(true)
    const ok = await onGenerate(prompt.trim(), count)
    setBusy(false)
    if (ok) {
      setPrompt("")
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <SparklesIcon className="size-4 text-brand" />
            Generate ideas
          </DialogTitle>
          <DialogDescription>
            Claude on your Mac writes one-line hooks in your student founder voice and skips ideas you already have.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <Field>
            <FieldLabel htmlFor="gen-prompt">Tell it what kind of ideas (optional)</FieldLabel>
            <Textarea
              id="gen-prompt"
              value={prompt}
              disabled={busy}
              maxLength={1000}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault()
                  void submit()
                }
              }}
              placeholder="group project chaos, startup cringe, investor meetings"
              className="min-h-24"
            />
            <FieldDescription>Leave it empty for a mix.</FieldDescription>
          </Field>
          <Field orientation="horizontal" className="items-center justify-between">
            <FieldLabel htmlFor="gen-count">How many</FieldLabel>
            <Select value={String(count)} onValueChange={(v) => setCount(Number(v))} disabled={busy}>
              <SelectTrigger id="gen-count" className="w-24">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COUNTS.map((c) => (
                  <SelectItem key={c} value={String(c)}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner /> : <SparklesIcon />}
              {busy ? "Generating, up to 2 min" : "Generate"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
