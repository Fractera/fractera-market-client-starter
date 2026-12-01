"use client"
// @part author-page-frame — a starter author's own public page shown inside the marketplace client: a wide side Sheet with the page in
// a frame and «Открыть в новой вкладке» always in view, for a page that refuses framing (step 8, K3; Roma, Telegram 2527 and 2500:
// «чтобы там существовал веб view, который показывает именно эти страницы»). The address is used exactly as given, never rewritten.
import { ExternalLink } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"

export type AuthorPageFrameWords = { newTab: string; hint: string }

export function AuthorPageFrame({
  url,
  title,
  open,
  onOpenChange,
  words,
}: {
  /** The author's page as the store gave it. */
  url: string
  /** The starter's name — the panel's heading and the frame's accessible title. */
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
  words: AuthorPageFrameWords
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-[min(64rem,92vw)]">
        <SheetHeader data-block="apf1h" className="gap-1 border-b border-border px-4 py-3 pr-12">
          <SheetTitle className="truncate text-base font-semibold">{title}</SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <a
              href={url}
              target="_blank"
              rel="noopener"
              className={buttonVariants({ variant: "link", size: "sm", className: "h-auto p-0 text-xs" })}
            >
              {words.newTab}
              <ExternalLink data-icon="inline-end" aria-hidden />
            </a>
            <span className="text-muted-foreground">{words.hint}</span>
          </SheetDescription>
        </SheetHeader>
        <div data-block="apf2f" className="min-h-0 flex-1 bg-muted/40">
          {open && (
            <iframe
              src={url}
              title={title}
              className="size-full border-0 bg-background"
              referrerPolicy="strict-origin-when-cross-origin"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
