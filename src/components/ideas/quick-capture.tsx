import * as React from "react"
import { CornerDownLeftIcon, PlusIcon } from "lucide-react"

import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Kbd, KbdGroup } from "@/components/ui/kbd"

/**
 * One input that adds an idea on Enter and keeps focus, so ideas can be typed in a row.
 * Cmd/Ctrl+Enter adds it and opens the editor for details.
 */
export function QuickCapture({
  inputRef,
  onAdd,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>
  onAdd: (title: string, openDetails: boolean) => void
}) {
  const [value, setValue] = React.useState("")

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setValue("")
      e.currentTarget.blur()
      return
    }
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return
    e.preventDefault()
    const title = value.trim()
    if (!title) return
    onAdd(title, e.metaKey || e.ctrlKey)
    setValue("")
  }

  return (
    <InputGroup className="h-11 bg-card shadow-xs dark:bg-card">
      <InputGroupAddon>
        <PlusIcon className="text-muted-foreground" />
      </InputGroupAddon>
      <InputGroupInput
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        maxLength={200}
        placeholder="Capture an idea and press Enter"
        aria-label="Quick capture. Enter adds the idea, Command Enter adds it and opens details."
        className="text-[0.95rem]"
      />
      <InputGroupAddon align="inline-end" className="hidden gap-2 pr-4 text-xs text-muted-foreground sm:flex">
        {value.trim() ? (
          <>
            <KbdGroup className="font-sans">
              <Kbd>
                <CornerDownLeftIcon />
              </Kbd>
              <span>add</span>
            </KbdGroup>
            <KbdGroup className="font-sans">
              <Kbd>⌘</Kbd>
              <Kbd>
                <CornerDownLeftIcon />
              </Kbd>
              <span>add and open</span>
            </KbdGroup>
          </>
        ) : (
          <KbdGroup className="font-sans">
            <span>Press</span>
            <Kbd>N</Kbd>
            <span>to focus</span>
          </KbdGroup>
        )}
      </InputGroupAddon>
    </InputGroup>
  )
}
