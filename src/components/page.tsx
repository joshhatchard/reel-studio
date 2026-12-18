import type { LucideIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { cn } from "@/lib/utils"

export function PageContainer({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:gap-8 lg:px-8 lg:py-8", className)}
      {...props}
    />
  )
}

export function PageHeader({
  title,
  description,
  badge = "Scaffold",
  actions,
}: {
  title: string
  description: string
  badge?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {badge != null && (
            <Badge variant="secondary" className="font-normal tabular-nums">
              {badge}
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}

export function ComingSoon({ icon: Icon, title, line }: { icon: LucideIcon; title: string; line: string }) {
  return (
    <Card className="py-0">
      <Empty className="gap-3 py-10 sm:py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon" className="size-10 rounded-xl bg-primary/10 text-brand [&_svg:not([class*='size-'])]:size-5">
            <Icon />
          </EmptyMedia>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <EmptyTitle className="text-base">{title}</EmptyTitle>
            <Badge variant="outline" className="border-brand/30 font-normal text-brand">
              Coming soon
            </Badge>
          </div>
          <EmptyDescription>{line}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </Card>
  )
}

/** Label above a skeleton block so it reads as a layout preview, not missing data. */
export function PreviewLabel({ children = "Layout preview" }: { children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
      <span>{children}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  )
}

export function Section({ className, ...props }: React.ComponentProps<"section">) {
  return <section className={cn("flex flex-col gap-4", className)} {...props} />
}
