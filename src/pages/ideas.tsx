import { PlusIcon, SearchIcon, SparklesIcon } from "lucide-react"

import { ComingSoon, PageContainer, PageHeader, PreviewLabel, Section } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Item, ItemContent, ItemGroup, ItemMedia } from "@/components/ui/item"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ALL_ITEMS } from "@/lib/nav"

const section = ALL_ITEMS.find((i) => i.url === "/ideas")!

function IdeaList() {
  return (
    <ItemGroup className="gap-1 p-2">
      {Array.from({ length: 7 }).map((_, i) => (
        <Item key={i} size="sm" variant={i === 0 ? "muted" : "default"} className="rounded-lg">
          <ItemMedia>
            <Skeleton className="size-2 rounded-full" />
          </ItemMedia>
          <ItemContent className="gap-2">
            <Skeleton className="h-3.5" style={{ width: `${55 + ((i * 19) % 35)}%` }} />
            <Skeleton className="h-3 w-1/3" />
          </ItemContent>
        </Item>
      ))}
    </ItemGroup>
  )
}

function IdeaDetail() {
  return (
    <div className="flex h-full flex-col gap-5 p-6">
      <div className="flex flex-col gap-2.5">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-3.5 w-1/3" />
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-11/12" />
        <Skeleton className="h-3.5 w-4/5" />
        <Skeleton className="h-3.5 w-3/5" />
      </div>
      <div className="mt-auto flex gap-2">
        <Skeleton className="h-9 w-36 rounded-md" />
        <Skeleton className="h-9 w-24 rounded-md" />
      </div>
    </div>
  )
}

export function IdeasPage() {
  return (
    <PageContainer>
      <PageHeader title="Ideas" description={section.description} />
      <ComingSoon
        icon={SparklesIcon}
        title="Idea inbox"
        line="Capture ideas here, then promote the good ones to a reel in one step."
      />

      <Section>
        <PreviewLabel />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input disabled placeholder="Search ideas" className="pl-8" aria-label="Search ideas (coming soon)" />
          </div>
          <div className="flex items-center gap-2">
            <Tabs defaultValue="inbox">
              <TabsList>
                <TabsTrigger value="inbox">Inbox</TabsTrigger>
                <TabsTrigger value="promoted">Promoted</TabsTrigger>
                <TabsTrigger value="archived">Archived</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button disabled size="sm" className="ml-auto">
              <PlusIcon /> New idea
            </Button>
          </div>
        </div>

        <Card className="hidden h-[440px] overflow-hidden py-0 md:flex">
          <ResizablePanelGroup orientation="horizontal">
            <ResizablePanel defaultSize="38%" minSize="28%">
              <IdeaList />
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize="62%" minSize="40%">
              <IdeaDetail />
            </ResizablePanel>
          </ResizablePanelGroup>
        </Card>
        <Card className="py-0 md:hidden">
          <IdeaList />
        </Card>
      </Section>
    </PageContainer>
  )
}
