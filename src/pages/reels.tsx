import { ChevronLeftIcon, ChevronRightIcon, CopyIcon, ExternalLinkIcon, RotateCwIcon, UnplugIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { Link, useParams } from "react-router"
import { toast } from "sonner"

import { NotFoundPage } from "@/pages/not-found"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { REEL_STAGES, findStage } from "@/lib/nav"
import { REELSTUDIO_URL } from "@/lib/config"

type Status = "checking" | "ok" | "unreachable"

/** Ask the server for anything at all. no-cors gives an opaque response if it is up, and rejects if it is not. */
function useReachable(url: string, attempt: number): Status {
  const [status, setStatus] = useState<Status>("checking")
  useEffect(() => {
    const ctrl = new AbortController()
    const timer = window.setTimeout(() => ctrl.abort(), 6000)
    setStatus("checking")
    fetch(url, { mode: "no-cors", cache: "no-store", signal: ctrl.signal })
      .then(() => setStatus("ok"))
      .catch(() => !ctrl.signal.reason?.cancelled && setStatus("unreachable"))
      .finally(() => window.clearTimeout(timer))
    return () => {
      window.clearTimeout(timer)
      ctrl.abort({ cancelled: true })
    }
  }, [url, attempt])
  return status
}

export function ReelStagePage() {
  const { stage: slug } = useParams()
  const stage = findStage(slug)
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const status = useReachable(REELSTUDIO_URL, attempt)

  const reload = useCallback(() => {
    setLoaded(false)
    setAttempt((a) => a + 1)
  }, [])

  if (!stage) return <NotFoundPage />
  const index = REEL_STAGES.indexOf(stage)
  const prev = REEL_STAGES[index - 1]
  const next = REEL_STAGES[index + 1]

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(REELSTUDIO_URL)
      toast.success("Reel Studio link copied")
    } catch {
      toast.error("Could not copy the link")
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3 sm:px-4 lg:px-6">
        <div className="flex items-center gap-0.5">
          <ToolbarButton label={prev ? `Previous stage: ${prev.title}` : "First stage"} disabled={!prev} to={prev && `/reels/${prev.slug}`}>
            <ChevronLeftIcon />
          </ToolbarButton>
          <ToolbarButton label={next ? `Next stage: ${next.title}` : "Last stage"} disabled={!next} to={next && `/reels/${next.slug}`}>
            <ChevronRightIcon />
          </ToolbarButton>
        </div>
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="truncate text-sm font-medium">{stage.title}</h1>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            Stage {index + 1} of {REEL_STAGES.length}
          </span>
        </div>
        <div className="ml-auto flex min-w-0 items-center gap-1">
          <code className="mr-1 hidden min-w-0 truncate rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground lg:block">
            {REELSTUDIO_URL}
          </code>
          <ToolbarButton label="Copy link" onClick={copy}>
            <CopyIcon />
          </ToolbarButton>
          <ToolbarButton label="Reload" onClick={reload}>
            <RotateCwIcon />
          </ToolbarButton>
          <Separator orientation="vertical" className="mx-1 data-vertical:h-4 data-vertical:self-center" />
          <Button asChild variant="ghost" size="sm" className="h-8 gap-1.5 px-2">
            <a href={REELSTUDIO_URL} target="_blank" rel="noreferrer">
              <ExternalLinkIcon />
              <span className="hidden sm:inline">Open in new tab</span>
              <span className="sr-only sm:hidden">Open Reel Studio in a new tab</span>
            </a>
          </Button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 bg-muted/20">
        {status === "unreachable" ? (
          <div className="flex h-full items-center justify-center overflow-y-auto p-4 sm:p-6">
            <Card className="w-full max-w-md py-0">
              <Empty className="gap-4 py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon" className="size-10 rounded-xl [&_svg:not([class*='size-'])]:size-5">
                    <UnplugIcon />
                  </EmptyMedia>
                  <EmptyTitle className="text-base">Reel Studio is not reachable</EmptyTitle>
                  <EmptyDescription>
                    Nothing answered at <span className="font-mono text-xs break-all">{REELSTUDIO_URL}</span>. Start
                    Reel Studio, or set VITE_REELSTUDIO_URL and rebuild.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent className="flex-row justify-center gap-2">
                  <Button size="sm" onClick={reload}>
                    <RotateCwIcon /> Try again
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <a href={REELSTUDIO_URL} target="_blank" rel="noreferrer">
                      <ExternalLinkIcon /> Open in new tab
                    </a>
                  </Button>
                </EmptyContent>
              </Empty>
            </Card>
          </div>
        ) : (
          <>
            {status === "ok" && (
              <iframe
                key={attempt}
                src={REELSTUDIO_URL}
                title={`Reel Studio, ${stage.title} stage`}
                className="absolute inset-0 size-full border-0 bg-background"
                onLoad={() => setLoaded(true)}
              />
            )}
            {!loaded && (
              <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Spinner />
                Connecting to Reel Studio
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function ToolbarButton({
  label,
  children,
  to,
  disabled,
  onClick,
}: {
  label: string
  children: React.ReactNode
  to?: string
  disabled?: boolean
  onClick?: () => void
}) {
  const button =
    to && !disabled ? (
      <Button asChild variant="ghost" size="icon" className="size-8">
        <Link to={to} aria-label={label}>
          {children}
        </Link>
      </Button>
    ) : (
      <Button variant="ghost" size="icon" className="size-8" disabled={disabled} onClick={onClick} aria-label={label}>
        {children}
      </Button>
    )
  if (disabled) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}
