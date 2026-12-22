/** Mobile-money push request lifecycle (simulated until a MoMo/Airtel API is wired up). */
export type PushState = "idle" | "waiting" | "paid" | "declined" | "timeout";
export type PushOutcome = Exclude<PushState, "idle" | "waiting">;

/** Rwandan mobile number: +250 7X XXX XXXX, spaces optional; also accepts 07XXXXXXXX. */
export function normalizeRwPhone(input: string): string | null {
  const d = input.replace(/[\s-]/g, "");
  const m = /^(?:\+?250|0)?(7[2389]\d{7})$/.exec(d);
  return m ? `+250 ${m[1]!.slice(0, 3)} ${m[1]!.slice(3, 6)} ${m[1]!.slice(6)}` : null;
}

/**
 * Demo outcome from the number so every state can be shown on purpose:
 * ending in 0 → declined, ending in 9 → timeout, anything else → paid.
 * shortcut: deterministic simulation, replace with the provider callback when pec_server exists.
 */
export function simulatedOutcome(phone: string): PushOutcome {
  const last = phone.replace(/\D/g, "").slice(-1);
  return last === "0" ? "declined" : last === "9" ? "timeout" : "paid";
}
