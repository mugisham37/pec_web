"use client";

import { useState } from "react";
import { ResponsiveSheet } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { errorText, notify } from "@/lib/feedback";

/** The one "chase a receipt" dialog (events bills and requisitions): prefilled message, sends a notification. */
export function ReminderModal({
  toName,
  defaultMessage,
  onSend,
  onClose,
}: {
  toName: string;
  defaultMessage: string;
  onSend: (message: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [msg, setMsg] = useState(defaultMessage);
  const [busy, setBusy] = useState(false);
  return (
    <ResponsiveSheet
      open
      onOpenChange={(o) => !o && onClose()}
      dismissible={!busy}
      title={`Remind ${toName}`}
      description="They get a notification with a link to upload it."
      footer={
        <>
          <Button
            loading={busy}
            disabled={!msg.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await onSend(msg);
                notify.success(`Reminder sent to ${toName}`);
                onClose();
              } catch (e) {
                notify.error("Couldn't send the reminder.", {
                  description: errorText(e),
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            Send reminder
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <FormField label="Message" htmlFor="remind-msg" required>
        <Textarea
          id="remind-msg"
          rows={3}
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
        />
      </FormField>
    </ResponsiveSheet>
  );
}
