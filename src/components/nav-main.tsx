import { Link, useLocation } from "react-router"

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { NAV_GROUPS, findSection } from "@/lib/nav"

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
            {group.items.map((item) => (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild tooltip={item.title} isActive={active?.url === item.url} className={ACTIVE}>
                    <NavAnchor to={item.url}>
                      <item.icon />
                      <span>{item.title}</span>
                    </NavAnchor>
                  </SidebarMenuButton>
                </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </>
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
