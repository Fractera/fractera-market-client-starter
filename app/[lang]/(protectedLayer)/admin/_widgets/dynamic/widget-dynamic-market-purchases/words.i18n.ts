// @local — the words of the widget «Купленные» (steps 3, 4-3); the server picks the language and passes them as a prop.
export type PurchasesWords = {
  version: string
  author: string
  got: string
  bought: string
  element: string
  install: string
  reinstall: string
  installing: string
  loading: string
  empty: string
  emptyHint: string
  unavailable: string
  state: Record<string, string>
  /** One line under a state that is not «installed» — in place of the core's own reason. */
  hint: Record<string, string>
  /** K9: the core says the installed element was deleted; {id} is its id. */
  removed: string
  installStarted: string
  /** Step 9: the return from Stripe to this page with `?order=…`. */
  arrival: {
    checking: string
    paidInstalling: string
    paidInstalled: string
    paidFailed: string
    waiting: string
    unpaid: string
    check: string
    payInStripe: string
  }
  failed: string
  notStarted: string
  columns: { n: string; starter: string; author: string; version: string; got: string; state: string; actions: string }
  notInstalled: string
  onlyFractera: string
}

const en: PurchasesWords = {
  version: "version",
  author: "author",
  got: "bought",
  bought: "Bought",
  element: "element",
  install: "Install",
  reinstall: "Install again",
  removed: "Its element {id} was deleted.",
  installing: "Installing…",
  loading: "Loading what was bought…",
  empty: "Nothing bought yet",
  emptyHint: "A starter appears here only after the core of the project confirms it was bought.",
  unavailable: "The list did not load. The page itself works — try again later.",
  state: { none: "Not installed", running: "Installing", started: "Installing", installing: "Installing", installed: "Installed", done: "Installed", failed: "Install failed", unknown: "Unknown" },
  hint: {
    none: "Bought, not installed — press «Install again», no new payment.",
    unknown: "The core did not answer about this install. Open the page again in a minute.",
    running: "The core is installing it — this page updates by itself.",
    started: "The core is installing it — this page updates by itself.",
    installing: "The core is installing it — this page updates by itself.",
    failed: "The core could not install it. Press «Install» to try again — no new payment.",
  },
  installStarted: "The core started the install — no new payment. This page follows it.",
  arrival: {
    checking: "Checking the payment of your order…",
    paidInstalling: "The payment arrived. The starter is being installed — this page follows it.",
    paidInstalled: "The payment arrived and the starter is installed.",
    paidFailed: "The payment arrived, but the install failed. Press «Install» on its row — no new payment.",
    waiting: "The payment has not arrived yet.",
    unpaid: "This order was not paid. The cart is open again.",
    check: "Check the payment",
    payInStripe: "Pay in Stripe",
  },
  failed: "It did not work:",
  notStarted: "The install did not start. Try again in a minute.",
  columns: { n: "No.", starter: "Starter", author: "Author", version: "Version", got: "Bought", state: "State", actions: "Actions" },
  notInstalled: "Not installed",
  onlyFractera: "By Fractera",
}

const ru: PurchasesWords = {
  version: "версия",
  author: "автор",
  got: "куплен",
  bought: "Куплен",
  element: "элемент",
  install: "Установить",
  reinstall: "Установить ещё раз",
  removed: "Его элемент {id} удалён.",
  installing: "Устанавливается…",
  loading: "Загружаю купленные…",
  empty: "Купленных пока нет",
  emptyHint: "Стартер появится здесь только после того, как ядро проекта подтвердит покупку.",
  unavailable: "Список не загрузился. Сама страница работает — попробуйте позже.",
  state: { none: "Не установлен", running: "Устанавливается", started: "Устанавливается", installing: "Устанавливается", installed: "Установлен", done: "Установлен", failed: "Установка не удалась", unknown: "Неизвестно" },
  hint: {
    none: "Куплен, но не установлен — нажмите «Установить ещё раз», без новой оплаты.",
    unknown: "Ядро не ответило об этой установке. Откройте страницу ещё раз через минуту.",
    running: "Ядро устанавливает стартер — страница обновится сама.",
    started: "Ядро устанавливает стартер — страница обновится сама.",
    installing: "Ядро устанавливает стартер — страница обновится сама.",
    failed: "Ядро не смогло установить стартер. Нажмите «Установить», чтобы попробовать снова, — без новой оплаты.",
  },
  installStarted: "Ядро начало установку — без новой оплаты. Страница следит за ней сама.",
  arrival: {
    checking: "Проверяю оплату вашего заказа…",
    paidInstalling: "Оплата пришла. Стартер устанавливается — страница следит за этим сама.",
    paidInstalled: "Оплата пришла, стартер установлен.",
    paidFailed: "Оплата пришла, но установка не удалась. Нажмите «Установить» в его строке — без новой оплаты.",
    waiting: "Оплата пока не пришла.",
    unpaid: "Этот заказ не оплачен. Корзина снова открыта.",
    check: "Проверить оплату",
    payInStripe: "Оплатить в Stripe",
  },
  failed: "Не получилось:",
  notStarted: "Установка не началась. Попробуйте ещё раз через минуту.",
  columns: { n: "№", starter: "Стартер", author: "Автор", version: "Версия", got: "Куплен", state: "Состояние", actions: "Действия" },
  notInstalled: "Не установленные",
  onlyFractera: "От Fractera",
}

export const purchasesWords = (lang: string): PurchasesWords => (lang === "ru" ? ru : en)
