"use client"
// @local — the live part of «Купленные» (steps 3-4, 3-4b, 4-3): what the core confirmed as paid, its install state, «Установить» or «Установить ещё раз»
// on the same order with no new payment (R-05). Step 8: the core starts the install itself once the payment arrives (core step 881-4), so
// while an install runs this page reads the purchases again every few seconds — stopping when none runs, on leaving, or after 15 minutes.
// Step 9 (K6): the store's «Вернуться в проект» leads here with `?order=<id>`. Only then the page asks the core about that order once on
// arrival: paid → the core closes the payer's window and installs by itself, this page follows the install of that order's starters;
// not yet → the core's sentence, «Проверить оплату» and the way to Stripe. Without `order` nothing is asked on arrival.
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button, buttonVariants } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useQueryParam } from "../../../_libs/deep-link"
import { cartChanged, marketCall, type Purchase } from "../../../_libs/market"
import { PurchasesView } from "./view.client"
import type { PurchasesWords } from "./words.i18n"

type State = { kind: "loading" } | { kind: "unavailable" } | { kind: "ready"; purchases: Purchase[] }
type Arrival =
  | { kind: "checking" }
  | { kind: "paid" }
  | { kind: "waiting"; say?: string; checkoutUrl?: string }
  | { kind: "unpaid"; say?: string }
type ArriveAnswer = { state?: string; say?: string; checkoutUrl?: string }

const POLL_MS = 5_000
const POLL_FOR_MS = 15 * 60_000
const DONE = new Set(["installed", "done", "failed"])

export function PurchasesIsland({ lang, words }: { lang: string; words: PurchasesWords }) {
  const [state, setState] = useState<State>({ kind: "loading" })
  const [busy, setBusy] = useState(false)
  const [order] = useQueryParam("order")
  const [arrival, setArrival] = useState<Arrival | null>(null)

  const load = useCallback(async () => {
    const a = await marketCall<{ purchases: Purchase[] }>(lang, { view: "purchases" })
    setState(a.ok ? { kind: "ready", purchases: a.body.purchases } : { kind: "unavailable" })
  }, [lang])

  useEffect(() => {
    void load()
  }, [load])

  const ask = useCallback(
    async (id: string) => {
      setArrival({ kind: "checking" })
      const a = await marketCall<ArriveAnswer>(lang, { op: "arrive", order: id })
      if (!a.ok) {
        console.info("[market] arrive refused", a.status, a.reason)
        setArrival({ kind: "waiting", say: a.say })
        return
      }
      console.info("[market] arrive", a.body.state, id)
      if (a.body.state === "paid") setArrival({ kind: "paid" })
      else if (a.body.state === "unpaid") setArrival({ kind: "unpaid", say: a.body.say })
      else setArrival({ kind: "waiting", say: a.body.say, checkoutUrl: a.body.checkoutUrl })
      await load()
      // A paid order left the cart: the badge reads it again.
      cartChanged()
    },
    [lang, load],
  )

  // Once on arrival, and only with `?order=` in the address.
  useEffect(() => {
    if (order) void ask(order)
  }, [order, ask])

  // The order's starters, while their install is not over (none · running) after a paid return; any running install otherwise.
  const mine = state.kind === "ready" && order ? state.purchases.filter((p) => p.order === order) : []
  const following =
    state.kind === "ready" &&
    (arrival?.kind === "paid"
      ? mine.length === 0 || mine.some((p) => !DONE.has(p.install?.state ?? "none"))
      : state.purchases.some((p) => p.install?.state === "running"))
  useEffect(() => {
    if (!following) return
    const until = Date.now() + POLL_FOR_MS
    const timer = setInterval(() => {
      if (Date.now() > until) return void clearInterval(timer)
      if (!document.hidden) void load()
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [following, load])

  async function onInstall(p: Purchase) {
    setBusy(true)
    const a = await marketCall(lang, { op: "reinstall", starter: p.starter })
    setBusy(false)
    if (a.ok) toast.success(words.installStarted)
    else toast.error(words.notStarted) // the door's reason is technical — the person reads this page's words
    await load()
  }

  const w = words.arrival
  const paidLine = !mine.length
    ? w.paidInstalling
    : mine.every((p) => (p.install?.state ?? "none") === "installed" || p.install?.state === "done")
      ? w.paidInstalled
      : mine.some((p) => p.install?.state === "failed")
        ? w.paidFailed
        : w.paidInstalling

  return (
    <div data-block="pua1a" className="flex flex-col gap-4">
      {arrival && (
        <Alert data-block="pua2b" data-arrival={arrival.kind}>
          {(arrival.kind === "checking" || (arrival.kind === "paid" && paidLine === w.paidInstalling)) && <Spinner aria-hidden />}
          <AlertTitle className="line-clamp-none text-pretty">
            {arrival.kind === "checking" ? w.checking : arrival.kind === "paid" ? paidLine : arrival.kind === "unpaid" ? (arrival.say ?? w.unpaid) : (arrival.say ?? w.waiting)}
          </AlertTitle>
          {arrival.kind === "waiting" && order && (
            <AlertDescription>
              <div data-block="pua3c" className="mt-2 flex flex-wrap items-center gap-2">
                {arrival.checkoutUrl && (
                  <a className={buttonVariants({ variant: "default" })} href={arrival.checkoutUrl} target="_blank" rel="noopener">
                    {w.payInStripe}
                  </a>
                )}
                <Button variant="outline" onClick={() => void ask(order)}>
                  {w.check}
                </Button>
              </div>
            </AlertDescription>
          )}
        </Alert>
      )}
      <PurchasesView lang={lang} words={words} state={state} onInstall={busy ? undefined : onInstall} />
    </div>
  )
}
