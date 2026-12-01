// @local — the words of the cart badge (step 8, K1); the branch layout picks the language and passes them as a prop.
export type CartBadgeWords = { open: string }
export const cartBadgeWords = (lang: string): CartBadgeWords => (lang === "ru" ? { open: "Открыть корзину" } : { open: "Open the cart" })
