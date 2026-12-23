"use client";

import { format } from "date-fns";
import { useState } from "react";
import { useSession } from "@/components/auth/session";
import { Modal } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { eventsApi, useMutation, useQuery } from "@/data/api";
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
