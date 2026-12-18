import { BookmarkIcon, BookOpenCheckIcon, ChartNoAxesColumnIcon, LibraryBigIcon, ListChecksIcon } from "lucide-react"

import { ComingSoon, PageContainer, PageHeader, PreviewLabel, Section } from "@/components/page"
import { ReelTileSkeleton, StatCardsSkeleton, TableSkeleton } from "@/components/skeletons"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemSeparator } from "@/components/ui/item"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ALL_ITEMS } from "@/lib/nav"

const describe = (url: string) => ALL_ITEMS.find((i) => i.url === url)!.description

export function ReferencesPage() {
  return (
    <PageContainer>
      <PageHeader title="References" description={describe("/references")} />
      <ComingSoon
        icon={BookmarkIcon}
        title="Reference reels"
        line="Save reels whose pacing, voice or look you want to match, and reuse them as targets."
      />
      <Section>
        <PreviewLabel />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <ReelTileSkeleton key={i} />
          ))}
        </div>
      </Section>
    </PageContainer>
  )
}

export function LibraryPage() {
  return (
    <PageContainer>
      <PageHeader title="Library" description={describe("/library")} />
      <ComingSoon
        icon={LibraryBigIcon}
        title="Shared assets"
        line="Voices, cast, brand kit and end cards that every reel can pull from."
      />
      <Section>
        <PreviewLabel />
        <Tabs defaultValue="voices" className="gap-4">
          <TabsList className="w-full sm:w-fit">
            <TabsTrigger value="voices">Voices</TabsTrigger>
            <TabsTrigger value="cast">Cast</TabsTrigger>
            <TabsTrigger value="brand">Brand</TabsTrigger>
            <TabsTrigger value="end-cards">End cards</TabsTrigger>
          </TabsList>
          <TabsContent value="voices">
            <Card className="py-2">
              <CardContent className="px-2">
                <ItemGroup>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i}>
                      {i > 0 && <ItemSeparator className="my-0" />}
                      <Item>
                        <ItemMedia>
                          <Skeleton className="size-9 rounded-full" />
                        </ItemMedia>
                        <ItemContent className="gap-2">
                          <Skeleton className="h-3.5 w-32" />
                          <Skeleton className="h-3 w-20" />
                        </ItemContent>
                        <ItemActions className="hidden flex-1 items-center justify-end gap-0.5 sm:flex">
                          {Array.from({ length: 28 }).map((_, b) => (
                            <Skeleton
                              key={b}
                              className="w-1 rounded-full"
                              style={{ height: `${8 + ((b * 7 + i * 5) % 20)}px` }}
                            />
                          ))}
                        </ItemActions>
                      </Item>
                    </div>
                  ))}
                </ItemGroup>
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="cast">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <Card key={i} className="items-center gap-3 py-5">
                  <Skeleton className="size-16 rounded-full" />
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="h-3 w-14" />
                </Card>
              ))}
            </div>
          </TabsContent>
          <TabsContent value="brand">
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Colours</CardTitle>
                </CardHeader>
                <CardContent className="flex gap-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="aspect-square flex-1 rounded-lg" />
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Type and captions</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <Skeleton className="h-7 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-4 w-2/3" />
                </CardContent>
              </Card>
            </div>
          </TabsContent>
          <TabsContent value="end-cards">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <ReelTileSkeleton key={i} lines={1} />
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </Section>
    </PageContainer>
  )
}

export function PerformancePage() {
  return (
    <PageContainer>
      <PageHeader title="Performance" description={describe("/performance")} />
      <ComingSoon
        icon={ChartNoAxesColumnIcon}
        title="Post results"
        line="Views, watch time and saves for every posted reel, scored against your references."
      />
      <Section>
        <PreviewLabel />
        <StatCardsSkeleton labels={["Views", "Avg watch time", "Saves", "Shares"]} />
        <TableSkeleton
          columns={[
            { label: "Reel", cell: "thumb" },
            { label: "Posted", className: "hidden sm:table-cell" },
            { label: "Views" },
            { label: "Watch time", className: "hidden md:table-cell" },
            { label: "Score", cell: "pill" },
          ]}
        />
      </Section>
    </PageContainer>
  )
}

export function PlaybookPage() {
  const groups = ["Hooks", "Pacing", "Voice", "Captions"]
  return (
    <PageContainer>
      <PageHeader title="Playbook" description={describe("/playbook")} />
      <ComingSoon
        icon={BookOpenCheckIcon}
        title="Learned rules"
        line="Each edit you make teaches a rule. Review, pin or retire them here."
      />
      <Section>
        <PreviewLabel />
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map((g, gi) => (
            <Card key={g} className="gap-3">
              <CardHeader>
                <CardTitle className="text-sm">{g}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3.5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <Skeleton className="mt-0.5 size-4 shrink-0 rounded" />
                    <div className="flex flex-1 flex-col gap-2">
                      <Skeleton className="h-3.5" style={{ width: `${60 + ((i * 13 + gi * 7) % 35)}%` }} />
                      <Skeleton className="h-3 w-1/4" />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      </Section>
    </PageContainer>
  )
}

export function JobsPage() {
  return (
    <PageContainer>
      <PageHeader title="Jobs" description={describe("/jobs")} />
      <ComingSoon
        icon={ListChecksIcon}
        title="Job queue"
        line="Live and past tasks across the Mac and the mini, with logs and retry."
      />
      <Section>
        <PreviewLabel />
        <TableSkeleton
          rows={8}
          columns={[
            { label: "Task" },
            { label: "Reel", className: "hidden sm:table-cell" },
            { label: "Worker", className: "hidden md:table-cell" },
            { label: "Status", cell: "pill" },
            { label: "Started", className: "hidden lg:table-cell" },
            { label: "Duration", className: "hidden sm:table-cell" },
          ]}
        />
      </Section>
    </PageContainer>
  )
}
