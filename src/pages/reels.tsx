import { useParams } from "react-router"

import { ComingSoon, PageContainer, PageHeader } from "@/components/page"
import { NotFoundPage } from "@/pages/not-found"
import { findStage } from "@/lib/nav"

export function ReelStagePage() {
  const { stage: slug } = useParams()
  const stage = findStage(slug)
  if (!stage) return <NotFoundPage />
  return (
    <PageContainer>
      <PageHeader title={stage.title} description="Part of making a reel, stage by stage." />
      <ComingSoon icon={stage.icon} title={`${stage.title} stage`} line="Nothing here yet. This stage gets built from scratch." />
    </PageContainer>
  )
}
