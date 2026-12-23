"use client";

import { getAccessInfo } from "@/data/remote/access";
import { IS_API } from "@/data/api/source";
import { formatDistanceStrict } from "date-fns";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useSession } from "@/components/auth/session";
import { Modal } from "@/components/blocks/overlays";
import { NoAccess } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { accessApi, useDb, useQuery } from "@/data/api";
import { now } from "@/data/clock";
import { ROLE_LABELS } from "@/domain/people";
import { MODULE_LABELS, type Module } from "@/domain/permissions";
import { errorText, notify } from "@/lib/feedback";

/**
 * S62 403, role-aware: names the module and the user's role, "Ask for access" (Modal → notification
 * to the module owner, once an hour), "Back", and who sets access. Use this, not bare NoAccess, on pages.
 */
export function AccessDenied({
  module,
  label,
  title,
  description,
  size = "page",
}: {
  module: Module;
  /** Overrides the module name in the copy ("event reports"). */
  label?: string;
  title?: ReactNode;
  description?: ReactNode;
  size?: "page" | "panel";
}) {
  const { user } = useSession();
  const db = useDb();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const name = label ?? MODULE_LABELS[module];
  const server = useQuery(() => (IS_API ? getAccessInfo(module) : Promise.resolve(undefined)), [module]);
  const owner = IS_API ? server.data?.owner : accessApi.accessOwner(module);
  const admin = IS_API ? undefined : db.users.find(
    (u) => u.role === "system-admin" && u.status === "active",
  );
  const last = IS_API
    ? server.data?.requestedAt
    : user
      ? accessApi.lastAccessRequest(user.slug, module)
      : undefined;
  const fresh = last && now().getTime() - Date.parse(last) < 3_600_000;
  const greeting = `Hi ${owner?.name.split(" ")[0] ?? "there"}, I need to see ${name} for `;
  const [message, setMessage] = useState("");

  const send = async () => {
    setBusy(true);
    try {
      const to = await accessApi.requestAccess(module, message);
      notify.success(`Request sent to ${to.name}`);
      setOpen(false);
    } catch (e) {
      notify.error("Couldn't send the request.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <NoAccess
        size={size}
        module={name}
        title={title}
        description={description}
        role={user ? (user.title ?? ROLE_LABELS[user.role]) : undefined}
        owner={owner ? `${owner.name}` : undefined}
        adminName={admin?.name}
        onRequest={
          owner && user?.id !== owner.id
            ? () => (setMessage((m) => m || greeting), setOpen(true))
            : undefined
        }
        requestedLabel={
          fresh
            ? `Requested · ${formatDistanceStrict(new Date(last), now(), { addSuffix: true })}`
            : undefined
        }
        onBack={() =>
          window.history.length > 1 ? router.back() : router.push("/")
        }
      />
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Ask for access"
        description={
          owner
            ? `${owner.name} gets a notification and can change your access in Users & roles.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={busy}
              disabled={message.trim().length < 10}
              onClick={send}
            >
              Send request
            </Button>
          </>
        }
      >
        <FormField
          label="Message"
          htmlFor="access-msg"
          helper="Say what you need and why."
        >
          <Textarea
            id="access-msg"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            autoFocus
          />
        </FormField>
      </Modal>
    </>
  );
}
