"use client";

import { FlaskConicalIcon, RotateCcwIcon, WifiOffIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  DropdownMenuCheckboxItem, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub,
  DropdownMenuSubContent, DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { useSession } from "@/components/auth/session";
import { useDb } from "@/data/api/use-query";
import { resetDemoData } from "@/data/db";
import { setupApi } from "@/data/api";
import { IS_API } from "@/data/api/source";
import { ROLE_LABELS } from "@/domain/people";
import { notify } from "@/lib/feedback";
import { setSimulatedOffline, useOnline } from "@/hooks/use-online";

/** Dev builds only: act as any seeded user, or wipe local demo changes. */
export function DevMenuItems() {
  const { user, viewAs } = useSession();
  const db = useDb();
  const router = useRouter();
  const online = useOnline();
  if (process.env.NODE_ENV === "production" || IS_API) return null;
  const people = db.users.filter((u) => u.status === "active" || u.role === "auditor");
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel className="text-xs text-ink-4">Developer</DropdownMenuLabel>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <FlaskConicalIcon /> View as
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="max-h-96 w-72 overflow-y-auto">
          <DropdownMenuRadioGroup
            value={user?.id}
            onValueChange={(id) => {
              viewAs(id);
              const u = db.users.find((x) => x.id === id);
              if (u) notify.info(`Viewing as ${u.name}`, ROLE_LABELS[u.role] + (u.department ? ` · ${u.department}` : ""));
            }}
          >
            {people.map((u) => (
              <DropdownMenuRadioItem key={u.id} value={u.id}>
                <span className="min-w-0 flex-1 truncate">{u.name}</span>
                <span className="text-xs text-ink-4">{ROLE_LABELS[u.role]}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuItem
        onSelect={() => {
          resetDemoData();
          router.refresh();
          notify.success("Demo data reset", "Every change you made is gone and the seed is back.");
        }}
      >
        <RotateCcwIcon /> Reset demo data
      </DropdownMenuItem>
      <DropdownMenuItem
        onSelect={async () => {
          try {
            await setupApi.resetSetup();
            sessionStorage.removeItem("pec:setup-deferred");
            router.push("/setup");
          } catch {
            notify.error("Only the System admin or CEO can reset setup");
          }
        }}
      >
        <RotateCcwIcon /> Reset setup
      </DropdownMenuItem>
      <DropdownMenuCheckboxItem checked={!online} onCheckedChange={(v) => setSimulatedOffline(Boolean(v))} onSelect={(e) => e.preventDefault()}>
        <WifiOffIcon /> Simulate offline
      </DropdownMenuCheckboxItem>
    </>
  );
}
