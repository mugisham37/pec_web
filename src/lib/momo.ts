/** Rwandan mobile number: +250 7X XXX XXXX, spaces optional; also accepts 07XXXXXXXX. */
export function normalizeRwPhone(input: string): string | null {
  const d = input.replace(/[\s-]/g, "");
  const m = /^(?:\+?250|0)?(7[2389]\d{7})$/.exec(d);
  return m ? `+250 ${m[1]!.slice(0, 3)} ${m[1]!.slice(3, 6)} ${m[1]!.slice(6)}` : null;
}
