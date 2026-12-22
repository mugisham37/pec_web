import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"
import { Loader2Icon } from "lucide-react"

/*
 * Reference look: 1px darker edge, vertical gradient fill, 1px inner top highlight,
 * soft layered shadow (orange glow on primary). Press = 1px down + darker fill.
 */
const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center rounded-control border text-sm font-medium whitespace-nowrap transition-[background,box-shadow,border-color,color,transform] duration-150 outline-none select-none focus-visible:ring-3 focus-visible:ring-brand-ring active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-danger aria-invalid:ring-3 aria-invalid:ring-danger/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-brand-pressed/70 bg-[linear-gradient(180deg,var(--brand-top),var(--brand))] text-white shadow-glow inset-shadow-[0_1px_0_rgb(255_255_255/0.28)] hover:bg-[linear-gradient(180deg,var(--brand),var(--brand-hover))] active:bg-brand-pressed disabled:border-transparent disabled:bg-brand-disabled disabled:bg-none disabled:opacity-100 disabled:shadow-none",
        outline:
          "border-line bg-[linear-gradient(180deg,#fff,var(--subtle))] text-ink shadow-button inset-shadow-[0_1px_0_#fff] hover:border-line-strong hover:bg-subtle active:bg-sunken aria-expanded:border-line-strong aria-expanded:bg-subtle",
        secondary:
          "border-transparent bg-sunken text-ink hover:bg-divider active:bg-line aria-expanded:bg-divider",
        ghost:
          "border-transparent text-ink-3 hover:bg-ink/5 hover:text-ink active:bg-ink/8 aria-expanded:bg-ink/5 aria-expanded:text-ink",
        danger:
          "border-[#9f1239]/70 bg-[linear-gradient(180deg,#e11d48,var(--danger))] text-white shadow-[0_1px_2px_rgb(190_18_60/0.3),0_4px_12px_rgb(225_29_72/0.22)] inset-shadow-[0_1px_0_rgb(255_255_255/0.25)] hover:bg-[linear-gradient(180deg,var(--danger),#9f1239)] focus-visible:ring-danger/25",
        destructive:
          "border-danger/25 bg-surface text-danger shadow-button hover:border-danger/40 hover:bg-danger-soft focus-visible:ring-danger/20",
        link: "h-auto! border-transparent px-0! text-brand-ink underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-9 gap-2 px-3.5 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        xs: "h-6 gap-1 rounded-[6px] px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3 text-[13px] [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10 gap-2 px-4 text-[15px]",
        icon: "size-9",
        "icon-xs": "size-6 rounded-[6px] [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** Shows a spinner, keeps the width, and blocks clicks. */
    loading?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {/* Slot needs exactly one child, so asChild never gets the spinner. */}
      {asChild ? children : (
        <>
          {loading ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          {children}
        </>
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
