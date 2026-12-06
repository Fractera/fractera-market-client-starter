// Samples of the marketplace doors (`npm run test:recommend`): the stage 0 «ready» on a memory repo and the stub store. Exit 1 on a miss.
import { handle } from './recommend.mjs'
import { handle as choice } from '../choice/choice.mjs'
import { handle as cart } from '../cart/cart.mjs'
import { handle as history } from '../history/history.mjs'
import { handle as list } from '../recommendations/recommendations.mjs'
import { use, checkout, purchases, reinstall, confirmPayment, cart as cartOf, recommendations as recommendationsOf, arrive, purchasesReturnUrl } from '../../../lib/market/market.mjs'
import { memoryRepo } from '../../../lib/market/repo.mjs'
import { stubSearch as search, install as coreInstall, installState as coreInstallState, purchase as corePurchase } from '../../../lib/market/store.mjs'

const sent = []
const calls = []
const fakeCore = {
  purchase: async (slugs) => { calls.push(['purchase', slugs]); return { ok: true, state: 'paid', order: 'ord-000000000000000000000001', items: slugs.map((s) => ({ slug: s, name: s, tag: 'v0.1.0' })) } },
  order: async (id) => { calls.push(['order', id]); return { ok: true, order: id, paid: true, items: [{ slug: 'fractera-test-post-starter', name: 'Тестовый пост', tag: 'v0.1.0' }] } },
  install: async (id, slug, again) => { calls.push(['install', id, slug, again]); return { ok: true, state: 'running' } },
  installState: async (id, slug) => { calls.push(['state', id, slug]); return { ok: true, state: 'installed', element: { id: 'test-post', address: 'https://test-post.example.org' } } },
}
use({ repo: memoryRepo(), search: async (e) => { sent.push(e); return search(e) }, core: fakeCore })
const node = { kind: 'node' }
let failures = 0
const check = (label, ok, got) => { if (!ok) failures++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : `\n     got ${JSON.stringify(got)}`}`) }

const r0 = await handle({ task: '' }, node)
check('empty task is refused', r0.status === 400, r0)
const r1 = await handle({ element: 'blog', task: 'публиковать посты', lang: 'ru' }, node)
check('first search: two rows, waiting', r1.status === 200 && r1.body.rows.length === 2 && r1.body.rows.every((r) => r.status === 'waiting'), r1)
check('R-04: says «рекомендовано, ждёт решения человека», no «куплено»', r1.body.says === 'рекомендовано, ждёт решения человека' && !JSON.stringify(r1.body).includes('куплено'), r1.body)
check('first search sent an empty history', sent[0].v === 2 && sent[0].request === 'публиковать посты' && sent[0].history.length === 0, sent[0])

const img = r1.body.rows.find((r) => r.name === 'Тестовая картинка')
const post = r1.body.rows.find((r) => r.name === 'Тестовый пост')
const d = await choice({ row: img.id, action: 'delete' }, node)
check('delete → deleted', d.status === 200 && d.body.row.status === 'deleted', d)

const r2 = await handle({ element: 'blog', task: 'публиковать посты' }, node)
check('second search carries the first one’s history', sent[1].history.some((h) => h.starter === 'fractera-test-image-starter' && h.action === 'rejected'), sent[1])
check('the deleted starter does not come back', r2.body.rows.length === 1 && r2.body.rows[0].name === 'Тестовый пост' && r2.body.added === 0, r2.body)

await choice({ row: post.id, action: 'cart' }, node)
const c2 = await cart({ action: 'add', starter: 'fractera-test-post-starter' }, node)
check('«cart» twice → one line, total = sum', c2.status === 200 && c2.body.lines.length === 1 && c2.body.total.amount === 0, c2)

const n1 = await choice({ row: post.id, action: 'keep' }, { kind: 'element', id: 'blog' })
check('a neighbour cannot choose for the person', n1.status === 403, n1)
const own = await list({}, { kind: 'element', id: 'other' })
check('a neighbour sees only its own rows', own.status === 200 && own.body.tasks.length === 0, own)
const h = await history({ task: 'публиковать посты' }, node)
check('history: rejected + kept', h.body.history.length === 2, h)
const cl = await cart({ action: 'clear' }, node)
check('clear empties the cart', cl.body.lines.length === 0, cl)
const after = await list({ task: 'публиковать посты' }, node)
check('after clear the row is «kept», not «cart»', after.body.tasks[0].rows[0].status === 'kept', after.body)

// The free path (3-4b): the cart → purchase → order → install; «bought» only after the core says paid.
const k8none = await cartOf({}, node)
check('K8 negative: an empty cart with no paid order carries no «paid»', k8none.body.lines.length === 0 && !k8none.body.paid, k8none.body)
await cart({ action: 'add', starter: 'fractera-test-post-starter' }, node)
const nc = await checkout({}, node)
check('no consent ticked → 400, nothing sent to the core', nc.status === 400 && nc.body.error === 'consent_required' && !calls.some((c) => c[0] === 'purchase'), nc)
const g = await checkout({ consent: true }, node)
check('a free cart → paid, installed, order kept', g.status === 200 && g.body.state === 'paid' && calls.map((c) => c[0]).join() === 'purchase,order,install', { g, calls })
const k8 = await cartOf({}, node)
check('K8: the cart emptied by a paid order carries that order for «Перейти в Купленные»', k8.body.lines.length === 0 && k8.body.paid?.order === g.body.orders[0], k8.body)
const pu = await purchases({}, node)
check('install sent the order and the starter, not «again»', calls.find((c) => c[0] === 'install')?.slice(1).join() === 'ord-000000000000000000000001,fractera-test-post-starter,false', calls)
check('«Купленные» shows it with its version; a running install is asked once and settles «installed» with its element and address', pu.body.purchases.length === 1 && pu.body.purchases[0].version === 'v0.1.0' && pu.body.purchases[0].install.state === 'installed' && pu.body.purchases[0].install.element?.id === 'test-post' && pu.body.purchases[0].install.element?.address === 'https://test-post.example.org', pu.body)
const again = await cart({ action: 'add', starter: 'fractera-test-post-starter' }, node)
check('a bought starter does not go to the cart again', again.status === 404 || again.status === 409, again)
const ri = await reinstall({ starter: 'fractera-test-post-starter' }, node) // installed before → again: true
check('install again: no purchase, same order, again: true', ri.status === 200 && calls.at(-1).join() === 'install,ord-000000000000000000000001,fractera-test-post-starter,true' && calls.filter((c) => c[0] === 'purchase').length === 1, calls)
// The core answers «already-ordered» for a starter this project ordered before: the old order is taken, no second payment.
const r3 = await handle({ element: 'blog', task: 'картинка' }, node)
const imgRow = r3.body.rows.find((r) => r.name === 'Тестовая картинка')
await choice({ row: imgRow.id, action: 'cart' }, node)
fakeCore.purchase = async (slugs) => { calls.push(['purchase', slugs]); return { ok: true, state: 'already-ordered', items: slugs.map((s) => ({ slug: s, order: 'ord-000000000000000000000002' })) } }
fakeCore.order = async (id) => { calls.push(['order', id]); return { ok: true, order: id, paid: true, items: [{ slug: 'fractera-test-image-starter', name: 'Тестовая картинка', tag: 'v0.1.0' }] } }
const ao = await checkout({ consent: true }, node)
const pu2 = await purchases({}, node)
check('«already-ordered» → the old order is recorded and installed', ao.status === 200 && ao.body.orders[0] === 'ord-000000000000000000000002' && pu2.body.purchases.length === 2 && calls.some((c) => c.join() === 'install,ord-000000000000000000000002,fractera-test-image-starter,false'), { ao, calls })
fakeCore.install = async (id, slug, again) => { calls.push(['install', id, slug, again]); return { ok: false, reason: 'the starter is not in this order' } }
await reinstall({ starter: 'fractera-test-post-starter' }, node)
fakeCore.install = async (id, slug, again) => { calls.push(['install', id, slug, again]); return { ok: true, state: 'running' } }
await reinstall({ starter: 'fractera-test-post-starter' }, node)
check('after a failed install the button sends a first install (no «again»)', calls.at(-1).join() === 'install,ord-000000000000000000000001,fractera-test-post-starter,false', calls.at(-1))
fakeCore.install = async () => ({ ok: false, reason: 'this order is already installed here: mpso1' })
await reinstall({ starter: 'fractera-test-post-starter' }, node) // stored as «failed» with the core's English reason
fakeCore.installState = async (id, slug) => { calls.push(['state', id, slug]); return { ok: true, state: 'installed', element: 'mpso1' } }
const pu3 = await purchases({}, node)
const was = pu3.body.purchases.find((x) => x.starter === 'fractera-test-post-starter')
check('a failed purchase is asked again on read and turns «installed» with its element', was.install.state === 'installed' && was.install.element?.id === 'mpso1' && was.install.reason === null && calls.at(-1).join() === 'state,ord-000000000000000000000001,fractera-test-post-starter', was)
// K9 (core 888-2): every purchase is asked each time the page shows it — an installed one too; none with removed:<id> → «не установлен»,
// and «Установить ещё раз» sends {order, slug} without «again»; a silent core is never shown as «установлен».
{
  const before = calls.length
  const keepInstall = fakeCore.install
  fakeCore.install = async (id, slug, again) => { calls.push(['install', id, slug, again]); return { ok: true, state: 'running' } }
  fakeCore.installState = async (id, slug) => { calls.push(['state', id, slug]); return { ok: true, state: 'none', removed: 'test-post' } }
  const pk = await purchases({}, node)
  const asked = calls.slice(before).filter((c) => c[0] === 'state').length
  check('K9: every purchase, installed ones too, is asked of the core', asked === pk.body.purchases.length && asked > 0, { asked, n: pk.body.purchases.length })
  const gone = pk.body.purchases[0]
  check('K9: none with removed → «none» and the reason removed:<id>', gone.install.state === 'none' && gone.install.reason === 'removed:test-post', gone.install)
  await reinstall({ starter: gone.starter }, node)
  check('K9: «Установить ещё раз» after none sends {order, slug}, no «again»', calls.at(-1)[0] === 'install' && calls.at(-1)[3] === false, calls.at(-1))
  const keep = fakeCore.installState
  fakeCore.installState = async () => { throw new Error('down') }
  const silent = await purchases({}, node)
  check('K9: a silent core → «unknown», never a remembered «installed»', silent.body.purchases.every((x) => x.install.state === 'unknown'), silent.body.purchases.map((x) => x.install))
  fakeCore.installState = keep
  fakeCore.install = keepInstall
}
// 888-1: the page shows «Его элемент удалён» — a person reads names, never the removed element's id.
{
  const { readFileSync } = await import('node:fs')
  const dir = new URL('../../[lang]/(protectedLayer)/admin/_widgets/dynamic/widget-dynamic-market-purchases/', import.meta.url)
  const words = readFileSync(new URL('words.i18n.ts', dir), 'utf8')
  const view = readFileSync(new URL('view.client.tsx', dir), 'utf8')
  const lines = words.split('\n').filter((l) => /^\s*removed:/.test(l))
  check('888-1: «removed» words carry no {id} in any language', lines.length >= 2 && lines.every((l) => !l.includes('{id}')) && lines.some((l) => l.includes('"Его элемент удалён."')), lines)
  check('888-1: the view never puts the removed id on the page', !/removed:"?\.length|reason\.slice\("removed:"/.test(view) && !view.includes('words.removed.replace'), 'view')
}

fakeCore.install = async (id, slug, again) => { calls.push(['install', id, slug, again]); return { ok: true, state: 'running' } }
const empty = await checkout({ consent: true }, node)
check('an empty cart is refused', empty.status === 400, empty)
// Step 6 — a priced cart: the core opens the payer's window, the cart waits locked, nothing installed; the payer's «Готово» → the check.
{
  const paidRepo = memoryRepo()
  await paidRepo.addCart({ slug: 'paid-starter', name: 'Paid', price_amount: 1, price_currency: 'USD', added_at: '' })
  const ORD = 'ord-0000000000000000000000aa'
  let paid = false
  let status = 'open'
  const SAY = 'Окно оплаты ждёт вас внизу панели проекта.'
  const PANEL = 'https://core.example/ru'
  const coreOrders = []
  const pc = []
  use({ repo: paidRepo, core: {
    purchase: async (slugs, lang) => { pc.push(['purchase', slugs, lang]); coreOrders.unshift({ order: ORD, at: '', paid: false, total: { amount: 1, currency: 'USD' }, items: [{ slug: 'paid-starter', name: 'Paid', tag: 'v1.0.0' }], by: 'market' }); return { ok: true, state: 'awaiting-payer', order: ORD, items: [{ slug: 'paid-starter', name: 'Paid', tag: 'v1.0.0' }], total: { amount: 1, currency: 'USD' }, window: 'w-1', say: SAY, panel: PANEL } },
    order: async (id, lang) => { pc.push(['order', id, lang]); return id === ORD ? { ok: true, order: id, paid, status: paid ? 'paid' : status, items: [{ slug: 'paid-starter', name: 'Paid', tag: 'v1.0.0' }], say: paid ? 'Оплата пришла.' : SAY, panel: PANEL } : { ok: false, status: 404, reason: 'unknown order', say: 'Такого заказа нет.' } },
    orders: async () => ({ ok: true, orders: coreOrders.map((o) => ({ ...o, paid })) }),
    install: async (id, slug, again) => { pc.push(['install', id, slug, again]); return { ok: true, state: 'running' } },
    installState: async () => ({ ok: true, state: 'running' }),
  } })
  const aw = await checkout({ consent: true, lang: 'ru' }, node)
  check('a priced cart → awaiting-payer with the order and the total; nothing installed', aw.status === 202 && aw.body.state === 'awaiting-payer' && aw.body.order === ORD && aw.body.total.amount === 1 && !pc.some((c) => c[0] === 'install'), { aw, pc })
  check('K2: the purchase answer carries the core\'s say and panel', aw.body.say === SAY && aw.body.panel === PANEL, aw.body)
  const c1 = await cartOf({}, node)
  check('the cart reads «awaiting» with its lines locked', c1.body.awaiting?.order === ORD && c1.body.lines[0].locked === true, c1.body)
  check('K2: after a reload the waiting cart still has the say and the panel', c1.body.awaiting?.say === SAY && c1.body.awaiting?.panel === PANEL, c1.body.awaiting)
  const open = await confirmPayment({ order: ORD, lang: 'en' }, node)
  const c1b = await cartOf({}, node)
  check('K2: an open order keeps the cart waiting, the say comes back, the lang reaches the core', open.body.state === 'awaiting-payer' && open.body.say === SAY && c1b.body.awaiting?.order === ORD && pc.some((c) => c.join() === `order,${ORD},en`), { open, pc })
  status = 'expired'
  const rm = await cartOf({ action: 'remove', starter: 'paid-starter' }, node)
  check('a locked cart refuses a change', rm.status === 409, rm)
  const twice = await checkout({ consent: true }, node)
  check('no second purchase while the order waits', twice.status === 409 && pc.filter((c) => c[0] === 'purchase').length === 1, twice)
  const no = await confirmPayment({ order: ORD }, node)
  const c2 = await cartOf({}, node)
  check('the check, not paid → «unpaid», the cart unlocks, the line stays, the order kept', no.body.state === 'unpaid' && c2.body.awaiting === null && c2.body.unpaid?.order === ORD && c2.body.lines.length === 1 && !c2.body.lines[0].locked, { no, c2: c2.body })
  const bad = await confirmPayment({ order: 'nope' }, node)
  const unknown = await confirmPayment({ order: 'ord-0000000000000000000000bb' }, node)
  check('a bad order id → 400, an unknown one → 404', bad.status === 400 && unknown.status === 404, { bad, unknown })
  await checkout({ consent: true }, node) // the person pays again from the unlocked cart: the same order comes back
  status = 'open'
  paid = true
  const ok = await confirmPayment({ order: ORD }, node)
  const pu6 = await purchases({}, node)
  const c3 = await cartOf({}, node)
  check('the check, paid → «Купленные» with its version, the install started, the cart empty', ok.body.state === 'paid' && pu6.body.purchases.some((x) => x.starter === 'paid-starter' && x.version === 'v1.0.0') && pc.some((c) => c.join() === `install,${ORD},paid-starter,false`) && c3.body.lines.length === 0 && c3.body.awaiting === null, { ok, pu6: pu6.body, c3: c3.body })

  // After a reload: a paid order the page never settled (the payer paid, nobody pressed) is read from the core's orders.
  const freshRepo = memoryRepo()
  use({ repo: freshRepo })
  const pu7 = await purchases({}, node)
  check('a reload reads the core\'s orders: the paid order appears in «Купленные», no install started by itself', pu7.body.purchases.some((x) => x.starter === 'paid-starter') && pc.filter((c) => c[0] === 'install').length === 1, { pu7: pu7.body, pc })
}

// K2: a refusal of the core keeps its say and panel for the person; its reason stays for the logs only.
{
  const r = memoryRepo()
  use({ repo: r, core: { purchase: async () => ({ ok: false, status: 502, reason: 'store down', say: 'Магазин сейчас не отвечает, попробуйте через минуту.', panel: 'https://core.example/ru' }) } })
  await r.addCart({ slug: "s1", name: "S1", price_amount: 1, price_currency: "USD", added_at: "" })
  const lines = await r.cart()
  if (lines.length) {
    const f = await checkout({ consent: true }, node)
    check('K2: the core refused → 502 with its say and panel', f.status === 502 && f.body.say?.startsWith('Магазин') && f.body.panel === 'https://core.example/ru', f)
  } else check('K2: the refusal sample could not fill a cart (memoryRepo has no putCart)', false, Object.keys(r))
}

// Step 8 (Roma, Telegram 2545): a starter this project holds — paid in the core while nobody had the page open — is marked in the
// list, never offered as new; a never-bought one keeps no mark (the negative sample).
{
  const r = memoryRepo()
  const ORD = 'ord-0000000000000000000000cc'
  const row = (id, slug) => ({ id, task: 'held task', element: 'market', slug, name: slug, source: 'fractera', simulated: false, page: null, description: null,
    price_amount: 1, price_currency: 'USD', usefulness: 0.5, why: '{}', bought: false, status: 'waiting', created_at: '', updated_at: '', author: '', version: '', report: null })
  await r.putRow(row('r-held', 'held-starter'))
  await r.putRow(row('r-new', 'new-starter'))
  const items = [{ slug: 'held-starter', name: 'Held', tag: 'v1.0.0' }]
  use({ repo: r, core: {
    orders: async () => ({ ok: true, orders: [{ order: ORD, paid: true, items }] }),
    order: async (id) => ({ ok: true, order: id, paid: true, status: 'paid', items }),
    install: async () => ({ ok: true, state: 'running' }),
    installState: async () => ({ ok: true, state: 'none' }),
  } })
  const l1 = await recommendationsOf({}, { kind: 'architect' })
  const all1 = l1.body.tasks.flatMap((t) => t.rows)
  const held1 = all1.find((x) => x.starter === 'held-starter')
  const new1 = all1.find((x) => x.starter === 'new-starter')
  check('a starter paid in the core shows in the list marked bought, not installed yet', held1?.bought === true && held1.installed === false, all1)
  check('negative: a never-bought starter keeps no mark and stays waiting', new1?.bought === false && new1.status === 'waiting', new1)
  const pu = (await r.purchases()).find((x) => x.slug === 'held-starter')
  await r.putPurchase({ ...pu, install_state: 'installed', install_reason: '{"id":"held","address":null}' })
  const held2 = (await recommendationsOf({}, { kind: 'architect' })).body.tasks.flatMap((t) => t.rows).find((x) => x.starter === 'held-starter')
  check('once the core installed it, the row says installed', held2?.bought === true && held2.installed === true, held2)
}

// Step 9 (K6): the way to Stripe and back.
{
  check('returnUrl: https on the host the person came by → «Купленные» in their language', purchasesReturnUrl({ host: 'market.example.org', proto: 'https', lang: 'ru' }) === 'https://market.example.org/ru/admin/purchases')
  check('returnUrl: plain http (this computer) or a strange host → none', purchasesReturnUrl({ host: 'localhost:24697', proto: 'http', lang: 'ru' }) === null && purchasesReturnUrl({ host: 'a b', proto: 'https', lang: 'en' }) === null)
  const r = memoryRepo()
  await r.addCart({ slug: 'paid-starter', name: 'Paid', price_amount: 1, price_currency: 'USD', added_at: '' })
  const ORD = 'ord-0000000000000000000000dd'
  const seen = []
  let paid = false
  const items = [{ slug: 'paid-starter', name: 'Paid', tag: 'v1.0.0' }]
  use({ repo: r, core: {
    purchase: async (slugs, lang, returnUrl) => { seen.push(['purchase', returnUrl]); return { ok: true, state: 'awaiting-payer', order: ORD, total: { amount: 1, currency: 'USD' }, checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_1', say: 'Оплатите в Stripe.', panel: 'https://core.example/ru' } },
    order: async (id) => ({ ok: true, order: id, paid, status: paid ? 'paid' : 'open', items, say: paid ? 'Оплата пришла.' : 'Оплата ещё не пришла.' }),
    orders: async () => ({ ok: true, orders: [] }),
    install: async (id, slug) => { seen.push(['install', id, slug]); return { ok: true, state: 'running' } },
    installState: async () => ({ ok: true, state: 'running' }),
  } })
  const RET = 'https://market.example.org/ru/admin/purchases'
  const g = await checkout({ consent: true, lang: 'ru', returnUrl: RET }, node)
  check('«Оплатить» sends the returnUrl to the core', seen[0]?.[1] === RET, seen)
  check('the answer and the waiting cart carry the core\'s checkoutUrl', g.body.checkoutUrl === 'https://checkout.stripe.com/c/pay/cs_test_1' && (await cartOf({}, node)).body.awaiting?.checkoutUrl === g.body.checkoutUrl, g.body)
  const a1 = await arrive({ order: ORD, lang: 'ru' }, node)
  check('back from Stripe, not yet paid → the core\'s say, the order still waits, the Stripe link kept', a1.body.state === 'awaiting-payer' && a1.body.say === 'Оплата ещё не пришла.' && a1.body.checkoutUrl, a1.body)
  paid = true
  const a2 = await arrive({ order: ORD, lang: 'ru' }, node)
  const pu = await purchases({}, node)
  check('back from Stripe, paid → «Купленные» has it, the install is the core\'s (not started here)', a2.body.state === 'paid' && pu.body.purchases.some((x) => x.starter === 'paid-starter' && x.order === ORD) && !seen.some((s) => s[0] === 'install'), { a2: a2.body, seen })
  check('the install progress is read from the core', pu.body.purchases.find((x) => x.starter === 'paid-starter')?.install?.state === 'running', pu.body)
  const bad = await arrive({ order: 'nope' }, node)
  check('a bad order id on arrival → 400', bad.status === 400, bad)
}

// The exact wire body of the core's purchase door (862-15).
{
  const seen = []
  const realFetch = globalThis.fetch
  process.env.SETTINGS_SECRET = 'k'; process.env.ARCHITECT_URL = 'http://127.0.0.1:9'; delete process.env.NODE_DOMAIN_FILE
  globalThis.fetch = async (url, init = {}) => { seen.push({ url: String(url), method: init.method ?? 'GET', body: init.body ?? null }); return new Response('{"ok":true,"state":"awaiting-payer"}', { status: 200 }) }
  await corePurchase(['a-starter'], 'ru')
  await corePurchase(['a-starter'], 'ru', 'https://market.example.org/ru/admin/purchases')
  globalThis.fetch = realFetch
  check('wire: POST purchase {cart:[{slug}], consent, lang}', seen[0].method === 'POST' && seen[0].url.endsWith('/api/node/market/purchase') && seen[0].body === '{"cart":[{"slug":"a-starter"}],"consent":{"immediateDelivery":true,"noRefund":true},"lang":"ru"}', seen[0])
  check('wire (step 9): the body of «Оплатить» carries returnUrl', seen[1].body === '{"cart":[{"slug":"a-starter"}],"consent":{"immediateDelivery":true,"noRefund":true},"lang":"ru","returnUrl":"https://market.example.org/ru/admin/purchases"}', seen[1])
}

// The exact wire body of the core's install door (the core's contract, 2026-11-27).
{
  const seen = []
  const realFetch = globalThis.fetch
  process.env.SETTINGS_SECRET = 'k'; process.env.ARCHITECT_URL = 'http://127.0.0.1:9'; delete process.env.NODE_DOMAIN_FILE
  globalThis.fetch = async (url, init = {}) => { seen.push({ url: String(url), method: init.method ?? 'GET', body: init.body ?? null }); return new Response('{"ok":true,"state":"running"}', { status: 200 }) }
  await coreInstall('ord-9adb22acd9ead131be080c96', 'fractera-test-post-starter')
  await coreInstall('ord-9adb22acd9ead131be080c96', 'fractera-test-post-starter', true)
  await coreInstallState('ord-9adb22acd9ead131be080c96', 'fractera-test-post-starter')
  globalThis.fetch = realFetch
  check('wire: POST install {order, slug}', seen[0].method === 'POST' && seen[0].url.endsWith('/api/node/market/install') && seen[0].body === '{"order":"ord-9adb22acd9ead131be080c96","slug":"fractera-test-post-starter"}', seen[0])
  check('wire: «again» only for install again', seen[1].body === '{"order":"ord-9adb22acd9ead131be080c96","slug":"fractera-test-post-starter","again":true}', seen[1])
  check('wire: GET install?order=&slug=', seen[2].method === 'GET' && seen[2].url.endsWith('/api/node/market/install?order=ord-9adb22acd9ead131be080c96&slug=fractera-test-post-starter'), seen[2])
}

// Step 11 (core step 920-11, store standard v1.6 §2): per item `a2a: { supported, why }` kept with the row; absent or malformed → null.
{
  const item = (slug, extra) => ({ slug, name: slug, price: { amount: 0, currency: 'USD' }, whyFits: { usefulness: 0.5, why: 'w' }, ...extra })
  use({
    repo: memoryRepo(),
    search: async () => ({ v: 2, mode: 'fractera', items: [
      item('a2a-no', { a2a: { supported: false, why: 'the passport says network: none' } }),
      item('a2a-yes', { a2a: { supported: true, why: 'Lagrix card published' } }),
      item('a2a-absent'),
      item('a2a-bad-type', { a2a: { supported: 'yes', why: 'x' } }),
      item('a2a-bad-why', { a2a: { supported: true, why: '  ' } }),
      item('a2a-bad-shape', { a2a: 'supported' }),
    ] }),
    core: fakeCore,
  })
  const r = await handle({ element: 'blog', task: 'a2a rows', lang: 'ru' }, node)
  const l = await recommendationsOf({}, node)
  const rows = Object.fromEntries((l.body.tasks ?? l.body.groups ?? []).flatMap((g) => g.rows).map((x) => [x.starter, x]))
  check('a2a: six rows kept', r.status === 200 && Object.keys(rows).length === 6, { r, rows: Object.keys(rows) })
  check('a2a: supported:false with its why kept', JSON.stringify(rows['a2a-no']?.a2a) === '{"supported":false,"why":"the passport says network: none"}', rows['a2a-no'])
  check('a2a: supported:true kept', rows['a2a-yes']?.a2a?.supported === true, rows['a2a-yes'])
  check('a2a: absent → null (an older store)', rows['a2a-absent']?.a2a === null, rows['a2a-absent'])
  check('a2a: malformed → null, never a guess', ['a2a-bad-type', 'a2a-bad-why', 'a2a-bad-shape'].every((k) => rows[k]?.a2a === null), [rows['a2a-bad-type'], rows['a2a-bad-why'], rows['a2a-bad-shape']])

  // The words the pages draw: `_libs/market.ts` read with Node's type stripping (no build).
  const { spawnSync } = await import('node:child_process')
  const lib = new URL('../../[lang]/(protectedLayer)/admin/_libs/market.ts', import.meta.url).href
  const code = `const m = await import(${JSON.stringify(lib)}); const no = { supported: false, why: 'the passport says network: none' };
    console.log(JSON.stringify({ ru: m.starterRule('ru'), en: m.starterRule('en'), lru: m.a2aLine(no, 'ru'), len: m.a2aLine(no, 'en'),
      yes: m.a2aLine({ supported: true, why: 'w' }, 'en'), none: m.a2aLine(null, 'ru'), bad: m.a2aLine({ supported: 'x', why: 'w' }, 'ru') }))`
  const out = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', code], { encoding: 'utf8' })
  const w = JSON.parse(out.stdout || '{}')
  check('rule ru verbatim (v1.6 §1)', w.ru?.text === 'Стартер ставится в проект один раз и служит всем его элементам. За внешние сервисы каждый элемент платит сам, своим ключом, и видит только свою историю.' && w.ru?.title === 'Как стартер работает в проекте', w.ru ?? out.stderr)
  check('rule en verbatim (v1.6 §1)', w.en?.text === 'A starter is installed in the project once and serves all its elements. Each element pays for outside services itself, with its own key, and sees only its own history.', w.en ?? out.stderr)
  check('a2a line ru: не поддерживается — why', w.lru === 'Сеть a2a (Lagrix): не поддерживается — the passport says network: none', w.lru)
  check('a2a line en: not supported / supported', w.len === 'a2a network (Lagrix): not supported — the passport says network: none' && w.yes === 'a2a network (Lagrix): supported — w', [w.len, w.yes])
  check('a2a line: absent or malformed → no line', w.none === null && w.bad === null, [w.none, w.bad])
}

if (failures) { console.error(`===TEST_RECOMMEND_FAILED=== ${failures}`); process.exit(1) }
console.log('===TEST_RECOMMEND_OK===')
