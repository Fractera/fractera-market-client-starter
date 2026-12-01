"use client"
// @local — the reader of this client's cart for the badge (step 8, K1): it reads the cart on mount, on a page change and when an island
// says the cart changed (`cartChanged()`), never on a timer; hidden on «Корзина» itself. The look is the part `cart-badge`.
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { CartBadge } from "@/components/market/cart-badge"
import { CART_CHANGED, marketCall, type CartData } from "../_libs/market"
import type { CartBadgeWords } from "./cart-badge.i18n"

export function MarketCartBadge({ lang, words }: { lang: string; words: CartBadgeWords }) {
  const [count, setCount] = useState(0)
  const pathname = usePathname()
  const cartPath = `/${lang}/admin/cart`

  useEffect(() => {
    let alive = true
    const read = async () => {
      const a = await marketCall<CartData>(lang, { view: "cart" })
      if (alive) setCount(a.ok ? a.body.lines.length : 0)
    }
    void read()
    window.addEventListener(CART_CHANGED, read)
    return () => {
      alive = false
      window.removeEventListener(CART_CHANGED, read)
    }
  }, [lang, pathname])

  if (pathname === cartPath) return null
  return <CartBadge data-block="cbg1a" count={count} href={cartPath} label={words.open} />
}
