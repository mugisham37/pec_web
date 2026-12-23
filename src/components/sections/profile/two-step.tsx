"use client";

import { useEffect, useRef, useState } from "react";
import { IS_API } from "@/data/api/source";
import { startTwoStep } from "@/data/remote/people";
import { errorText, notify } from "@/lib/feedback";

/** Api mode: a fresh authenticator secret each time the modal opens. */
export function useTwoStepSetup(open: boolean) {
  const [data, setData] = useState<{ secret: string; uri: string }>();
  // Not a query: it is a POST, and every write refetches all queries (it would loop and swap the secret).
  const asked = useRef(false);
  useEffect(() => {
    if (!IS_API) return;
    if (!open) {
      asked.current = false;
      return;
    }
    if (asked.current) return;
    asked.current = true;
    startTwoStep().then(setData, (e: unknown) => notify.error("Couldn't start 2-step setup.", { description: errorText(e) }));
  }, [open]);
  return { data };
}

export function BackupCodeList({ codes }: { codes: string[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 rounded-card border border-line bg-subtle p-3 font-mono text-sm tabular-nums">
      {codes.map((c) => (
        <li key={c} className="rounded-[8px] bg-surface px-2 py-1.5 text-center">
          {c}
        </li>
      ))}
    </ul>
  );
}
