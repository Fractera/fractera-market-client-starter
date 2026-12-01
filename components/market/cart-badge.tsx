// @part cart-badge — a round button fixed bottom-right with a count, the way to the cart from every page (market step 8, K1; Roma,
// Telegram 2512: «что-то похожее на наш индикатор … в правом нижнем углу … место красного цвета использовал бы голубой»). The colour
// is the `primary` token (blue in this element's design), never a literal. It draws only what it is given; the reader of the cart is
// the page's own wrapper. A soft navigation (next/link).
import { ShoppingCart } from "lucide-react"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function CartBadge({ count, href, label, ...props }: { count: number; href: string; label: string } & React.ComponentProps<"a">) {
  if (count < 1) return null
  return (
    <Link
      {...props}
      href={href}
      aria-label={`${label}: ${count}`}
      className={cn(
        buttonVariants({ variant: "default" }),
        "fixed right-4 bottom-4 z-40 h-14 min-w-14 gap-1.5 rounded-full px-4 shadow-lg transition-transform active:scale-[0.97] sm:right-6 sm:bottom-6",
      )}
    >
      <ShoppingCart data-icon="inline-start" aria-hidden className="size-5" />
      <span className="text-base font-semibold tabular-nums">{count}</span>
    </Link>
  )
}
