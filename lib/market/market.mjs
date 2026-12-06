// @local — the work of the marketplace client's doors (stage 0): recommend, the list, the choice, the cart, the history.
// R-04: an asking element hears «рекомендовано, ждёт решения человека», never «куплено» before the core confirms the payment.
import { randomUUID } from 'node:crypto'
import * as store from './store.mjs'
import { remoteRepo } from './repo.mjs'
import { sandbox } from './sandbox.mjs'

let repo = null
let search = store.search
let core = store
// Step 8: `next dev` with MARKET_SANDBOX=1 swaps the repo and the core's doors for the sandbox (never in production).
const R = () => {
  if (repo) return repo
  const sb = sandbox()
  if (sb) { search = sb.search; core = sb.core; return (repo = sb.repo) }
  return (repo = remoteRepo())
}
/** For the tests: another repo, another search, another core (purchase, order, install). */
export function use({ repo: r, search: s, core: c } = {}) { if (r) repo = r; if (s) search = s; if (c) core = c }

const MAX_ACTIVE = 10 // Q-01 default: active rows per task
const ACTIVE = new Set(['waiting', 'kept', 'cart'])
const SAYS = { ru: 'рекомендовано, ждёт решения человека', en: 'recommended, waiting for the person’s decision' }
const now = () => new Date().toISOString()
const bad = (reason, status = 400) => ({ status, body: { error: 'bad_request', reason } })
const text = (v, max) => (typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= max ? v.trim() : null)
const publicRow = (r) => ({
  id: r.id, task: r.task, element: r.element, starter: r.slug, name: r.name, source: r.source, simulated: r.simulated,
  page: r.page, price: { amount: r.price_amount, currency: r.price_currency }, usefulness: r.usefulness, why: r.why,
  bought: r.bought, status: r.status, time: r.updated_at, author: r.author ?? '', description: r.description ?? '',
  version: r.version ?? '', report: r.report ?? null, storeUrl: r.store_url ?? null, a2a: a2aOf(parse(r.a2a)),
})
const parse = (t) => { if (typeof t !== 'string') return t ?? null; try { return JSON.parse(t) } catch { return null } }

/** Step 11 (store standard v1.6 §2): the starter's a2a network, as the store read it from its passport — `{ supported, why }` with a
 *  boolean and a non-empty reason, or null. An older store (absent) or a malformed value gives null: no line, never a guess. */
export function a2aOf(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v) || typeof v.supported !== 'boolean' || typeof v.why !== 'string') return null
  const why = v.why.trim()
  return why ? { supported: v.supported, why: why.slice(0, 500) } : null
}

/** What the store said about a starter, from its latest recommendation row — the card of «Корзина» and «Купленные» (step 4-4). */
const aboutOf = (rows, slug) => {
  const r = rows.filter((x) => x.slug === slug).at(-1)
  return r ? publicRow(r) : null
}

async function isBought(slug) {
  return (await R().history()).some((h) => h.slug === slug && h.action === 'bought')
}

export async function recommend(input, caller) {
  const task = text(input?.task, 500)
  if (!task) return bad('task: 1-500 characters')
  // A neighbour asks for itself only: the element comes from its key, never from the input.
  const element = caller?.kind === 'element' ? caller.id : text(input?.element, 100)
  if (!element) return bad('element: the asking element id')
  const lang = input?.lang === 'en' ? 'en' : 'ru'

  // Step 8: an order the core holds as paid is settled before the search, so a held starter comes back marked, never as new.
  await reconcile()
  const history = (await R().history(task)).map((h) => ({ starter: h.slug, action: h.action, task: h.task }))
  const answer = await search({ v: 2, node: null, element, request: task, lang, limit: 8, history })
  if (!answer || answer.error || !Array.isArray(answer.items)) {
    return { status: 502, body: { error: 'store_unavailable', reason: answer?.reason ?? answer?.error ?? 'no answer' } }
  }
  const rows = await R().rows({ task })
  const known = new Set(rows.filter((r) => ACTIVE.has(r.status) || r.status === 'deleted' || r.status === 'bought').map((r) => r.slug))
  const rejected = new Set(history.filter((h) => h.action === 'rejected').map((h) => h.starter))
  const added = []
  for (const it of answer.items) {
    if (!it?.slug || known.has(it.slug) || rejected.has(it.slug)) continue
    const row = {
      id: randomUUID(), task, element, slug: it.slug, name: String(it.name ?? it.slug),
      source: answer.mode === 'lagrix' ? 'lagrix' : 'fractera', simulated: answer.mode === 'stub' || answer.mode === 'lagrix',
      // Step 8 (K3): `page` is the author's own public page exactly as the store gives it — the main link, opened in a frame here;
      // the store's own page (`storeUrl`, older answers `url`) is a small second link.
      page: it.page ?? null, store_url: it.storeUrl ?? it.url ?? null, description: it.description ?? null,
      // The store's research of this version (step 4-4): its tag and the report the store asks to read before buying.
      version: it.validation?.tag ?? null, report: it.validation?.report ?? null,
      author: typeof it.author === 'object' ? String(it.author?.name ?? '') : String(it.author ?? ''),
      price_amount: Number(it.price?.amount ?? 0), price_currency: String(it.price?.currency ?? 'USD'),
      usefulness: Number(it.whyFits?.usefulness ?? it.usefulness?.[0]?.score ?? 0),
      why: JSON.stringify(it.whyFits ?? {}), a2a: a2aOf(it.a2a) ? JSON.stringify(a2aOf(it.a2a)) : null, bought: !!it.bought || (await isBought(it.slug)),
      status: 'waiting', created_at: now(), updated_at: now(),
    }
    await R().putRow(row); added.push(row); known.add(it.slug)
  }
  // Q-01: above MAX_ACTIVE the oldest waiting/kept rows (never a cart row) leave the list into the history as «kept».
  const active = (await R().rows({ task })).filter((r) => r.status === 'waiting' || r.status === 'kept')
  const cartCount = (await R().rows({ task })).filter((r) => r.status === 'cart').length
  for (const r of active.slice(0, Math.max(0, active.length + cartCount - MAX_ACTIVE))) {
    await R().putRow({ ...r, status: 'archived', updated_at: now() })
    await R().putHistory({ task, slug: r.slug, action: 'kept', at: now() })
  }
  const list = (await R().rows({ task })).filter((r) => ACTIVE.has(r.status))
  return {
    status: 200,
    body: {
      state: 'recommended-awaiting-decision', says: SAYS[lang], task, element,
      added: added.length, store: { mode: answer.mode, summary: answer.summary },
      rows: list.map((r) => ({ id: r.id, name: r.name, page: r.page, price: { amount: r.price_amount, currency: r.price_currency }, status: r.status, simulated: r.simulated })),
    },
  }
}

export async function recommendations(input, caller) {
  const element = caller?.kind === 'element' ? caller.id : text(input?.element, 100) ?? undefined
  const task = text(input?.task, 1000) ?? undefined
  // Step 8 (Roma, Telegram 2545): a starter this project already holds is never offered as new. The core's paid orders are settled
  // first (they may have been paid while nobody had this page open), then every row of a held starter carries `bought` (and
  // `installed` when the core said so) and stays in the list with that mark instead of vanishing or looking new.
  if (caller?.kind !== 'element') await reconcile()
  const held = new Map((await R().purchases()).map((p) => [p.slug, p]))
  const rows = (await R().rows({ task, element })).filter((r) => ACTIVE.has(r.status) || r.status === 'bought')
  const tasks = {}
  for (const r of rows) {
    const p = held.get(r.slug);
    (tasks[r.task] ??= []).push({ ...publicRow(r), bought: !!r.bought || !!p || r.status === 'bought', installed: p?.install_state === 'installed' })
  }
  return { status: 200, body: { tasks: Object.entries(tasks).map(([t, rs]) => ({ task: t, rows: rs })) } }
}

const personOnly = (caller) => caller?.kind === 'element'
  ? { status: 403, body: { error: 'person_only', reason: 'a choice and the cart are the person’s acts' } } : null

export async function choice(input, caller) {
  const no = personOnly(caller); if (no) return no
  const id = text(input?.row, 100)
  const action = ['keep', 'delete', 'cart'].includes(input?.action) ? input.action : null
  if (!id || !action) return bad('row: the row id; action: keep | delete | cart')
  const row = await R().getRow(id)
  if (!row || !ACTIVE.has(row.status)) return { status: 404, body: { error: 'not_found', reason: 'no such active row' } }
  if (action === 'cart') {
    if (row.bought || (await isBought(row.slug))) return { status: 409, body: { error: 'already_bought', reason: 'уже куплен — установите его на странице «Купленные»' } }
    await R().addCart({ slug: row.slug, name: row.name, price_amount: row.price_amount, price_currency: row.price_currency, added_at: now() })
  }
  if (row.status === 'cart' && action !== 'cart') await R().removeCart(row.slug)
  const status = action === 'delete' ? 'deleted' : action === 'keep' ? 'kept' : 'cart'
  await R().putRow({ ...row, status, updated_at: now() })
  await R().putHistory({ task: row.task, slug: row.slug, action: action === 'delete' ? 'rejected' : 'kept', at: now() })
  return { status: 200, body: { row: publicRow({ ...row, status, updated_at: now() }) } }
}

/** Step 8 (K2): the core's words for the person — `say`, one sentence in their language, and `panel`, the project panel where the
 *  payer's window waits. Only these reach the screen; the core's `state`, `status` and `reason` stay in the answers for the logs. */
const human = (a) => ({ ...(typeof a?.say === 'string' && a.say ? { say: a.say.slice(0, 400) } : {}), ...(typeof a?.panel === 'string' && /^https?:\/\//.test(a.panel) ? { panel: a.panel } : {}) })
/** Step 9 (K6): the core's link to Stripe's checkout page for a waiting order — https only, never rewritten. */
const checkoutOf = (a) => (typeof a?.checkoutUrl === 'string' && /^https:\/\//.test(a.checkoutUrl) ? { checkoutUrl: a.checkoutUrl } : {})
/** An order's `win` keeps `{ window, say, panel, checkoutUrl }` as JSON since step 8; an older plain value is the window alone. */
function winOf(win) {
  if (!win) return {}
  try { const w = JSON.parse(win); return w && typeof w === 'object' ? { ...human(w), ...checkoutOf(w) } : {} } catch { return {} }
}

/** Step 9 (K6): where the store's «Вернуться в проект» leads — this element's «Купленные» on the host the person came by. The core accepts
 *  only an absolute https address on one of this node's own hosts, so a plain http visit (this computer, a bare port) sends none. */
export function purchasesReturnUrl({ host, proto, lang } = {}) {
  const h = String(host ?? '').split(',')[0].trim().toLowerCase()
  const p = String(proto ?? '').split(',')[0].trim().toLowerCase()
  if (p !== 'https' || !/^[a-z0-9.-]+(:\d+)?$/.test(h)) return null
  return `https://${h}/${lang === 'en' ? 'en' : 'ru'}/admin/purchases`
}

async function cartBody() {
  await reconcile()
  const lines = await R().cart()
  const rows = lines.length ? await R().rows() : []
  const total = lines.reduce((s, l) => s + Number(l.price_amount), 0)
  const mine = await R().orders()
  const waiting = mine.find((o) => o.state === 'awaiting') ?? null
  const locked = new Set(waiting ? JSON.parse(waiting.slugs || '[]') : [])
  const last = mine[0] ?? null
  return {
    lines: lines.map((l) => ({ starter: l.slug, name: l.name, price: { amount: l.price_amount, currency: l.price_currency }, added: l.added_at, about: aboutOf(rows, l.slug), locked: locked.has(l.slug) })),
    total: { amount: total, currency: lines[0]?.price_currency ?? 'USD' },
    // Step 6: the order waiting for the payer (lines locked), and the last check that found it unpaid (the cart unlocked, the order kept).
    awaiting: waiting ? { order: waiting.order_id, total: { amount: waiting.total_amount, currency: waiting.total_currency }, at: waiting.at, ...winOf(waiting.win) } : null,
    unpaid: last && last.state === 'unpaid' ? { order: last.order_id, at: last.updated_at } : null,
    // Step 10 (K8): the latest order is paid and the cart is empty — the cart leads to «Купленные» with that order (for a day).
    paid: !lines.length && last && last.state === 'paid' && Date.now() - Date.parse(last.updated_at) < PAID_SHOWN_MS ? { order: last.order_id, at: last.updated_at } : null,
  }
}
const PAID_SHOWN_MS = 24 * 3600_000

// A line leaving the cart turns its row back to «kept», so the list and the cart never disagree.
async function uncart(slug) {
  for (const r of await R().rows()) if (r.status === 'cart' && (!slug || r.slug === slug)) await R().putRow({ ...r, status: 'kept', updated_at: now() })
}

export async function cart(input, caller) {
  const no = personOnly(caller); if (no) return no
  const action = input?.action
  if (action === undefined) return { status: 200, body: await cartBody() }
  if ((await R().orders()).some((o) => o.state === 'awaiting')) {
    return { status: 409, body: { error: 'awaiting_payment', reason: 'the cart waits for the payment of its order — check the payment first' } }
  }
  if (action === 'clear') { await R().clearCart(); await uncart(); return { status: 200, body: await cartBody() } }
  const slug = text(input?.starter, 200)
  if (!slug || !['add', 'remove'].includes(action)) return bad('action: add | remove | clear; starter: the starter slug')
  if (action === 'remove') { await R().removeCart(slug); await uncart(slug); return { status: 200, body: await cartBody() } }
  const row = (await R().rows()).filter((r) => r.slug === slug && ACTIVE.has(r.status)).at(-1)
  if (!row) return { status: 404, body: { error: 'not_found', reason: 'the starter is not in the recommendations' } }
  return choice({ row: row.id, action: 'cart' }, caller).then(async (r) => (r.status === 200 ? { status: 200, body: await cartBody() } : r))
}

export async function history(input) {
  const task = text(input?.task, 1000) ?? undefined
  return { status: 200, body: { history: (await R().history(task)).map((h) => ({ task: h.task, starter: h.slug, action: h.action, time: h.at })) } }
}

// ── The free path (step 3-4b): the cart → the core's purchase → its order → its install. R-04: a starter is «bought» only when the
// core answers `paid`; a paid cart is refused here — payment stays hidden until the core's payer window is opened to this client.
const isPaidState = (a) => a?.ok && (a.state === 'paid' || a.paid === true)

export async function checkout(input, caller) {
  const no = personOnly(caller); if (no) return no
  // The architect's rule: «Стартер передаётся сразу; возврата нет, кроме случаев, когда этого требует закон» — ticked by the person.
  if (input?.consent !== true) return { status: 400, body: { error: 'consent_required', reason: 'the person has not agreed to immediate delivery and no refund' } }
  const lines = await R().cart()
  if (!lines.length) return bad('the cart is empty')
  if ((await R().orders()).some((o) => o.state === 'awaiting')) {
    return { status: 409, body: { error: 'awaiting_payment', reason: 'an order of this cart already waits for its payment' } }
  }
  const lang = input?.lang === 'en' ? 'en' : 'ru'
  const slugs = lines.map((l) => l.slug)
  // Step 9 (K6): the store's «Вернуться в проект» leads to this element's «Купленные» with `order=<id>` — sent only when it is https.
  const returnUrl = typeof input?.returnUrl === 'string' && /^https:\/\//.test(input.returnUrl) ? input.returnUrl : null
  const p = await core.purchase(slugs, lang, returnUrl)
  if (!p?.ok) return { status: 502, body: { error: 'core_refused', reason: p?.reason ?? 'no answer', ...human(p) } }
  const total = { amount: Number(p.total?.amount ?? lines.reduce((s, l) => s + Number(l.price_amount), 0)), currency: String(p.total?.currency ?? lines[0]?.price_currency ?? 'USD') }

  // A priced cart: the core opened the payer's window (Fractera's Stripe Checkout, its own); the cart waits, nothing is installed.
  if (p.state === 'awaiting-payer' && p.order) {
    const win = JSON.stringify({ window: p.window ?? null, ...human(p), ...checkoutOf(p) })
    await R().putOrder({ order_id: p.order, state: 'awaiting', total_amount: total.amount, total_currency: total.currency, slugs: JSON.stringify(slugs), win, at: now(), updated_at: now() })
    return { status: 202, body: { state: 'awaiting-payer', order: p.order, total, ...human(p), ...checkoutOf(p) } }
  }
  // A new order answers `paid` with its id; a starter this project already ordered answers `already-ordered` with the old order on
  // each item (R-05: one copy per buyer, no second payment) — both go on through the core's own word on that order.
  const ids = isPaidState(p) && p.order ? [p.order]
    : p.state === 'already-ordered' ? [...new Set((p.items ?? []).map((i) => i?.order).filter(Boolean))] : []
  if (!ids.length) return { status: 202, body: { state: p.state ?? 'pending', order: p.order ?? null, ...human(p) } }
  const items = []; const install = []
  for (const id of ids) {
    if (p.state !== 'already-ordered') await R().putOrder({ order_id: id, state: 'awaiting', total_amount: total.amount, total_currency: total.currency, slugs: JSON.stringify(slugs), win: null, at: now(), updated_at: now() })
    const done = await settleOrder(id, { install: true })
    items.push(...done.items); install.push(...done.install)
  }
  if (!items.length) return { status: 202, body: { state: 'pending', order: ids[0], ...human(p) } }
  return { status: 200, body: { state: p.state === 'already-ordered' ? 'already-ordered' : 'paid', orders: ids, items, install, ...human(p) } }
}

/** The core's word on one order: paid → each item to «Купленные» (rows «bought», history, out of the cart) and, when asked, its
 *  install; the local order turns `paid`. Not paid → nothing moves. An item already in «Купленные» from this order is not moved twice. */
async function settleOrder(id, { install = false, lang = 'ru' } = {}) {
  const o = await core.order(id, lang)
  if (o?.ok === false && o.status === 404) return { paid: false, missing: true, items: [], install: [], ...human(o) }
  // The core's order status (881-4): open — the payer may still pay; replaced or expired — that order will not be paid.
  if (!isPaidState(o)) return { paid: false, items: [], install: [], status: o?.ok ? String(o.status ?? 'open') : 'unknown', ...human(o) }
  const rows = await R().rows()
  const have = await R().purchases()
  const items = []; const installs = []
  for (const it of o.items ?? []) {
    if (!it?.slug || have.some((x) => x.slug === it.slug && x.order_id === id)) continue
    const row = rows.filter((r) => r.slug === it.slug).at(-1)
    await R().putPurchase({
      slug: it.slug, name: String(it.name ?? row?.name ?? it.slug), tag: String(it.tag ?? ''), author: row?.author ?? '',
      page: row?.page ?? null, order_id: id, at: now(), install_state: 'none', install_reason: null,
    })
    for (const r of rows.filter((x) => x.slug === it.slug)) {
      await R().putRow({ ...r, bought: true, status: ACTIVE.has(r.status) ? 'bought' : r.status, updated_at: now() })
      await R().putHistory({ task: r.task, slug: r.slug, action: 'bought', at: now() })
    }
    await R().removeCart(it.slug)
    items.push(it.slug)
    if (install) installs.push({ order: id, slug: it.slug, ...(await startInstall(id, it.slug, false)) })
  }
  const mine = (await R().orders()).find((x) => x.order_id === id)
  await R().putOrder({ ...(mine ?? { order_id: id, total_amount: 0, total_currency: 'USD', slugs: JSON.stringify((o.items ?? []).map((i) => i.slug)), win: null, at: now() }), state: 'paid', updated_at: now() })
  return { paid: true, items, install: installs, ...human(o) }
}

/** The payer said «Готово» (or the person pressed «Проверить оплату»): ask the core whether the order is paid. Paid → «Купленные» and
 *  the install; not paid → the cart unlocks and says the payment has not arrived; the order is kept (step 6). */
export async function confirmPayment(input, caller) {
  const no = personOnly(caller); if (no) return no
  const id = text(input?.order, 40)
  if (!id || !/^ord-[0-9a-f]{24}$/.test(id)) return bad('order: ord-<24 hex>')
  const lang = input?.lang === 'en' ? 'en' : 'ru'
  const done = await settleOrder(id, { install: true, lang })
  const words = { say: done.say, panel: done.panel }
  if (done.missing) return { status: 404, body: { error: 'not_found', reason: 'the core does not know this order', ...human(words) } }
  if (done.paid) return { status: 200, body: { state: 'paid', order: id, items: done.items, install: done.install, ...human(words) } }
  // Step 8: an open order keeps the cart waiting — the payer may still pay; only a replaced or expired one unlocks it (the order kept).
  if (done.status === 'open' || done.status === 'unknown') return { status: 200, body: { state: 'awaiting-payer', order: id, ...human(words) } }
  const mine = (await R().orders()).find((x) => x.order_id === id)
  if (mine) await R().putOrder({ ...mine, state: 'unpaid', updated_at: now() })
  return { status: 200, body: { state: 'unpaid', order: id, ...human(words) } }
}

/** Step 9 (K6): the person came back from Stripe to «Купленные?order=<id>». One question to the core about that order: paid → the
 *  purchases are settled here WITHOUT starting an install — the core closes the payer's window and starts the install itself, the page
 *  then shows its progress; not yet → the core's sentence and «Проверить оплату». An order that is no longer open unlocks the cart. */
export async function arrive(input, caller) {
  const no = personOnly(caller); if (no) return no
  const id = text(input?.order, 40)
  if (!id || !/^ord-[0-9a-f]{24}$/.test(id)) return bad('order: ord-<24 hex>')
  const lang = input?.lang === 'en' ? 'en' : 'ru'
  const done = await settleOrder(id, { install: false, lang })
  const words = { say: done.say, panel: done.panel }
  if (done.missing) return { status: 404, body: { error: 'not_found', reason: 'the core does not know this order', ...human(words) } }
  if (done.paid) return { status: 200, body: { state: 'paid', order: id, items: done.items, ...human(words) } }
  if (done.status === 'open' || done.status === 'unknown') {
    const mine = (await R().orders()).find((x) => x.order_id === id)
    return { status: 200, body: { state: 'awaiting-payer', order: id, ...human(words), ...(mine ? winOf(mine.win) : {}), ...(words.say ? { say: words.say } : {}) } }
  }
  const mine = (await R().orders()).find((x) => x.order_id === id)
  if (mine) await R().putOrder({ ...mine, state: 'unpaid', updated_at: now() })
  return { status: 200, body: { state: 'unpaid', order: id, ...human(words) } }
}

/** After a reload both pages read the core's orders (never the browser's memory): a paid order whose items are not in «Купленные»
 *  is settled there — without starting an install the person did not press. Once per read of a page; a silent core changes nothing. */
async function reconcile() {
  const a = await core.orders?.().catch(() => null)
  if (!a?.ok || !Array.isArray(a.orders)) return
  const have = await R().purchases()
  for (const o of a.orders) {
    if (!o?.paid || !o.order) continue
    const missing = (o.items ?? []).some((it) => it?.slug && !have.some((x) => x.slug === it.slug))
    const mine = (await R().orders()).find((x) => x.order_id === o.order)
    if (missing || (mine && mine.state !== 'paid')) await settleOrder(o.order, { install: false })
  }
}

// The install state is kept per purchase; `install_reason` holds the core's detail — the reason of a failure or the new element.
// Installed: the element and, when the core names it, its address — kept as one JSON line {id, address} (step 4-3).
const ADDRESS_KEYS = ['address', 'url', 'href', 'origin']
const addressOf = (...vs) => { for (const v of vs) for (const k of ADDRESS_KEYS) if (v && typeof v === 'object' && typeof v[k] === 'string') return v[k]; return null }
const detailOf = (a) => {
  if (a?.state !== 'installed') return a?.reason ?? (a?.removed ? `removed:${typeof a.removed === 'string' ? a.removed : textOf(a.removed)}` : null)
  const el = a.element
  const id = el == null ? null : typeof el === 'string' ? el : String(el.id ?? el.name ?? '')
  return id ? JSON.stringify({ id, address: addressOf(el, a) }) : null
}
const textOf = (v) => (v == null ? null : typeof v === 'string' ? v : String(v.id ?? v.name ?? JSON.stringify(v)))
/** The stored detail of an installed purchase → {id, address}; an older plain id is read as {id, address: null}. */
const elementOf = (state, reason) => {
  if (state !== 'installed' || !reason) return null
  try { const o = JSON.parse(reason); if (o && typeof o.id === 'string') return { id: o.id, address: o.address ?? null } } catch {}
  return { id: reason, address: null }
}

async function startInstall(orderId, slug, again) {
  const a = await core.install(orderId, slug, again)
  const state = a?.ok ? String(a.state ?? 'running') : 'failed'
  const detail = textOf(a?.ok ? detailOf(a) : a?.reason ?? 'no answer')
  const pu = (await R().purchases()).find((x) => x.slug === slug)
  if (pu) await R().putPurchase({ ...pu, install_state: state, install_reason: detail })
  return { state, detail }
}

export async function purchases(_input, caller) {
  const no = personOnly(caller); if (no) return no
  await reconcile()
  const list = await R().purchases()
  // Step 10 (K9): every purchase is asked of the core each time the page shows it — an installed element may have been deleted since
  // (the core's 888-2: none with `removed:<id>`). Never a remembered «установлен»: a silent core shows «unknown», the store keeps its row.
  for (const p of list) {
    const live = await core.installState(p.order_id, p.slug).catch(() => null)
    if (!live?.ok || !live.state) { p.install_state = 'unknown'; p.install_reason = null; continue }
    p.install_state = String(live.state); p.install_reason = textOf(detailOf(live))
    await R().putPurchase(p)
  }
  const rows = list.length ? await R().rows() : []
  return {
    status: 200,
    body: {
      purchases: list.map((p) => ({
        about: aboutOf(rows, p.slug),
        starter: p.slug, name: p.name, version: p.tag, author: p.author, page: p.page, time: p.at,
        order: p.order_id,
        install: p.install_state === 'installed'
          ? { state: 'installed', reason: null, element: elementOf('installed', p.install_reason) }
          : { state: p.install_state, reason: p.install_reason },
      })),
    },
  }
}

/** R-05: a bought starter installs again for free — the same order, no new payment. */
export async function reinstall(input, caller) {
  const no = personOnly(caller); if (no) return no
  const slug = text(input?.starter, 200)
  const p = slug && (await R().purchases()).find((x) => x.slug === slug)
  if (!p) return { status: 404, body: { error: 'not_found', reason: 'no such purchase' } }
  // `again` only once it was installed: a purchase whose first install failed, never ran or whose element was deleted (none) is sent
  // as {order, slug} — the core checks the order with the store and installs it again (K9).
  return { status: 200, body: { install: await startInstall(p.order_id, p.slug, p.install_state === 'installed') } }
}

// ── The summary for a Telegram remote (step 5): counts only, from this element's own data — no model, no call to the core or the store.
// The node (the core's «Пульт») gets the whole project; `?element=<id>` narrows to that element's tasks; a neighbour gets its own only.
const pagesOf = (lang, element) => ({
  recommendations: `/${lang}/admin/recommendations${element ? `?element=${encodeURIComponent(element)}` : ''}`,
  cart: `/${lang}/admin/cart`,
  bought: `/${lang}/admin/purchases`,
})

export async function summary(input, caller) {
  const own = caller?.kind === 'element' ? caller.id : null
  const asked = text(input?.element, 100)
  if (own && asked && asked !== own) return { status: 403, body: { error: 'not_yours', reason: 'an element sees its own counts only' } }
  const element = own ?? asked ?? null
  const lang = input?.lang === 'en' ? 'en' : 'ru'
  const rows = (await R().rows(element ? { element } : {})).filter((r) => ACTIVE.has(r.status))
  const waiting = rows.filter((r) => r.status === 'waiting').length
  if (element) {
    return { status: 200, body: { element, found: rows.length, waiting, inCart: rows.filter((r) => r.status === 'cart').length, pages: pagesOf(lang, element) } }
  }
  const lines = await R().cart()
  const total = lines.reduce((s, l) => s + Number(l.price_amount), 0)
  const bought = await R().purchases()
  return {
    status: 200,
    body: {
      waiting,
      cart: { lines: lines.length, total: { amount: total, currency: lines[0]?.price_currency ?? 'USD' } },
      bought: { all: bought.length, notInstalled: bought.filter((p) => p.install_state !== 'installed').length },
      pages: pagesOf(lang, null),
    },
  }
}
