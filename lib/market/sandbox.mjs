// @local — the sandbox of the marketplace client for proofs with the eyes (step 8): `next dev` with MARKET_SANDBOX=1 keeps every row in
// memory and answers the core's doors from here, so «В корзину» and «Оплатить» can be clicked and seen with no real cart, no order in
// the core and no store. Never in production: a production build has NODE_ENV=production and this returns null.
//   MARKET_SANDBOX_PAY = awaiting (default) · pending (the core gave no known state — round 1 of Roma's test) · refused (the core said no)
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
]

export function sandbox(env = process.env) {
  if (env.MARKET_SANDBOX !== '1' || env.NODE_ENV === 'production') return null
  const pay = env.MARKET_SANDBOX_PAY || 'awaiting'
  const say = {
    awaiting: 'Окно оплаты открыто внизу панели проекта; ссылка на оплату пришла и в Telegram.',
    refused: 'Магазин сейчас не отвечает. Попробуйте ещё раз через минуту.',
  }
  return {
    repo: memoryRepo(),
    search: async () => ({ v: 2, mode: 'fractera', items: ITEMS }),
    core: {
      purchase: async () =>
        pay === 'refused' ? { ok: false, status: 502, reason: 'store 502 (sandbox)', say: say.refused, panel: PANEL }
        : pay === 'pending' ? { ok: true, state: 'pending' }
        : { ok: true, state: 'awaiting-payer', order: ORDER, total: { amount: 1, currency: 'USD' }, window: 'w-sandbox', say: say.awaiting, panel: PANEL },
      order: async (id) => ({ ok: true, order: id, paid: false, status: 'open', items: [], say: say.awaiting, panel: PANEL }),
      orders: async () => ({ ok: true, orders: [] }),
      install: async () => ({ ok: true, state: 'running' }),
      installState: async () => ({ ok: true, state: 'none' }),
    },
  }
}
