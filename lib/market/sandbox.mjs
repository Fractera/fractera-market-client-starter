// @local — the sandbox of the marketplace client for proofs with the eyes (step 8): `next dev` with MARKET_SANDBOX=1 keeps every row in
// memory and answers the core's doors from here, so «В корзину» and «Оплатить» can be clicked and seen with no real cart, no order in
// the core and no store. Never in production: a production build has NODE_ENV=production and this returns null.
//   MARKET_SANDBOX_PAY = awaiting (default) · pending (the core gave no known state — round 1 of Roma's test) · refused (the core said no)
//   MARKET_SANDBOX_HELD = 1 — the core holds a paid order for one of the two sandbox starters
//   MARKET_SANDBOX_PAID = 1 — the order of «Оплатить» is paid (the return from Stripe), its install runs and then finishes
//   MARKET_SANDBOX_REMOVED = 1 — the core says its installed element was deleted: none with removed:<id> (step 10, K9)
import { memoryRepo } from './repo.mjs'

const PANEL = 'http://localhost:24680/ru'
const ORDER = 'ord-0000000000000000000000ff'
// The example of the core's task 881-4: the author's own public page, used exactly as the store gives it.
const ITEMS = [
  {
    slug: 'fractera-exa-search-starter', name: 'Exa Search Starter', kind: 'starter',
    page: 'https://a7v66.throughsongs.com/ru',
    author: { name: 'Fractera' }, description: 'Search the web by meaning with Exa (sandbox row).',
    price: { amount: 1, currency: 'USD', per: 'once' },
    whyFits: { why: 'A sandbox row for the proof of step 8.', usefulness: 0.8 }, validation: { tag: 'v1.0.0', report: null },
  },
  {
    slug: 'sandbox-held-starter', name: 'Held Starter', kind: 'starter', page: null,
    author: { name: 'Fractera' }, description: 'A starter this project already bought (sandbox row).',
    price: { amount: 2, currency: 'USD', per: 'once' },
    whyFits: { why: 'A sandbox row: paid in the core before this page was opened.', usefulness: 0.6 }, validation: { tag: 'v1.0.0', report: null },
  },
]
// MARKET_SANDBOX_HELD=1: the core holds one paid order for «Held Starter», paid while nobody had the page open (Roma, Telegram 2545).
const HELD = [{ slug: 'sandbox-held-starter', name: 'Held Starter', tag: 'v1.0.0' }]
const HELD_ORDER = 'ord-0000000000000000000000ee'
// Step 9: a made-up TEST address in the shape of Stripe's checkout link; nothing behind it is opened by the proofs.
const CHECKOUT = 'https://checkout.stripe.com/c/pay/cs_test_sandbox'

export function sandbox(env = process.env) {
  if (env.MARKET_SANDBOX !== '1' || env.NODE_ENV === 'production') return null
  const pay = env.MARKET_SANDBOX_PAY || 'awaiting'
  const held = env.MARKET_SANDBOX_HELD === '1'
  const paidOrder = env.MARKET_SANDBOX_PAID === '1'
  const removed = env.MARKET_SANDBOX_REMOVED === '1'
  let reads = 0
  const say = {
    awaiting: 'Окно оплаты открыто внизу панели проекта; ссылка на оплату пришла и в Telegram.',
    notYet: 'Оплата по этому заказу ещё не пришла. Если вы уже заплатили, проверьте через минуту.',
    refused: 'Магазин сейчас не отвечает. Попробуйте ещё раз через минуту.',
  }
  return {
    repo: memoryRepo(),
    search: async () => ({ v: 2, mode: 'fractera', items: ITEMS }),
    core: {
      purchase: async () =>
        pay === 'refused' ? { ok: false, status: 502, reason: 'store 502 (sandbox)', say: say.refused, panel: PANEL }
        : pay === 'pending' ? { ok: true, state: 'pending' }
        : { ok: true, state: 'awaiting-payer', order: ORDER, total: { amount: 1, currency: 'USD' }, window: 'w-sandbox', say: say.awaiting, panel: PANEL, checkoutUrl: CHECKOUT },
      order: async (id) =>
        id === HELD_ORDER ? { ok: true, order: id, paid: true, status: 'paid', items: HELD }
        : id === ORDER && paidOrder ? { ok: true, order: id, paid: true, status: 'paid', items: [{ slug: ITEMS[0].slug, name: ITEMS[0].name, tag: 'v1.0.0' }], say: 'Оплата пришла, стартер устанавливается.' }
        : { ok: true, order: id, paid: false, status: 'open', items: [], say: say.notYet, panel: PANEL },
      orders: async () => ({ ok: true, orders: held ? [{ order: HELD_ORDER, paid: true, items: HELD }] : [] }),
      install: async () => ({ ok: true, state: 'running' }),
      // A paid sandbox order's install runs for a few reads of the page, then the element is born.
      installState: async () => (removed ? { ok: true, state: 'none', removed: 'exa-search' } : paidOrder ? (++reads < 4 ? { ok: true, state: 'running' } : { ok: true, state: 'installed', element: { id: 'exa-search', address: 'https://exa-search.example.org' } }) : { ok: true, state: 'none' }),
    },
  }
}
