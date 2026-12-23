"use client";

import { BackupCodeList, useTwoStepSetup } from "@/components/sections/profile/two-step";
import { IS_API } from "@/data/api/source";
import { format } from "date-fns";
import { useState } from "react";
import QRCode from "react-qr-code";
import { useSession } from "@/components/auth/session";
import { Modal } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Banner } from "@/components/ui/feedback";
import { eventsApi, peopleApi, useMutation, useQuery } from "@/data/api";
import { DEMO_OTP } from "@/data/auth";
import { at, kigaliDate, today } from "@/data/clock";
import { errorText, notify, toastUndo } from "@/lib/feedback";

/** "Log event task" (S06 quick action): title, event, due date, assignee. Four fields, so a modal. */
export function LogTaskModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { user } = useSession();
  const events = (useQuery(async () => (open ? await eventsApi.listEvents() : []), [open]).data ?? [])
    .map((r) => r.event)
    .filter((e) => e.status === "planning" || e.status === "on-sale")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const team = useQuery(async () => (open ? await eventsApi.listAssignees() : []), [open]).data ?? [];
  const [title, setTitle] = useState("");
  const [eventId, setEventId] = useState<string>();
  const [due, setDue] = useState<string>(today());
  const [assigneeId, setAssigneeId] = useState<string>();
  const [touched, setTouched] = useState(false);
  const create = useMutation(eventsApi.createTask);
  const event = eventId ?? events[0]?.id;
  const who = assigneeId ?? user?.id;
  const errors = {
    title:
      title.trim().length < 3
        ? "Give the task a short title, like “Confirm sound supplier”."
        : undefined,
    event: event ? undefined : "Pick the event this task is for.",
    due:
      due < today()
        ? "Pick today or a later date."
        : event &&
            due > kigaliDate(events.find((e) => e.id === event)!.startsAt)
          ? "That's after the event starts."
          : undefined,
  };

  const reset = () => {
    setTitle("");
    setTouched(false);
  };
  const submit = async () => {
    setTouched(true);
    if (errors.title || errors.event || errors.due || !event || !who) return;
    try {
      const r = await create.run({
        eventId: event,
        title,
        due,
        assigneeId: who,
      });
      toastUndo(`Task added to ${r.event.name}.`, () =>
        eventsApi.removeTask(r.task.id),
      );
      reset();
      onOpenChange(false);
    } catch (e) {
      notify.error("Couldn't add the task.", {
        description: errorText(e),
        retry: () => void submit(),
      });
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
      title="Log event task"
      description="Adds it to the event's checklist and to the assignee's My work."
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button loading={create.pending} onClick={() => void submit()}>
            Add task
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <FormField
          label="Task"
          htmlFor="task-title"
          required
          error={touched ? errors.title : undefined}
        >
          <Input
            id="task-title"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Confirm sound & stage supplier"
            aria-invalid={touched && !!errors.title}
          />
        </FormField>
        <FormField
          label="Event"
          htmlFor="task-event"
          required
          error={touched ? errors.event : undefined}
        >
          <Combobox
            id="task-event"
            value={event}
            onChange={setEventId}
            options={events.map((e) => ({
              value: e.id,
              label: e.name,
              description: `${format(new Date(e.startsAt), "EEE d MMM")} · ${e.venue}`,
            }))}
            placeholder="Pick an event"
          />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Due"
            htmlFor="task-due"
            required
            error={touched ? errors.due : undefined}
          >
            <DatePicker
              id="task-due"
              value={new Date(at(due, "12:00"))}
              onChange={(d) => d && setDue(format(d, "yyyy-MM-dd"))}
            />
          </FormField>
          <FormField label="Assignee" htmlFor="task-who">
            <Combobox
              id="task-who"
              value={who}
              onChange={setAssigneeId}
              options={team.map((u) => ({
                value: u.id,
                label: u.id === user?.id ? `${u.name} (you)` : u.name,
                description: u.title,
              }))}
            />
          </FormField>
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/** Turn on 2-step verification: scan the QR, type a code (S05 checklist "Set up"). */
export function TwoStepSetupModal({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone?: () => void;
}) {
  const { user } = useSession();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const enable = useMutation(peopleApi.enableTwoStep);
  const [codes, setCodes] = useState<string[]>();
  const setup = useTwoStepSetup(open);
  const finish = () => {
    setCodes(undefined);
    onOpenChange(false);
    onDone?.();
  };
  const submit = async (value = code) => {
    if (value.length < 6) return setError("Enter all 6 digits.");
    try {
      const made = await enable.run(value);
      notify.success(
        "2-step verification is on.",
        "You'll enter a code from your app when you sign in.",
      );
      setCode("");
      if (made.length) setCodes(made);
      else finish();
    } catch (e) {
      setCode("");
      setError(errorText(e));
    }
  };
  if (codes)
    return (
      <Modal
        open={open}
        onOpenChange={(o) => !o && finish()}
        title="Save your backup codes"
        description="Each works once, when you can't use your phone. They are not shown again."
        footer={<Button onClick={finish}>I saved them</Button>}
      >
        <BackupCodeList codes={codes} />
      </Modal>
    );
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Turn on 2-step verification"
      description="Scan the code with Google Authenticator, Microsoft Authenticator or any TOTP app, then enter the 6 digits it shows."
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Not now
          </Button>
          <Button
            loading={enable.pending}
            onClick={() => void submit()}
            disabled={code.length < 6}
          >
            Turn on
          </Button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-[160px_1fr] sm:items-center">
        <div className="mx-auto rounded-[12px] border border-line bg-white p-3">
          <QRCode
            value={setup.data?.uri ?? `otpauth://totp/PEC:${user?.email ?? "you"}?secret=PECDEMOSECRET&issuer=PEC`}
            size={132}
          />
        </div>
        <div className="grid gap-3">
          <FormField
            label="Code from your app"
            htmlFor="setup-code"
            error={error}
            helper={
              !IS_API && process.env.NODE_ENV !== "production"
                ? `Demo code: ${DEMO_OTP}`
                : undefined
            }
          >
            <InputOTP
              id="setup-code"
              maxLength={6}
              value={code}
              onChange={(v) => (setCode(v), setError(undefined))}
              onComplete={(v: string) => void submit(v)}
              inputMode="numeric"
              autoComplete="one-time-code"
            >
              <InputOTPGroup className="gap-1.5">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <InputOTPSlot
                    key={i}
                    index={i}
                    className="size-10 rounded-[8px] border border-line first:rounded-[8px] last:rounded-[8px]"
                  />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </FormField>
          <Banner tone="info">
            Can&apos;t scan? Enter the key {IS_API ? (setup.data?.secret ?? "…") : "PECD EMOS ECRE T"} in your app.
          </Banner>
        </div>
      </div>
    </Modal>
  );
}
