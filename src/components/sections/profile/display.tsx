"use client";

import { useOrgDb } from "@/data/api/org-db";
import { MonitorIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/auth/session";
import {
  DiscardChangesDialog,
  UnsavedChangesBar,
} from "@/components/blocks/bars";
import { Panel } from "@/components/blocks/cards";
import { PageHeader } from "@/components/blocks/entity-header";
import { FormField } from "@/components/ui/form-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { profileApi } from "@/data/api";
import {
  preferencesOf,
  startPages,
  type DisplayPrefs,
} from "@/data/api/profile";
import type { User } from "@/domain/people";
import { useDirtyForm } from "@/hooks/use-dirty-form";
import { errorText } from "@/lib/feedback";

const LABELS: Record<keyof DisplayPrefs, string> = {
  language: "Language",
  startPage: "Start page",
  density: "Density",
  reduceMotion: "Reduce motion",
};

/** S58 `/profile/display`: language, start page, density, motion. */
export function DisplayPrefsPage() {
  const { user } = useSession();
  const db = useOrgDb();
  if (!user) return null;
  return <Display key={user.id} user={user} initial={preferencesOf(db, user).display} />;
}

function Display({ user, initial }: { user: User; initial: DisplayPrefs }) {
  const form = useDirtyForm<DisplayPrefs>(initial, LABELS);
  const [saving, setSaving] = useState(false);
  const v = form.values;
  const pages = startPages(user);
  const save = async () => {
    setSaving(true);
    try {
      const p = await profileApi.saveDisplay(v);
      form.commit(p.display);
      toast.success("Display settings saved");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="flex flex-col gap-5 pb-24 md:pb-6">
      <PageHeader
        title="Display"
        description="How PEC looks and where it opens for you. Only your account changes."
      />
      <UnsavedChangesBar
        variant="inline"
        show={form.dirty}
        summary={form.summary}
        saving={saving}
        onDiscard={form.reset}
        onSave={save}
      />
      <DiscardChangesDialog guard={form.guard} />
      <Panel title="Display" icon={<MonitorIcon />}>
        <div className="grid gap-5 @lg:grid-cols-2">
          <FormField
            label="Language"
            htmlFor="dp-lang"
            helper={
              v.language === "en"
                ? "Kinyarwanda is being translated"
                : "English only for now. We saved your choice and will switch when translations ship."
            }
          >
            <Select
              value={v.language}
              onValueChange={(l) =>
                form.set("language", l as DisplayPrefs["language"])
              }
            >
              <SelectTrigger id="dp-lang" className="h-11 w-full md:h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="fr">Français</SelectItem>
                <SelectItem value="rw" disabled>
                  Kinyarwanda · coming soon
                </SelectItem>
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            label="Start page"
            htmlFor="dp-start"
            helper="Where you land after signing in"
          >
            <Select
              value={v.startPage}
              onValueChange={(s) => form.set("startPage", s)}
            >
              <SelectTrigger id="dp-start" className="h-11 w-full md:h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pages.map((p) => (
                  <SelectItem
                    key={p.value}
                    value={p.value}
                    className="min-h-10"
                  >
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            label="Density"
            htmlFor="dp-density"
            helper="Compact fits more rows in tables"
          >
            <SegmentedControl
              aria-label="Density"
              value={v.density}
              onChange={(d) => form.set("density", d)}
              segments={[
                { value: "comfortable", label: "Comfortable" },
                { value: "compact", label: "Compact" },
              ]}
            />
          </FormField>
          <label className="flex min-h-11 items-start gap-3 text-sm md:pt-6">
            <Switch
              checked={v.reduceMotion}
              onCheckedChange={(m) => form.set("reduceMotion", m)}
              className="mt-0.5"
            />
            <span>
              <span className="block font-medium text-ink-2">
                Reduce motion
              </span>
              <span className="block text-xs text-ink-4">
                Fewer animations. Your device setting is always respected.
              </span>
            </span>
          </label>
        </div>
      </Panel>
    </div>
  );
}
