"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { SavedViewsMenu } from "@/components/blocks/records";
import { draftsApi } from "@/data/api";
import { errorText, notify } from "@/lib/feedback";

type View = { label: string; query: string };

/** A list's filters live in the address, so a saved view is that query string, kept per person on the server. */
export function ListViews({ list }: { list: string }) {
  const kind = `view-${list}`;
  const router = useRouter();
  const path = usePathname();
  const client = useQueryClient();
  const saved = useQuery({ queryKey: ["server", "views", list], queryFn: () => draftsApi.listDrafts<View>(kind) });
  const [active, setActive] = useState<string>();
  const views = (saved.data ?? []).map((d) => ({ id: d.id, label: d.value.label }));
  const change = async (work: () => Promise<unknown>) => {
    try {
      await work();
      await client.invalidateQueries({ queryKey: ["server", "views", list] });
    } catch (e) {
      notify.error("Couldn't save the view.", { description: errorText(e) });
    }
  };
  return (
    <SavedViewsMenu
      views={views}
      activeId={active}
      onSelect={(id) => {
        const view = saved.data?.find((d) => d.id === id)?.value;
        if (!view) return;
        setActive(id);
        router.replace(`${path}${view.query}`, { scroll: false });
      }}
      onSave={(label) => void change(() => draftsApi.saveDraft<View>(kind, draftsApi.newDraftId(), { label, query: window.location.search }))}
      onDelete={(id) => void change(() => draftsApi.discardDraft(kind, id))}
    />
  );
}
