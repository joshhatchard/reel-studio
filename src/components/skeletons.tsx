import * as React from "react"

import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

/** dashboard-01 SectionCards, with skeletons in place of numbers. */
export function StatCardsSkeleton({
  labels,
  filled = {},
}: {
  labels: string[]
  /** Real cards by label; every other label stays a skeleton. */
  filled?: Record<string, React.ReactNode>
}) {
  return (
    <div className="@container/cards">
      <div className="grid grid-cols-2 gap-3 @xl/cards:gap-4 *:data-[slot=card]:bg-gradient-to-t *:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs @4xl/cards:grid-cols-4 dark:*:data-[slot=card]:bg-card">
        {labels.map((label) =>
          filled[label] ? (
            <React.Fragment key={label}>{filled[label]}</React.Fragment>
          ) : (
          <Card key={label} className="@container/card gap-4">
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className="mt-1 flex items-center justify-between gap-2">
                <Skeleton className="h-8 w-20" />
                <Skeleton className="hidden h-5 w-12 rounded-full @[13rem]/card:block" />
              </CardTitle>
            </CardHeader>
            <CardFooter className="flex-col items-start gap-2">
              <Skeleton className="h-3.5 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
            </CardFooter>
          </Card>
          )
        )}
      </div>
    </div>
  )
}

export function TableSkeleton({
  columns,
  rows = 6,
  className,
}: {
  columns: { label: string; className?: string; cell?: "text" | "pill" | "thumb" }[]
  rows?: number
  className?: string
}) {
  return (
    <Card className={cn("gap-0 overflow-hidden py-0", className)}>
      <Table>
        <TableHeader className="bg-muted/40">
          <TableRow className="hover:bg-transparent">
            {columns.map((c) => (
              <TableHead key={c.label} className={cn("h-10 px-4 text-xs font-medium text-muted-foreground", c.className)}>
                {c.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }).map((_, r) => (
            <TableRow key={r} className="hover:bg-transparent">
              {columns.map((c, i) => (
                <TableCell key={c.label} className={cn("h-12 px-4", c.className)}>
                  {c.cell === "pill" ? (
                    <Skeleton className="h-5 w-16 rounded-full" />
                  ) : c.cell === "thumb" ? (
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-8 w-[18px] shrink-0 rounded-sm" />
                      <Skeleton className="h-3.5" style={{ width: `${55 + ((r * 7) % 30)}%` }} />
                    </div>
                  ) : (
                    <Skeleton className="h-3.5" style={{ width: `${i === 0 ? 60 + ((r * 13) % 30) : 40 + ((r * 11 + i * 7) % 40)}%` }} />
                  )}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}

/** A 9:16 reel tile. */
export function ReelTileSkeleton({ lines = 2 }: { lines?: number }) {
  return (
    <div className="flex flex-col gap-2.5">
      <Skeleton className="aspect-[9/16] w-full rounded-lg" />
      <Skeleton className="h-3.5 w-4/5" />
      {lines > 1 && <Skeleton className="h-3 w-1/2" />}
    </div>
  )
}
