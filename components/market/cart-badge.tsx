// @part cart-badge — the cart's beacon: the panel's orange person-ask beacon in blue (market step 8, K1; reshaped in step 10, K7 —
// Roma, R2-15: «кнопка должна быть круглая ровная … ровно на той же позиции на которой находится оранжевая метка … количество товаров
// … расположенные на окружности»). The same box as the beacon — fixed right 16 / bottom 64, a 56×56 circle with a 4px rim — the token
// `primary` in place of `warning`, a cart icon in place of «!», the count in a Badge on the rim, no ping ring (a cart waits for nothing).
// `raised` stands it one place up (bottom 128) while a person-ask beacon of this page shows. A soft navigation (next/link).
import { ShoppingCart } from "lucide-react"
import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function CartBadge({
  count,
  href,
  label,
  raised = false,
  ...props
}: { count: number; href: string; label: string; raised?: boolean } & React.ComponentProps<"div">) {
  if (count < 1) return null
  return (
    <div {...props} className={cn("fixed right-4 z-50", raised ? "bottom-32" : "bottom-16")}>
      <Link
        data-block="cbg2b"
        href={href}
        aria-label={`${label}: ${count}`}
        className={cn(
          buttonVariants({ variant: "bare", size: "bare" }),
          "relative grid size-14 place-items-center rounded-full border-4 border-primary bg-background text-primary shadow-lg transition-transform active:scale-95",
        )}
      >
        <ShoppingCart aria-hidden className="size-6" />
        <Badge className="absolute -top-1 -right-1 min-w-5 border-2 border-background px-1 tabular-nums">{count}</Badge>
      </Link>
    </div>
  )
}
