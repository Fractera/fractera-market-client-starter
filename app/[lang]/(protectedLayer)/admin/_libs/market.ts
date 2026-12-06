// @local — the shapes and the small formatting the three marketplace pages of this branch share (step 3): recommendations,
// cart, purchases. No markup, no secrets: the client islands import it. The shapes mirror the answers of lib/market/market.mjs.

export type Money = { amount: number; currency: string }

export type RecommendationRow = {
  id: string
  task: string
  element: string
  starter: string
  name: string
  source: "fractera" | "lagrix" | string
  /** Lagrix and the stub are simulated today — the row says so (S-03). */
  simulated: boolean
  /** The author's own public page, exactly as the store gives it (step 8, K3). */
  page: string | null
  /** The store's own page of the starter — a small second link. */
  storeUrl?: string | null
  price: Money
  usefulness: number
  /** The store's `whyFits`, kept as JSON text. */
  why: string
  bought: boolean
  /** `bought` (step 8): a row of a starter this project holds, kept in the list with its mark. */
  status: "waiting" | "kept" | "cart" | "bought"
  /** The core installed this starter as an element (step 8). */
  installed?: boolean
  time: string
  author?: string
  /** The store's description of the starter: what it can do. */
  description?: string
  /** The version the store researched, and its research report. */
  version?: string
  report?: string | null
  /** Step 11 (store standard v1.6 §2): the starter's a2a network, or null when the store did not say (an older store). */
  a2a?: A2a | null
}

export type A2a = { supported: boolean; why: string }

export type TaskGroup = { task: string; rows: RecommendationRow[] }

/** `about` — what the store said of the starter, from its latest recommendation (the card, step 4-4). */
export type CartLine = { starter: string; name: string; price: Money; added: string; about?: RecommendationRow | null; locked?: boolean }
/** Step 6: `awaiting` — the order waits for the payer (its lines locked); `unpaid` — the last check found no payment (the cart unlocked). */
export type CartData = {
  lines: CartLine[]
  total: Money
  /** `checkoutUrl` (step 9): the core's link to Stripe's checkout page for this order. */
  awaiting?: { order: string; total: Money; at: string; say?: string; panel?: string; checkoutUrl?: string } | null
  unpaid?: { order: string; at: string } | null
  /** Step 10 (K8): the latest order is paid and the cart is empty — the cart leads to «Купленные?order=<id>». */
  paid?: { order: string; at: string } | null
}

export type Install = { state: string; reason: string | null; element?: { id: string; address: string | null } | null }
export type Purchase = {
  starter: string
  name: string
  version: string
  author: string
  page: string | null
  time: string
  /** The order it was bought by (step 9: the return from Stripe follows that order's install). */
  order?: string
  install?: Install
  about?: RecommendationRow | null
}

/** The one address of this branch's marketplace door — the islands call it only through here. */
export const marketDoor = (lang: string) => `/${lang}/admin/api/market`

/** `say` and `panel` (step 8, K2): the core's sentence for the person and the project panel's link — the only words of a failure
 *  that reach the screen; `reason` is kept for the console. */
export type DoorAnswer<T> = { ok: true; status: number; body: T } | { ok: false; status: number; reason: string; say?: string; panel?: string }

/** A call of the door: GET with `view`, or POST with an `op`. Never throws — a failure is an answer with its reason. */
export async function marketCall<T>(lang: string, what: { view: string; op?: never } | { op: string; view?: never; [k: string]: unknown }): Promise<DoorAnswer<T>> {
  try {
    const r =
      typeof what.view === "string"
        ? await fetch(`${marketDoor(lang)}?view=${encodeURIComponent(what.view)}`, { cache: "no-store" })
        : await fetch(marketDoor(lang), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(what) })
    const body = (await r.json().catch(() => null)) as (T & { reason?: string; error?: string; say?: string; panel?: string }) | null
    if (r.ok && body) return { ok: true, status: r.status, body }
    return {
      ok: false,
      status: r.status,
      reason: body?.reason ?? body?.error ?? `HTTP ${r.status}`,
      ...(body?.say ? { say: body.say } : {}),
      ...(body?.panel ? { panel: body.panel } : {}),
    }
  } catch (e) {
    return { ok: false, status: 0, reason: String((e as Error)?.message ?? e) }
  }
}

export function money(p: Money, lang: string, free: string): string {
  if (!p.amount) return free
  try {
    return new Intl.NumberFormat(lang, { style: "currency", currency: p.currency || "USD" }).format(p.amount)
  } catch {
    return `${p.amount} ${p.currency}`
  }
}

export function when(iso: string, lang: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
}

/** The store's reason in one line: `whyFits` carries `why` (search v2), older answers `reason`, `text` or `summary`. */
export function whyText(why: string): string {
  try {
    const w = JSON.parse(why) as Record<string, unknown>
    const t = w.why ?? w.reason ?? w.text ?? w.summary
    return typeof t === "string" ? t : ""
  } catch {
    return ""
  }
}

/** The row indexes ordered by price; equal prices keep the list's own order in both directions (step 4-2). */
export function priceOrder(prices: Money[], dir: 1 | -1): number[] {
  return prices.map((_, i) => i).sort((a, b) => dir * (prices[a].amount - prices[b].amount) || a - b)
}

/** The author is Fractera itself — the filter «От Fractera» of the marketplace tables. */
export const byFractera = (author?: string | null) => (author ?? "").trim().toLowerCase() === "fractera"

/** Step 8 (K1): a cart change on any island tells the cart badge to read the cart again — no reload, no timer. */
export const CART_CHANGED = "market:cart-changed"
export const cartChanged = () => window.dispatchEvent(new Event(CART_CHANGED))

/** Step 11 (core step 920-8; store standard v1.6 §1): one rule for every starter, never per starter — verbatim from the standard. */
const STARTER_RULE = {
  ru: { title: "Как стартер работает в проекте", text: "Стартер ставится в проект один раз и служит всем его элементам. За внешние сервисы каждый элемент платит сам, своим ключом, и видит только свою историю." },
  en: { title: "How a starter works in the project", text: "A starter is installed in the project once and serves all its elements. Each element pays for outside services itself, with its own key, and sees only its own history." },
}
export const starterRule = (lang: string) => (lang === "ru" ? STARTER_RULE.ru : STARTER_RULE.en)

/** Step 11 (core step 920-11; standard v1.6 §2): the row's one line about the a2a network; null when the store did not say. */
export function a2aLine(a2a: A2a | null | undefined, lang: string): string | null {
  if (!a2a || typeof a2a.supported !== "boolean" || typeof a2a.why !== "string" || !a2a.why.trim()) return null
  return lang === "ru"
    ? `Сеть a2a (Lagrix): ${a2a.supported ? "поддерживается" : "не поддерживается"} — ${a2a.why.trim()}`
    : `a2a network (Lagrix): ${a2a.supported ? "supported" : "not supported"} — ${a2a.why.trim()}`
}
