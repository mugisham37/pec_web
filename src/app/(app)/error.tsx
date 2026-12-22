"use client";

import { ShellErrorPage } from "@/components/shell/route-states";

export default function AppError(p: { error: unknown; retry?: () => void; reset?: () => void }) {
  return <ShellErrorPage {...p} />;
}
