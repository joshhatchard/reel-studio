import * as React from "react"
import { XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

function normalizeTag(t: string) {
  return t.trim().toLowerCase().replace(/^#+/, "").replace(/\s+/g, " ").slice(0, 32)
}

/** Tags as removable badges plus an input. Enter or comma adds, Backspace on empty removes the last. */
export function TagInput({
  id,
  value,
  onChange,
  suggestions = [],
}: {
  id?: string
  value: string[]
  onChange: (tags: string[]) => void
  suggestions?: string[]
}) {
  const [text, setText] = React.useState("")

  function add(raw: string) {
    const t = normalizeTag(raw)
    if (t && !value.includes(t) && value.length < 12) onChange([...value, t])
    setText("")
  }

  const unused = suggestions.filter((s) => !value.includes(s)).slice(0, 8)

  return (
    <div className="flex flex-col gap-2">
    <div
      className={cn(
        "flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-input px-2 py-1.5 transition-colors dark:bg-input/30",
        "focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50"
      )}
    >
      {value.map((t) => (
        <Badge key={t} variant="secondary" className="gap-1 pr-1 font-normal">
          {t}
          <button
            type="button"
            aria-label={`Remove tag ${t}`}
            onClick={() => onChange(value.filter((x) => x !== t))}
            className="rounded-full p-0.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground"
          >
            <XIcon className="size-3" />
          </button>
        </Badge>
      ))}
      <input
        id={id}
        value={text}
        onChange={(e) => {
          const v = e.target.value
          if (v.endsWith(",")) add(v.slice(0, -1))
          else setText(v)
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault()
            if (text.trim()) add(text)
          } else if (e.key === "Backspace" && !text && value.length) {
            onChange(value.slice(0, -1))
          }
        }}
        onBlur={() => text.trim() && add(text)}
        placeholder={value.length ? "Add tag" : "Type a tag and press Enter"}
        className="min-w-24 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
    </div>
    {unused.length > 0 && (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-muted-foreground">Add</span>
        {unused.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => add(t)}
            className="h-6 rounded-full border border-dashed px-2 text-xs text-muted-foreground transition-colors outline-none hover:border-foreground/30 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {t}
          </button>
        ))}
      </div>
    )}
    </div>
  )
}
