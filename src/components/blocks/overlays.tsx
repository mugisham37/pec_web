"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { registerPanelGuard } from "@/lib/panel-guard";
import { cn } from "@/lib/utils";

const widths = {
  // data-[side=right] prefix: the Sheet's own data-[side=right]:sm:max-w-sm outranks a bare sm:max-w.
  sm: "sm:max-w-[480px] data-[side=right]:sm:max-w-[480px] data-[side=right]:w-full",
  md: "sm:max-w-[560px] data-[side=right]:sm:max-w-[560px] data-[side=right]:w-full",
  lg: "sm:max-w-[780px] data-[side=right]:sm:max-w-[780px] data-[side=right]:w-full",
};

type OverlayProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  /** Extra content beside the title (chips, ref). */
  headerExtra?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
};

/**
 * Right-side detail/edit panel (480 / 560 / 780). Header and footer stay put, the body scrolls.
 * Becomes a bottom sheet on phones, or a full-screen page with `fullPageOnMobile` (deep content).
 * Pair with `usePanelParam` so the open record lives in the URL and Back closes it.
 */
export function SidePanel({
  size = "md",
  fullPageOnMobile,
  dirty,
  ...p
}: OverlayProps & {
  size?: keyof typeof widths;
  fullPageOnMobile?: boolean;
  /** Unsaved form inside: closing or swapping the panel asks "Discard changes?" first. */
  dirty?: boolean;
}) {
  const mobile = useIsMobile();
  const [pending, setPending] = useState<() => void>();
  useEffect(() => {
    if (!p.open || !dirty) return;
    registerPanelGuard((go) => setPending(() => go));
    return () => registerPanelGuard(null);
  }, [p.open, dirty]);
  const onOpenChange = (o: boolean) =>
    o || !dirty ? p.onOpenChange(o) : setPending(() => () => p.onOpenChange(false));
  const discard = (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(o) => !o && setPending(undefined)}
      title="Discard changes?"
      description="Your edits in this panel haven't been saved."
      confirmLabel="Discard"
      danger
      onConfirm={() => {
        const go = pending;
        setPending(undefined);
        registerPanelGuard(null);
        go?.();
      }}
    />
  );
  if (mobile && !fullPageOnMobile) {
    return (
      <>
      {discard}
      <Drawer open={p.open} onOpenChange={onOpenChange}>
        <DrawerContent className="max-h-[92dvh]">
          <DrawerHeader className="text-left">
            <DrawerTitle>{p.title}</DrawerTitle>
            {p.description ? (
              <DrawerDescription>{p.description}</DrawerDescription>
            ) : null}
            {p.headerExtra}
          </DrawerHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
            {p.children}
          </div>
          {p.footer ? (
            <DrawerFooter className="border-t border-line">
              {p.footer}
            </DrawerFooter>
          ) : null}
        </DrawerContent>
      </Drawer>
      </>
    );
  }
  return (
    // Desktop: non-modal so the list beside it stays visible and clickable (no overlay); phone: modal full page.
    <>
    {discard}
    <Sheet open={p.open} onOpenChange={onOpenChange} modal={mobile}>
      <SheetContent
        onInteractOutside={mobile ? undefined : (e) => e.preventDefault()}
        className={cn(
          "flex w-full flex-col gap-0 p-0 shadow-panel",
          mobile ? "h-dvh w-full! max-w-none! border-0" : widths[size],
        )}
      >
        <SheetHeader className="border-b border-line px-4 py-4 md:px-6 md:py-5">
          <SheetTitle className="pr-8 text-lg">{p.title}</SheetTitle>
          {p.description ? (
            <SheetDescription>{p.description}</SheetDescription>
          ) : null}
          {p.headerExtra}
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
          {p.children}
        </div>
        {p.footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6 md:py-4">
            {p.footer}
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
    </>
  );
}

/** Centered modal (radius 24). Becomes a bottom sheet on phones. */
export function Modal({
  size = "sm",
  ...p
}: OverlayProps & { size?: keyof typeof widths }) {
  const mobile = useIsMobile();
  if (mobile) {
    return (
      <Drawer open={p.open} onOpenChange={p.onOpenChange}>
        <DrawerContent className="max-h-[92dvh]">
          <DrawerHeader className="text-left">
            <DrawerTitle>{p.title}</DrawerTitle>
            {p.description ? (
              <DrawerDescription>{p.description}</DrawerDescription>
            ) : null}
          </DrawerHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
            {p.children}
          </div>
          {p.footer ? <DrawerFooter>{p.footer}</DrawerFooter> : null}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={p.open} onOpenChange={p.onOpenChange}>
      <DialogContent
        className={cn(
          "max-h-[90dvh] overflow-y-auto rounded-dialog p-6 shadow-dialog",
          widths[size],
        )}
      >
        <DialogHeader>
          <DialogTitle className="text-lg">{p.title}</DialogTitle>
          {p.description ? (
            <DialogDescription>{p.description}</DialogDescription>
          ) : null}
          {p.headerExtra}
        </DialogHeader>
        {p.children}
        {p.footer ? (
          <DialogFooter className="gap-2">{p.footer}</DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Confirm a consequential action. With `confirmText`, the user must type it first
 * (delete tenant, void invoice). Cancel gets focus by default via Radix.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  danger,
  confirmText,
  loading,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  confirmText?: string;
  loading?: boolean;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  const [typed, setTyped] = useState("");
  const blocked = confirmText !== undefined && typed.trim() !== confirmText;
  return (
    <Modal
      open={open}
      onOpenChange={(o) => {
        if (!o) setTyped("");
        onOpenChange(o);
      }}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={danger ? "danger" : "default"}
            disabled={blocked}
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      {confirmText !== undefined ? (
        <label className="mt-2 flex flex-col gap-1.5 text-sm text-ink-3">
          <span>
            Type <strong className="font-mono text-ink">{confirmText}</strong>{" "}
            to confirm
          </span>
          <Input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
          />
        </label>
      ) : null}
    </Modal>
  );
}

/**
 * One sheet for every phone confirm (approve, reject, receipt check): vaul bottom sheet below md
 * with a sticky footer above the safe area; a centred Modal from md. Footer buttons stack full width
 * on phone, primary first in DOM order is the caller's job (put Cancel last).
 */
export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  description,
  headerExtra,
  footer,
  footnote,
  dismissible = true,
  size = "sm",
  children,
}: OverlayProps & {
  /** Small centred line under the footer ("Within your limit of 5,000,000 RWF"). */
  footnote?: ReactNode;
  /** false: no drag/scrim/Esc close (while saving). */
  dismissible?: boolean;
  size?: keyof typeof widths;
}) {
  const mobile = useIsMobile();
  const change = (o: boolean) => (o || dismissible ? onOpenChange(o) : undefined);
  const foot =
    footer || footnote ? (
      <>
        {footer ? (
          <div className="flex flex-col gap-2 md:flex-row-reverse md:justify-start [&>*]:min-h-12 md:[&>*]:min-h-9 max-md:[&>*]:w-full">
            {footer}
          </div>
        ) : null}
        {footnote ? <p className="text-center text-xs text-ink-4 md:text-right">{footnote}</p> : null}
      </>
    ) : null;
  if (mobile) {
    return (
      <Drawer open={open} onOpenChange={change} dismissible={dismissible} repositionInputs={false}>
        <DrawerContent className="max-h-[92dvh] rounded-t-[24px]">
          <DrawerHeader className="text-left">
            <DrawerTitle className="text-lg">{title}</DrawerTitle>
            {description ? <DrawerDescription>{description}</DrawerDescription> : null}
            {headerExtra}
          </DrawerHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
          {foot ? (
            <DrawerFooter className="gap-2 border-t border-line bg-surface pb-[max(1rem,env(safe-area-inset-bottom))]">
              {foot}
            </DrawerFooter>
          ) : null}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent
        showCloseButton={dismissible}
        onEscapeKeyDown={dismissible ? undefined : (e) => e.preventDefault()}
        onInteractOutside={dismissible ? undefined : (e) => e.preventDefault()}
        className={cn("flex max-h-[90dvh] flex-col gap-4 rounded-dialog p-6 shadow-dialog", widths[size])}
      >
        <DialogHeader>
          <DialogTitle className="text-lg">{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
          {headerExtra}
        </DialogHeader>
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">{children}</div>
        {foot ? <div className="flex flex-col gap-2">{foot}</div> : null}
      </DialogContent>
    </Dialog>
  );
}
