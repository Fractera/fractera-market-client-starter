"use client"
// @local — the live part of «Корзина» (steps 3-3, 3-4b, 6, 8): the lines from the branch door, remove, clear, «Получить» / «Оплатить»
// with the consent, «Проверить оплату» for a waiting order. «Получено» and «Оплачено» only when the door answers `paid` from the core (R-04).
// Step 8 (K2): the person reads only the core's `say` (or this widget's own human words) and the link to the project panel; `state`,
// `status` and `reason` go to the console. While an order waits, its status is asked every few seconds — the payer's «Готово» no
// longer wakes this element (core step 881-4) — and the asking stops on paid, expired or replaced, on leaving the page, or after 15 minutes.
import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { cartChanged, marketCall, type CartData, type CartLine } from "../../../_libs/market"
import { CartView } from "./view.client"
import type { CartWords } from "./words.i18n"

type State = { kind: "loading" } | { kind: "unavailable" } | { kind: "ready"; cart: CartData }
type Answer = { state?: string; order?: string; orders?: string[]; say?: string; panel?: string; checkoutUrl?: string }

const POLL_MS = 5_000
const POLL_FOR_MS = 15 * 60_000

export function CartIsland({ lang, words }: { lang: string; words: CartWords }) {
  const [state, setState] = useState<State>({ kind: "loading" })
  const [busy, setBusy] = useState(false)
  const [paidSay, setPaidSay] = useState<string | undefined>(undefined)
  const router = useRouter()

  const load = useCallback(async () => {
    const a = await marketCall<CartData>(lang, { view: "cart" })
    setState(a.ok ? { kind: "ready", cart: a.body } : { kind: "unavailable" })
  }, [lang])

  useEffect(() => {
    void load()
  }, [load])

  const toBought = (order?: string) => ({
    action: { label: words.toPurchases, onClick: () => router.push(`/${lang}/admin/purchases${order ? `?order=${encodeURIComponent(order)}` : ""}`) },
  })
  const panelAction = (panel?: string) =>
    panel ? { action: { label: words.openPanel, onClick: () => window.open(panel, "_blank", "noopener") } } : undefined

  /** One sentence for the person: the core's `say` first, this widget's own words when the core gave none. */
  function tell(op: string, a: Answer) {
    const s = a.state
    if (s === "paid" && a.say) setPaidSay(a.say)
    const order = a.order ?? a.orders?.[0]
    if (s === "paid") toast.success(a.say ?? (op === "check" ? words.paidDone : words.gotDone), toBought(order))
    else if (s === "already-ordered") toast.success(a.say ?? words.alreadyBought, toBought(order))
    // Step 9 (K6): the toast's button is pressed by the person, so its new tab is never blocked; the same link stands in the cart.
    else if (s === "awaiting-payer" && a.checkoutUrl) {
      const url = a.checkoutUrl
      toast.message(a.say ?? words.awaiting, {
        description: words.installsItself,
        action: { label: words.payInStripe, onClick: () => window.open(url, "_blank", "noopener") },
      })
    } else if (s === "awaiting-payer") toast.message(a.say ?? words.awaiting, panelAction(a.panel))
    else if (s === "unpaid") toast.message(a.say ?? words.stillUnpaid)
    else toast.message(a.say ?? words.pending)
  }

  async function act(what: { op: string; [k: string]: unknown }) {
    setBusy(true)
    const a = await marketCall<Answer>(lang, what)
    setBusy(false)
    if (!a.ok) {
      console.info("[market] the door refused", what.op, a.status, a.reason)
      toast.error(a.say ?? words.failed, panelAction(a.panel))
    } else {
      if (a.body.state) console.info("[market]", what.op, a.body.state, a.body.order ?? "")
      if (what.op === "get" || what.op === "check") tell(what.op, a.body)
    }
    await load()
    cartChanged()
  }

  // K2: while an order waits for the payer, ask its status quietly; speak only when it changes.
  const waitingOrder = state.kind === "ready" ? state.cart.awaiting?.order ?? null : null
  const started = useRef(0)
  useEffect(() => {
    if (!waitingOrder) return
    started.current = Date.now()
    let stopped = false
    const tick = async () => {
      if (stopped || document.hidden) return
      if (Date.now() - started.current > POLL_FOR_MS) return void clearInterval(timer)
      const a = await marketCall<Answer>(lang, { op: "check", order: waitingOrder })
      if (stopped || !a.ok || a.body.state === "awaiting-payer") return
      clearInterval(timer)
      console.info("[market] poll", a.body.state, waitingOrder)
      tell("check", a.body)
      await load()
      cartChanged()
    }
    const timer = setInterval(() => void tick(), POLL_MS)
    return () => {
      stopped = true
      clearInterval(timer)
    }
    // `tell` and `load` read the same words and lang for one order
  }, [waitingOrder, lang])

  return (
    <CartView
      lang={lang}
      words={words}
      state={state}
      paidSay={paidSay}
      onRemove={busy ? undefined : (l: CartLine) => act({ op: "cart", action: "remove", starter: l.starter })}
      onClear={busy ? undefined : () => act({ op: "cart", action: "clear" })}
      onGet={busy ? undefined : (consent: boolean) => act({ op: "get", consent })}
      onCheck={busy ? undefined : (order: string) => act({ op: "check", order })}
    />
  )
}
