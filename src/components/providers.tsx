"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getQueryClient } from "@/data/api/query-client";

/** App-wide client providers. Motion respects the OS "reduce motion" setting. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={getQueryClient()}>
      <MotionConfig reducedMotion="user">
        <TooltipProvider delayDuration={300}>
          {children}
          {/* --toast-offset (MobileActionBar) and --bottom-nav (AppShell phone nav) keep toasts above footers. */}
          <Toaster
            position="bottom-right"
            richColors={false}
            closeButton
            offset={{ bottom: "calc(24px + var(--toast-offset, 0px))" }}
            mobileOffset={{ bottom: "calc(16px + var(--toast-offset, 0px) + var(--bottom-nav, 0px))" }}
          />
        </TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
