import { CheckCheckIcon, HouseIcon, LoaderIcon } from "lucide-react"

import { InboxStatCard } from "@/components/ideas/inbox-stat-card"
import { ComingSoon, PageContainer, PageHeader, PreviewLabel, Section } from "@/components/page"
import { StatCardsSkeleton } from "@/components/skeletons"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemSeparator } from "@/components/ui/item"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { ALL_ITEMS } from "@/lib/nav"

const section = ALL_ITEMS.find((i) => i.url === "/")!

export function HomePage() {
  return (
    <PageContainer>
      <PageHeader title="Home" description={section.description} />
      <ComingSoon
        icon={HouseIcon}
        title="Your dashboard"
        line="Approvals and live renders will show up here."
      />

      <Section>
        <PreviewLabel />
        <StatCardsSkeleton
          labels={["Needs approval", "Rendering now", "Ideas in inbox", "Posted this week"]}
          filled={{ "Ideas in inbox": <InboxStatCard /> }}
        />

        <Card className="gap-0 pb-2">
          <CardHeader className="border-b pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCheckIcon className="size-4 text-muted-foreground" />
              Needs your approval
            </CardTitle>
            <CardDescription>Scripts, voices and renders waiting on you.</CardDescription>
            <CardAction>
              <Skeleton className="h-8 w-20 rounded-md" />
            </CardAction>
          </CardHeader>
          <CardContent className="px-2 pt-2">
            <ItemGroup>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i}>
                  {i > 0 && <ItemSeparator className="my-0" />}
                  <Item className="rounded-lg">
                    <ItemMedia>
                      <Skeleton className="h-12 w-[27px] rounded-md" />
                    </ItemMedia>
                    <ItemContent className="gap-2">
                      <Skeleton className="h-3.5" style={{ width: `${45 + ((i * 17) % 30)}%` }} />
                      <Skeleton className="h-3 w-1/4" />
                    </ItemContent>
                    <ItemActions className="hidden sm:flex">
                      <Skeleton className="h-8 w-16 rounded-md" />
                      <Skeleton className="h-8 w-20 rounded-md" />
                    </ItemActions>
                  </Item>
                </div>
              ))}
            </ItemGroup>
          </CardContent>
        </Card>

        <Card className="gap-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <LoaderIcon className="size-4 text-muted-foreground" />
              In progress
            </CardTitle>
            <CardDescription>Voice, render and generation jobs running now.</CardDescription>
          </CardHeader>
          <CardContent className="px-0">
            <ScrollArea className="w-full">
              <div className="flex gap-3 px-6 pb-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex w-52 shrink-0 flex-col gap-3 rounded-lg border p-3">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-10 w-[22px] shrink-0 rounded-sm" />
                      <div className="flex flex-1 flex-col gap-2">
                        <Skeleton className="h-3.5 w-4/5" />
                        <Skeleton className="h-3 w-1/2" />
                      </div>
                    </div>
                    <Skeleton className="h-1.5 w-full rounded-full" />
                  </div>
                ))}
              </div>
              <ScrollBar orientation="horizontal" />
            </ScrollArea>
          </CardContent>
        </Card>
      </Section>
    </PageContainer>
  )
}
