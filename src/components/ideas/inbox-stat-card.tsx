import * as React from "react"
import { ArrowRightIcon } from "lucide-react"
import { Link } from "react-router"

import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"

/** Home stat card: how many ideas are still New. */
export function InboxStatCard() {
  const [count, setCount] = React.useState<number | null>(null)
  const [failed, setFailed] = React.useState(false)

  React.useEffect(() => {
    let live = true
    api
      .listIdeas()
      .then((ideas) => live && setCount(ideas.filter((i) => i.status === "new").length))
      .catch(() => live && setFailed(true))
    return () => {
      live = false
    }
  }, [])

  return (
    <Card className="@container/card gap-4">
      <CardHeader>
        <CardDescription>Ideas in inbox</CardDescription>
        <CardTitle className="mt-1 text-3xl font-semibold tabular-nums" data-testid="inbox-count">
          {count !== null ? count : failed ? <span className="text-muted-foreground">--</span> : <Skeleton className="h-8 w-20" />}
        </CardTitle>
      </CardHeader>
      <CardFooter className="flex-col items-start gap-1 text-sm">
        <Link to="/ideas" className="group flex items-center gap-1 font-medium hover:underline">
          {failed ? "Could not load" : count === 0 ? "Capture one" : "Review ideas"}
          <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
        <span className="text-muted-foreground">Status New</span>
      </CardFooter>
    </Card>
  )
}
