import { SearchIcon } from "lucide-react"
import { Fragment } from "react"
import { Link, useLocation } from "react-router"

import { useCommandMenu } from "@/components/command-menu"
import { ModeToggle } from "@/components/mode-toggle"
import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useCurrentReelTitle } from "@/components/reels/meta"
import { MOD_KEY, findSection, findStage } from "@/lib/nav"

type Crumb = { label: string; to?: string; mobile?: boolean; key?: string }

function useCrumbs(): Crumb[] {
  const { pathname } = useLocation()
  const reelTitle = useCurrentReelTitle()
  const section = findSection(pathname)
  if (!section) return [{ label: "Not found", mobile: true }]
  const crumbs: Crumb[] = [{ label: section.group }]
  const [, root, id, slug] = pathname.split("/")
  if (root === "reels" && id) {
    const stage = findStage(slug)
    crumbs.push({ label: section.title, to: "/reels", mobile: true }, { label: reelTitle ?? "Reel", key: "reel" })
    if (stage) crumbs.push({ label: stage.title })
  } else {
    crumbs.push({ label: section.title, mobile: true })
  }
  return crumbs
}

export function SiteHeader() {
  const crumbs = useCrumbs()
  const { setOpen } = useCommandMenu()

  return (
    <header className="sticky top-0 z-10 flex h-(--header-height) shrink-0 items-center gap-2 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="flex w-full min-w-0 items-center gap-1 px-3 sm:px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mx-2 data-vertical:h-4 data-vertical:self-center" />
        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="flex-nowrap">
            {crumbs.map((c, i) => {
              const last = i === crumbs.length - 1
              const hide = c.mobile ? "" : "hidden md:inline-flex"
              return (
                <Fragment key={c.key ?? c.label}>
                  {i > 0 && <BreadcrumbSeparator className={c.mobile && crumbs[i - 1].mobile ? "" : "hidden md:block"} />}
                  <BreadcrumbItem className={`${hide} min-w-0`}>
                    {last ? (
                      <BreadcrumbPage className="truncate font-medium">{c.label}</BreadcrumbPage>
                    ) : c.to ? (
                      <BreadcrumbLink asChild>
                        <Link to={c.to}>{c.label}</Link>
                      </BreadcrumbLink>
                    ) : (
                      <span>{c.label}</span>
                    )}
                  </BreadcrumbItem>
                </Fragment>
              )
            })}
          </BreadcrumbList>
        </Breadcrumb>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setOpen(true)}
            className="hidden h-8 w-56 justify-start gap-2 pr-1.5 pl-2.5 font-normal text-muted-foreground shadow-none md:flex lg:w-64"
          >
            <SearchIcon />
            <span className="flex-1 text-left">Jump to...</span>
            <KbdGroup>
              <Kbd>{MOD_KEY}</Kbd>
              <Kbd>K</Kbd>
            </KbdGroup>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 md:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open command palette"
          >
            <SearchIcon />
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="outline" className="h-6 gap-1.5 px-2 font-normal text-muted-foreground" tabIndex={0}>
                <span className="size-1.5 rounded-full bg-muted-foreground/60" aria-hidden />
                Mac: unknown
              </Badge>
            </TooltipTrigger>
            <TooltipContent side="bottom">Placeholder. Worker status is not wired up yet.</TooltipContent>
          </Tooltip>
          <ModeToggle />
        </div>
      </div>
    </header>
  )
}
