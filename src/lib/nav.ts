import type { LucideIcon } from "lucide-react"
import {
  BookOpenCheckIcon,
  ChartNoAxesColumnIcon,
  ClapperboardIcon,
  CogIcon,
  FilmIcon,
  HouseIcon,
  LayersIcon,
  LibraryBigIcon,
  LightbulbIcon,
  ListChecksIcon,
  MicIcon,
  PackageCheckIcon,
  PenLineIcon,
  SparklesIcon,
  SquareSplitHorizontalIcon,
  BookmarkIcon,
} from "lucide-react"

export type NavItem = {
  title: string
  url: string
  icon: LucideIcon
  description: string
}

export type NavGroup = {
  label: string
  items: NavItem[]
}

export type ReelStage = {
  slug: string
  title: string
  icon: LucideIcon
}

export const REEL_STAGES: ReelStage[] = [
  { slug: "idea", title: "Idea", icon: LightbulbIcon },
  { slug: "script", title: "Script", icon: PenLineIcon },
  { slug: "voice", title: "Voice", icon: MicIcon },
  { slug: "storyboard", title: "Storyboard", icon: LayersIcon },
  { slug: "render", title: "Render", icon: ClapperboardIcon },
  { slug: "compare", title: "Compare", icon: SquareSplitHorizontalIcon },
  { slug: "export", title: "Export", icon: PackageCheckIcon },
]

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Make",
    items: [
      {
        title: "Home",
        url: "/",
        icon: HouseIcon,
        description: "What needs your approval and what is rendering.",
      },
      {
        title: "Ideas",
        url: "/ideas",
        icon: SparklesIcon,
        description: "Inbox of reel ideas you can promote to a reel.",
      },
      {
        title: "Reels",
        url: "/reels",
        icon: FilmIcon,
        description: "Make a reel stage by stage.",
      },
    ],
  },
  {
    label: "Know",
    items: [
      {
        title: "References",
        url: "/references",
        icon: BookmarkIcon,
        description: "Reels you want to copy the feel of.",
      },
      {
        title: "Library",
        url: "/library",
        icon: LibraryBigIcon,
        description: "Voices, cast, brand and end cards.",
      },
    ],
  },
  {
    label: "Learn",
    items: [
      {
        title: "Performance",
        url: "/performance",
        icon: ChartNoAxesColumnIcon,
        description: "How posted reels did.",
      },
      {
        title: "Playbook",
        url: "/playbook",
        icon: BookOpenCheckIcon,
        description: "Rules learned from your edits.",
      },
    ],
  },
  {
    label: "System",
    items: [
      {
        title: "Jobs",
        url: "/jobs",
        icon: ListChecksIcon,
        description: "Every voice, render and generation task.",
      },
      {
        title: "Settings",
        url: "/settings",
        icon: CogIcon,
        description: "Keys, workers and health.",
      },
    ],
  },
]

export const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label })))

export function findSection(pathname: string) {
  return ALL_ITEMS.find((item) =>
    item.url === "/" ? pathname === "/" : pathname === item.url || pathname.startsWith(item.url + "/")
  )
}

export function findStage(slug: string | undefined) {
  return REEL_STAGES.find((s) => s.slug === slug)
}

export const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
export const MOD_KEY = IS_MAC ? "⌘" : "Ctrl"
