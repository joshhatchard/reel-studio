import { KanbanIcon, ListIcon, SearchIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { IDEA_STATUSES, type IdeaStatus } from "@/lib/api"
import { cn } from "@/lib/utils"

import { STATUS_META } from "./meta"

export type StatusFilter = "all" | IdeaStatus
export type SortMode = "newest" | "pinned"
export type ViewMode = "list" | "board"

export type Filters = {
  status: StatusFilter
  tags: string[]
  search: string
  sort: SortMode
}

export function IdeasToolbar({
  filters,
  setFilters,
  counts,
  allTags,
  view,
  setView,
  showStatusTabs,
  showViewToggle,
  searchRef,
}: {
  filters: Filters
  setFilters: (f: Filters) => void
  counts: Record<StatusFilter, number>
  allTags: string[]
  view: ViewMode
  setView: (v: ViewMode) => void
  showStatusTabs: boolean
  showViewToggle: boolean
  searchRef: React.RefObject<HTMLInputElement | null>
}) {
  const set = (patch: Partial<Filters>) => setFilters({ ...filters, ...patch })
  const filtered = filters.tags.length > 0 || filters.search !== "" || filters.status !== "all"

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {showStatusTabs && (
          <div className="-mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 sm:mx-0 sm:w-auto sm:px-0 [&::-webkit-scrollbar]:hidden">
            <Tabs value={filters.status} onValueChange={(v) => set({ status: v as StatusFilter })}>
              <TabsList>
                {(["all", ...IDEA_STATUSES] as StatusFilter[]).map((s) => (
                  <TabsTrigger key={s} value={s} className="px-2.5">
                    {s === "all" ? "All" : STATUS_META[s].label}
                    <span className="text-xs text-muted-foreground tabular-nums">{counts[s]}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        )}

        <InputGroup className="w-auto min-w-0 flex-1 sm:ml-auto sm:w-64 sm:flex-none">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            ref={searchRef}
            value={filters.search}
            onChange={(e) => set({ search: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                if (filters.search) set({ search: "" })
                else e.currentTarget.blur()
              }
            }}
            placeholder="Search ideas"
            aria-label="Search ideas"
          />
          <InputGroupAddon align="inline-end">
            {filters.search ? (
              <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => set({ search: "" })}>
                <XIcon />
              </InputGroupButton>
            ) : (
              <Kbd className="max-sm:hidden">/</Kbd>
            )}
          </InputGroupAddon>
        </InputGroup>

        <div className="flex items-center gap-2">
          <Select value={filters.sort} onValueChange={(v) => set({ sort: v as SortMode })}>
            <SelectTrigger className="w-32 sm:w-36" aria-label="Sort">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="pinned">Pinned first</SelectItem>
              <SelectItem value="newest">Newest</SelectItem>
            </SelectContent>
          </Select>
          {showViewToggle && (
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={view}
              onValueChange={(v) => v && setView(v as ViewMode)}
              aria-label="View"
            >
              <ToggleGroupItem value="list" aria-label="List view" className="h-8 gap-1.5 px-2.5">
                <ListIcon />
                List
              </ToggleGroupItem>
              <ToggleGroupItem value="board" aria-label="Board view" className="h-8 gap-1.5 px-2.5">
                <KanbanIcon />
                Board
              </ToggleGroupItem>
            </ToggleGroup>
          )}
        </div>
      </div>

      {allTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by tag">
          <span className="mr-1 text-xs text-muted-foreground">Tags</span>
          {allTags.map((t) => {
            const on = filters.tags.includes(t)
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => set({ tags: on ? filters.tags.filter((x) => x !== t) : [...filters.tags, t] })}
                className={cn(
                  "h-6 rounded-full border px-2.5 text-xs transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  on
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                )}
              >
                {t}
              </button>
            )
          })}
          {filtered && (
            <Button
              variant="ghost"
              size="xs"
              className="text-muted-foreground"
              onClick={() => setFilters({ ...filters, status: "all", tags: [], search: "" })}
            >
              Clear filters
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
