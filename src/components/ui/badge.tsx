import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const badgeVariants = cva(
  "group/badge inline-flex h-[22px] w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-[6px] border border-transparent px-2 py-0.5 text-[12px] font-medium whitespace-nowrap transition-all focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive:
          "bg-destructive/10 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:focus-visible:ring-destructive/40 [a]:hover:bg-destructive/20",
        outline:
          "border-line bg-surface text-ink-2 shadow-xs [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost:
          "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        link: "text-primary underline-offset-4 hover:underline",
        success: "border-success/15 bg-success-tint text-success",
        warning: "border-warning/15 bg-warning-tint text-warning",
        danger: "border-danger/15 bg-danger-tint text-danger",
        info: "border-info/15 bg-info-tint text-info",
        neutral: "border-neutral/15 bg-neutral-tint text-neutral",
        brand: "border-brand/20 bg-brand-tint text-brand-ink",
        "real-estate": "border-current/15 bg-dept-real-estate-tint text-dept-real-estate",
        events: "border-current/15 bg-dept-events-tint text-dept-events",
        ecommerce: "border-current/15 bg-dept-ecommerce-tint text-dept-ecommerce",
        finance: "border-current/15 bg-dept-finance-tint text-dept-finance",
        admin: "border-current/15 bg-dept-admin-tint text-dept-admin",
        tax: "border-current/15 bg-dept-tax-tint text-dept-tax",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
