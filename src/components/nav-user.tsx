import { ChevronsUpDownIcon, CogIcon, MoonIcon, PanelLeftIcon, SunIcon } from "lucide-react"
import { useNavigate } from "react-router"

import { useTheme } from "@/components/theme-provider"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar"
import { MOD_KEY } from "@/lib/nav"

export function NavUser() {
  const { isMobile, toggleSidebar, setOpenMobile } = useSidebar()
  const { theme, setTheme } = useTheme()
  const navigate = useNavigate()
  const isDark =
    theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              tooltip="Josh"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="size-8 rounded-lg">
                <AvatarFallback className="rounded-lg bg-primary/15 font-medium text-brand">J</AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">Josh</span>
                <span className="truncate text-xs text-muted-foreground">Owner</span>
              </div>
              <ChevronsUpDownIcon className="ml-auto size-4 text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-56"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Avatar className="size-8 rounded-lg">
                  <AvatarFallback className="rounded-lg bg-primary/15 font-medium text-brand">J</AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">Josh</span>
                  <span className="truncate text-xs text-muted-foreground">Owner</span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem
                onSelect={() => {
                  navigate("/settings")
                  if (isMobile) setOpenMobile(false)
                }}
              >
                <CogIcon />
                Settings
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setTheme(isDark ? "light" : "dark")}>
                {isDark ? <SunIcon /> : <MoonIcon />}
                {isDark ? "Light theme" : "Dark theme"}
              </DropdownMenuItem>
              {!isMobile && (
                <DropdownMenuItem onSelect={toggleSidebar}>
                  <PanelLeftIcon />
                  Toggle sidebar
                  <DropdownMenuShortcut>{MOD_KEY}B</DropdownMenuShortcut>
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

export function CollapseButton() {
  const { toggleSidebar, isMobile, state } = useSidebar()
  const label = isMobile ? "Close menu" : state === "collapsed" ? "Expand sidebar" : "Collapse sidebar"
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton onClick={toggleSidebar} tooltip={`${label} (${MOD_KEY}B)`} className="text-muted-foreground">
          <PanelLeftIcon />
          <span>{label}</span>
          {!isMobile && (
            <KbdGroup className="ml-auto group-data-[collapsible=icon]:hidden">
              <Kbd>{MOD_KEY}</Kbd>
              <Kbd>B</Kbd>
            </KbdGroup>
          )}
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
