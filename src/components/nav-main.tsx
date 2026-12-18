import { ChevronRightIcon } from "lucide-react"
import { Link, useLocation } from "react-router"

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { NAV_GROUPS, REEL_STAGES, findSection, type NavItem } from "@/lib/nav"

const ACTIVE = "data-[active=true]:[&>svg]:text-brand"

export function NavMain() {
  const { pathname } = useLocation()
  const active = findSection(pathname)

  return (
    <>
      {NAV_GROUPS.map((group) => (
        <SidebarGroup key={group.label}>
          <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
          <SidebarMenu>
            {group.items.map((item) =>
              item.url === "/reels" ? (
                <ReelsItem key={item.url} item={item} pathname={pathname} isActive={active?.url === item.url} />
              ) : (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild tooltip={item.title} isActive={active?.url === item.url} className={ACTIVE}>
                    <NavAnchor to={item.url}>
                      <item.icon />
                      <span>{item.title}</span>
                    </NavAnchor>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            )}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </>
  )
}

/** Reels: the row links to the first stage, the chevron opens the stage list (sidebar-07 collapsible pattern). */
function ReelsItem({ item, pathname, isActive }: { item: NavItem; pathname: string; isActive: boolean }) {
  return (
    <Collapsible asChild defaultOpen className="group/collapsible">
      <SidebarMenuItem>
        <SidebarMenuButton asChild tooltip={item.title} isActive={isActive} className={ACTIVE}>
          <NavAnchor to="/reels/script">
            <item.icon />
            <span>{item.title}</span>
          </NavAnchor>
        </SidebarMenuButton>
        <CollapsibleTrigger asChild>
          <SidebarMenuAction aria-label="Toggle reel stages" className="data-[state=open]:rotate-90">
            <ChevronRightIcon />
          </SidebarMenuAction>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <SidebarMenuSub>
            {REEL_STAGES.map((stage) => {
              const url = `/reels/${stage.slug}`
              return (
                <SidebarMenuSubItem key={stage.slug}>
                  <SidebarMenuSubButton asChild isActive={pathname === url}>
                    <NavAnchor to={url}>
                      <span>{stage.title}</span>
                    </NavAnchor>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              )
            })}
          </SidebarMenuSub>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  )
}

/** Router link that also closes the mobile drawer after navigating. */
function NavAnchor({ to, ...props }: React.ComponentProps<typeof Link>) {
  const { isMobile, setOpenMobile } = useSidebar()
  return (
    <Link
      to={to}
      {...props}
      onClick={(e) => {
        props.onClick?.(e)
        if (isMobile) setOpenMobile(false)
      }}
    />
  )
}
