import { cn } from "@/lib/utils"

/** Logo mark: a film frame with a play notch, on the green accent. */
export function Logo({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex aspect-square shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground",
        className
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="size-[55%]" fill="none">
        <rect x="3" y="4" width="18" height="16" rx="3" stroke="currentColor" strokeWidth="2.2" />
        <path d="M10 9.2v5.6a.4.4 0 0 0 .6.35l4.6-2.8a.4.4 0 0 0 0-.7l-4.6-2.8a.4.4 0 0 0-.6.35Z" fill="currentColor" />
      </svg>
    </div>
  )
}
