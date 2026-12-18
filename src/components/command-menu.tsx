import { MonitorIcon, MoonIcon, PanelLeftIcon, SunIcon } from "lucide-react"
import * as React from "react"
import { useNavigate } from "react-router"

import { useTheme } from "@/components/theme-provider"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command"
import { useSidebar } from "@/components/ui/sidebar"
import { MOD_KEY, NAV_GROUPS, REEL_STAGES } from "@/lib/nav"

type CommandMenuContextValue = { open: boolean; setOpen: React.Dispatch<React.SetStateAction<boolean>> }

const CommandMenuContext = React.createContext<CommandMenuContextValue | null>(null)

// eslint-disable-next-line react-refresh/only-export-components
export function useCommandMenu() {
  const ctx = React.useContext(CommandMenuContext)
  if (!ctx) throw new Error("useCommandMenu must be used inside CommandMenuProvider")
  return ctx
}

export function CommandMenuProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false)

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <CommandMenuContext.Provider value={{ open, setOpen }}>
      {children}
      <CommandMenu open={open} setOpen={setOpen} />
    </CommandMenuContext.Provider>
  )
}

function CommandMenu({ open, setOpen }: CommandMenuContextValue) {
  const navigate = useNavigate()
  const { setTheme } = useTheme()
  const { toggleSidebar, isMobile } = useSidebar()

  const run = (fn: () => void) => {
    setOpen(false)
    fn()
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Command palette"
      description="Jump to a section or run an action"
      className="sm:max-w-xl"
    >
      <Command>
      <CommandInput placeholder="Jump to a section..." />
      <CommandList>
        <CommandEmpty>No matching section.</CommandEmpty>
        {NAV_GROUPS.map((group) => (
          <CommandGroup key={group.label} heading={group.label}>
            {group.items.map((item) => (
              <CommandItem
                key={item.url}
                value={`${item.title} ${item.description}`}
                onSelect={() => run(() => navigate(item.url === "/reels" ? "/reels/script" : item.url))}
              >
                <item.icon />
                <span>{item.title}</span>
                <span className="ml-2 hidden truncate text-xs text-muted-foreground sm:inline">
                  {item.description}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        <CommandSeparator />
        <CommandGroup heading="Reel stages">
          {REEL_STAGES.map((stage, i) => (
            <CommandItem
              key={stage.slug}
              value={`Reel stage ${stage.title}`}
              onSelect={() => run(() => navigate(`/reels/${stage.slug}`))}
            >
              <stage.icon />
              <span>{stage.title}</span>
              <CommandShortcut>Stage {i + 1}</CommandShortcut>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Preferences">
          <CommandItem value="Theme light" onSelect={() => run(() => setTheme("light"))}>
            <SunIcon />
            <span>Light theme</span>
          </CommandItem>
          <CommandItem value="Theme dark" onSelect={() => run(() => setTheme("dark"))}>
            <MoonIcon />
            <span>Dark theme</span>
          </CommandItem>
          <CommandItem value="Theme system" onSelect={() => run(() => setTheme("system"))}>
            <MonitorIcon />
            <span>System theme</span>
          </CommandItem>
          {!isMobile && (
            <CommandItem value="Toggle sidebar" onSelect={() => run(toggleSidebar)}>
              <PanelLeftIcon />
              <span>Toggle sidebar</span>
              <CommandShortcut>{MOD_KEY}B</CommandShortcut>
            </CommandItem>
          )}
        </CommandGroup>
      </CommandList>
      </Command>
    </CommandDialog>
  )
}
