"use client";

/** Till (S167–S168), rider run (S169–S171) and stock counter (S172–S173). */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { AutoForm } from "@/components/blocks/auto-form";
import { Loadable } from "@/components/blocks/loadable";
import { EmptyState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { http, newKey } from "@/data/http/client";
import { ApiError } from "@/data/http/errors";
import { uploadFile } from "@/data/remote/upload";
import { formatRWF } from "@/lib/format";
import { outbox } from "@/lib/outbox";

const get = async <T,>(url: string, params?: object) => (await http.get<T>(url, { params })).data;
const post = async <T,>(url: string, body: unknown, key = newKey()) => (await http.post<T>(url, body, { idempotencyKey: key })).data;
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
const fail = (e: unknown) => void toast.error(message(e));
const box = "space-y-3 rounded-card border border-line bg-surface p-4";

/** Camera scan where the browser can; a keyboard-wedge scanner just types into the box and presses Enter. */
function ScanBox({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState(false);
  const supported = useSyncExternalStore(() => () => {}, () => "BarcodeDetector" in window, () => false);

  async function scan() {
    setCamera(true);
    const Detector = (window as unknown as { BarcodeDetector: new () => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      const el = video.current!;
      el.srcObject = stream;
      await el.play();
      const detector = new Detector();
      while (el.isConnected) {
        const [hit] = await detector.detect(el);
        if (hit) return onCode(hit.rawValue);
        await new Promise((r) => setTimeout(r, 200));
      }
    } catch (e) {
      fail(e);
    } finally {
      stream?.getTracks().forEach((t) => t.stop());
      setCamera(false);
    }
  }

  return (
    <div className="space-y-2">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const input = e.currentTarget.elements.namedItem("code") as HTMLInputElement;
          if (input.value.trim()) onCode(input.value.trim());
          input.value = "";
        }}
      >
        <Input name="code" aria-label="Barcode or SKU" placeholder="Scan or type a barcode" autoComplete="off" autoFocus />
        {supported ? (
          <Button type="button" variant="outline" onClick={() => void scan()}>
            Camera
          </Button>
        ) : null}
      </form>
      <video ref={video} muted playsInline className={camera ? "w-full rounded-card" : "hidden"} />
    </div>
  );
}

/* ── till ── */

type Item = { id: string; sku: string; barcode: string | null; name: string; price: string; stock: number };
type Till = { shift: { id: string; openingFloat: string; cash: string } | null; discounts: { id: string; amount: string; reason: string; status: string }[] };
type Receipt = { orderRef: string; total: string; vat: string; ebmNumber: string | null; lines: { name: string; qty: number; unitPrice: string }[] };
const METHODS = ["cash", "momo", "airtel", "card", "bank", "gift-card", "points"] as const;
type Tender = { method: (typeof METHODS)[number]; amount: string; reference: string };
const CACHE = "pec:till-catalogue";

async function catalogue() {
  try {
    const items = (await get<{ items: Item[] }>("/retail/till/catalogue")).items;
    localStorage.setItem(CACHE, JSON.stringify(items));
    return items;
  } catch (e) {
    // Offline: keep selling from the last copy.
    const cached = localStorage.getItem(CACHE);
    if (cached && e instanceof ApiError && e.code === "network") return JSON.parse(cached) as Item[];
    throw e;
  }
}

export function TillScreen() {
  const client = useQueryClient();
  const till = useQuery({ queryKey: ["field", "till"], queryFn: () => get<Till>("/retail/till"), refetchInterval: 15_000 });
  const items = useQuery({ queryKey: ["field", "till-catalogue"], queryFn: catalogue, networkMode: "always" });
  const [cart, setCart] = useState<Record<string, number>>({});
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [split, setSplit] = useState<Tender[]>([{ method: "cash", amount: "", reference: "" }]);
  const [discountId, setDiscountId] = useState<string>();
  const [receipt, setReceipt] = useState<Receipt>();
  const [busy, setBusy] = useState(false);
  const clientId = useRef<string>(null);
  const customer = useQuery({ queryKey: ["field", "till-customer", phone], enabled: phone.length >= 10, retry: false, queryFn: () => get<{ name: string; points: number; cards: { code: string; balance: string }[] }>(`/retail/till/customer/${encodeURIComponent(phone)}`) });
  const lines = Object.entries(cart).map(([id, qty]) => ({ id, qty }));
  const priced = useQuery({
    queryKey: ["field", "till-price", lines, code],
    enabled: lines.length > 0,
    retry: false,
    queryFn: () => post<{ total: string; discount: string; error?: string }>("/checkout/price", { lines: lines.map((l) => ({ type: "variant", ...l })), code: code || undefined, pickup: true, channel: "pos" }),
  });

  const byId = new Map((items.data ?? []).map((i) => [i.id, i]));
  const shelf = lines.reduce((n, l) => n + Number(byId.get(l.id)?.price ?? 0) * l.qty, 0);
  const discount = till.data?.discounts.find((d) => d.id === discountId && d.status === "approved");
  const total = Math.max(0, Number(priced.data?.total ?? shelf) - Number(discount?.amount ?? 0));
  const given = split.reduce((n, t) => n + Number(t.amount || 0), 0);
  // One tender with no amount means "all of it"; cash over the total is change.
  const single = split.length === 1 && !split[0]!.amount;
  const change = split.length === 1 && split[0]!.method === "cash" && given > total ? given - total : 0;

  const add = (scanned: string) => {
    const hit = (items.data ?? []).find((i) => i.barcode === scanned || i.sku.toLowerCase() === scanned.toLowerCase() || i.id === scanned);
    if (!hit) return void toast.error(`Nothing sells with code ${scanned}`);
    clientId.current = null;
    setCart((c) => ({ ...c, [hit.id]: (c[hit.id] ?? 0) + 1 }));
  };
  const reset = () => {
    setCart({});
    setPhone("");
    setCode("");
    setDiscountId(undefined);
    setSplit([{ method: "cash", amount: "", reference: "" }]);
    clientId.current = null;
  };

  async function pay() {
    setBusy(true);
    const body = {
      clientId: (clientId.current ??= newKey()),
      lines,
      code: code || undefined,
      phone: phone || undefined,
      discountId,
      tenders: split.map((t) => ({ method: t.method, amount: String(single || change ? total : Number(t.amount)), reference: t.reference || undefined })),
    };
    try {
      setReceipt(await post<Receipt>("/retail/till/sales", body, body.clientId));
      reset();
      await client.invalidateQueries({ queryKey: ["field"] });
    } catch (e) {
      if (e instanceof ApiError && e.code === "network" && body.tenders.every((t) => t.method === "cash")) {
        await outbox.put({ id: body.clientId, url: "/retail/till/sales", body });
        toast.success("No connection. The sale is saved and will be sent; give the customer their change.");
        reset();
      } else fail(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Loadable q={till}>
      {(t) =>
        !t.shift ? (
          <div className="space-y-4 p-4">
            <h1 className="text-title">Open your shift</h1>
            <AutoForm
              fields={[{ name: "openingFloat", label: "Cash in the drawer (RWF)", type: "number", required: true }]}
              submit="Open shift"
              onSubmit={async (v, key) => {
                await post("/retail/till/open", v, key);
                await client.invalidateQueries({ queryKey: ["field", "till"] });
              }}
            />
          </div>
        ) : (
          <div className="space-y-4 p-4">
            {receipt ? (
              <div className={box}>
                <h2 className="font-semibold">Receipt {receipt.orderRef}</h2>
                <ul className="text-sm">
                  {receipt.lines.map((l, i) => (
                    <li key={i} className="flex justify-between">
                      <span>
                        {l.qty} × {l.name}
                      </span>
                      <span>{formatRWF(Number(l.unitPrice) * l.qty)}</span>
                    </li>
                  ))}
                </ul>
                <p className="flex justify-between font-semibold">
                  <span>Total (VAT {formatRWF(Number(receipt.vat))})</span>
                  <span>{formatRWF(Number(receipt.total), true)}</span>
                </p>
                <p className="text-xs">{receipt.ebmNumber ? `EBM ${receipt.ebmNumber}` : "EBM signature pending"}</p>
                <div className="flex gap-2 print:hidden">
                  <Button variant="outline" onClick={() => window.print()}>
                    Print
                  </Button>
                  <Button onClick={() => setReceipt(undefined)}>Next sale</Button>
                </div>
              </div>
            ) : (
              <>
                <ScanBox onCode={add} />
                <Loadable q={items}>
                  {(all) => (
                    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Quick keys">
                      {/* shortcut: the first 12 products are the quick keys; let each till pick its own if asked. */}
                      {all.slice(0, 12).map((i) => (
                        <Button key={i.id} variant="outline" className="h-auto min-h-16 flex-col text-xs whitespace-normal" onClick={() => add(i.id)}>
                          <span>{i.name}</span>
                          <span className="text-ink-4">{formatRWF(Number(i.price))}</span>
                        </Button>
                      ))}
                    </div>
                  )}
                </Loadable>
                {lines.length ? (
                  <div className={box}>
                    <ul className="divide-y divide-divider">
                      {lines.map((l) => (
                        <li key={l.id} className="flex items-center gap-2 py-2 text-sm">
                          <span className="min-w-0 flex-1">{byId.get(l.id)?.name}</span>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            aria-label={`Quantity of ${byId.get(l.id)?.name}`}
                            className="w-16"
                            value={l.qty}
                            onChange={(e) => {
                              const qty = Math.min(100, Math.floor(Number(e.target.value)));
                              clientId.current = null;
                              setCart((c) => Object.fromEntries(Object.entries({ ...c, [l.id]: qty }).filter(([, n]) => n > 0)));
                            }}
                          />
                          <span className="w-24 text-right">{formatRWF(Number(byId.get(l.id)?.price) * l.qty)}</span>
                        </li>
                      ))}
                    </ul>
                    <Input aria-label="Customer phone" placeholder="Customer phone (optional)" type="tel" value={phone} onChange={(e) => setPhone(e.target.value.trim())} />
                    {customer.data ? (
                      <p className="text-sm text-ink-3">
                        {customer.data.name}: {customer.data.points} points
                        {customer.data.cards.map((c) => `, card ${c.code} ${formatRWF(Number(c.balance))}`)}
                      </p>
                    ) : null}
                    <Input aria-label="Coupon code" placeholder="Coupon code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
                    {priced.data?.error ? <Banner tone="danger">{priced.data.error}</Banner> : null}
                    <p className="flex justify-between text-lg font-semibold">
                      <span>Total</span>
                      <span>{formatRWF(total, true)}</span>
                    </p>
                    {split.map((tender, i) => {
                      const set = (patch: Partial<Tender>) => {
                        clientId.current = null;
                        setSplit((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                      };
                      return (
                        <div key={i} className="flex gap-2">
                          <select aria-label="Payment method" value={tender.method} onChange={(e) => set({ method: e.target.value as Tender["method"] })} className="h-9 rounded-control border border-input bg-surface px-2 text-sm">
                            {METHODS.map((m) => (
                              <option key={m}>{m}</option>
                            ))}
                          </select>
                          <Input aria-label="Amount" type="number" min={0} placeholder={split.length === 1 ? "All" : "Amount"} value={tender.amount} onChange={(e) => set({ amount: e.target.value })} />
                          {tender.method !== "cash" && tender.method !== "points" ? <Input aria-label="Reference" placeholder={tender.method === "gift-card" ? "Card code" : "Reference"} value={tender.reference} onChange={(e) => set({ reference: e.target.value })} /> : null}
                        </div>
                      );
                    })}
                    {split.length < 5 ? (
                      <Button variant="link" size="sm" onClick={() => setSplit((s) => [...s, { method: "momo", amount: "", reference: "" }])}>
                        Split payment
                      </Button>
                    ) : null}
                    {change ? <p className="font-semibold">Change: {formatRWF(change, true)}</p> : null}
                    <Button size="lg" className="w-full" loading={busy} disabled={!total || (!single && !change && given !== total)} onClick={() => void pay()}>
                      Take payment
                    </Button>
                  </div>
                ) : null}
                <details className={box}>
                  <summary className="font-medium">Extra discount (needs approval)</summary>
                  {t.discounts
                    .filter((d) => d.status !== "used")
                    .map((d) => (
                      <label key={d.id} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" disabled={d.status !== "approved"} checked={discountId === d.id} onChange={(e) => setDiscountId(e.target.checked ? d.id : undefined)} />
                        {formatRWF(Number(d.amount))} · {d.reason} · {d.status}
                      </label>
                    ))}
                  <AutoForm
                    fields={[{ name: "amount", label: "Amount (RWF)", type: "number", required: true }, { name: "reason", label: "Reason", required: true }]}
                    submit="Ask for approval"
                    onSubmit={async (v, key) => {
                      await post("/retail/till/discounts", v, key);
                      await client.invalidateQueries({ queryKey: ["field", "till"] });
                    }}
                  />
                </details>
                <details className={box}>
                  <summary className="font-medium">Cash up and close</summary>
                  <p className="text-sm text-ink-3">Float {formatRWF(Number(t.shift.openingFloat))}. Count the drawer, then enter what is there.</p>
                  <AutoForm
                    fields={[{ name: "counted", label: "Cash counted (RWF)", type: "number", required: true }]}
                    submit="Close shift"
                    onSubmit={async (v, key) => {
                      const r = await post<{ variance: string }>("/retail/till/close", v, key);
                      toast.success(Number(r.variance) ? `Closed. Difference: ${formatRWF(Number(r.variance), true)}` : "Closed. The drawer balances.");
                      await client.invalidateQueries({ queryKey: ["field", "till"] });
                    }}
                  />
                </details>
              </>
            )}
          </div>
        )
      }
    </Loadable>
  );
}

/* ── rider ── */

type Stop = { id: string; ref: string; status: string; name?: string; phone?: string; address: string; slot?: string; cash: string };

function SignaturePad({ onChange }: { onChange: (dataUrl: string) => void }) {
  const drawing = useRef(false);
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) * e.currentTarget.width) / r.width, ((e.clientY - r.top) * e.currentTarget.height) / r.height] as const;
  };
  return (
    <div>
      <p className="text-sm font-medium">Signature</p>
      <canvas
        aria-label="Customer signature"
        width={320}
        height={120}
        className="w-full touch-none rounded-control border border-input bg-white"
        onPointerDown={(e) => {
          drawing.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          const c = e.currentTarget.getContext("2d")!;
          c.beginPath();
          c.moveTo(...at(e));
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const c = e.currentTarget.getContext("2d")!;
          c.lineTo(...at(e));
          c.stroke();
        }}
        onPointerUp={(e) => {
          drawing.current = false;
          onChange(e.currentTarget.toDataURL("image/png"));
        }}
      />
    </div>
  );
}

const position = () =>
  new Promise<{ lat?: number; lng?: number }>((resolve) => {
    if (!navigator.geolocation) return resolve({});
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolve({}), { timeout: 8000 });
  });

function Proof({ stop, done }: { stop: Stop; done: () => void }) {
  const [signature, setSignature] = useState<string>();
  const [photo, setPhoto] = useState<File>();
  const cash = Number(stop.cash);
  return (
    <div className="space-y-3 border-t border-line pt-3">
      <label className="block text-sm font-medium">
        Photo (optional)
        <input type="file" accept="image/*" capture="environment" className="mt-1 block text-sm" onChange={(e) => setPhoto(e.target.files?.[0])} />
      </label>
      <SignaturePad onChange={setSignature} />
      <AutoForm
        fields={[
          { name: "code", label: "Code from the customer", required: true, placeholder: "6 digits" },
          { name: "receivedBy", label: "Received by" },
          ...(cash ? [{ name: "cash", label: `Cash collected (${formatRWF(cash)} due)`, type: "number" as const, required: true }] : []),
        ]}
        submit="Confirm delivery"
        onSubmit={async ({ code, receivedBy, cash }, key) => {
          const url = `/retail/my-run/${stop.ref}/deliver`;
          const body = { code, receivedBy: receivedBy || undefined, cash: cash || undefined, signature, ...(await position()) };
          let photoKey: string | undefined;
          try {
            photoKey = photo ? await uploadFile(photo) : undefined;
            await post(url, { ...body, photoKey }, key);
          } catch (e) {
            if (!(e instanceof ApiError && e.code === "network")) throw e;
            await outbox.put({ id: key, url, body: { ...body, photoKey }, photo: photoKey ? undefined : photo });
            toast.success("Saved. It will be sent when you have a connection.");
          }
          done();
        }}
      />
      <AutoForm
        fields={[{ name: "reason", label: "Could not deliver because", required: true }]}
        submit="Report failed delivery"
        onSubmit={async (v, key) => {
          await post(`/retail/my-run/${stop.ref}/fail`, v, key);
          done();
        }}
      />
    </div>
  );
}

export function RiderScreen() {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ["field", "run"], queryFn: () => get<{ items: Stop[]; cashInHand: string }>("/retail/my-run") });
  const [open, setOpen] = useState<string>();
  return (
    <div className="space-y-4 p-4">
      <h1 className="text-title">My delivery run</h1>
      <Loadable q={q}>
        {(d) => (
          <>
            {Number(d.cashInHand) ? <Banner tone="info">You hold {formatRWF(Number(d.cashInHand), true)} in cash. Hand it to the office.</Banner> : null}
            {d.items.length ? (
              <ol className="space-y-3">
                {d.items.map((s, i) => (
                  <li key={s.id} className={box}>
                    <p className="font-medium">
                      {i + 1}. {s.name} · {s.ref}
                    </p>
                    <p className="text-sm text-ink-3">
                      {s.address}
                      {s.slot ? ` · ${s.slot}` : ""}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {s.phone ? (
                        <Button asChild variant="outline" size="sm">
                          <a href={`tel:${s.phone}`}>Call</a>
                        </Button>
                      ) : null}
                      <Button asChild variant="outline" size="sm">
                        <a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(`${s.address}, Kigali`)}`} target="_blank" rel="noreferrer">
                          Map
                        </a>
                      </Button>
                      {s.status === "out" ? (
                        <Button size="sm" onClick={() => setOpen(open === s.id ? undefined : s.id)} aria-expanded={open === s.id}>
                          Deliver
                        </Button>
                      ) : (
                        <span className="text-sm text-ink-4">Waiting for dispatch</span>
                      )}
                    </div>
                    {open === s.id ? (
                      <Proof
                        stop={s}
                        done={() => {
                          setOpen(undefined);
                          void client.invalidateQueries({ queryKey: ["field", "run"] });
                        }}
                      />
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState title="No deliveries assigned to you" />
            )}
          </>
        )}
      </Loadable>
    </div>
  );
}

/* ── stock counter ── */

type Count = { ref: string; lines: { variantId: string; counted: number | null }[] };

function CountSheet({ refNo, items, back }: { refNo: string; items: Item[]; back: () => void }) {
  const q = useQuery({ queryKey: ["field", "count", refNo], queryFn: () => get<Count>(`/stock/counts/${refNo}`) });
  const [counted, setCounted] = useState<Record<string, number>>({});
  const value = (id: string, saved: number | null) => counted[id] ?? saved ?? "";
  return (
    <Loadable q={q}>
      {(c) => {
        const names = new Map(items.map((i) => [i.id, i]));
        const save = async () => {
          const lines = Object.entries(counted).map(([variantId, n]) => ({ variantId, counted: n }));
          if (lines.length) await http.put(`/stock/counts/${refNo}/lines`, { lines });
        };
        return (
          <div className="space-y-3">
            <ScanBox
              onCode={(code) => {
                const line = c.lines.find((l) => {
                  const item = names.get(l.variantId);
                  return item && (item.barcode === code || item.sku.toLowerCase() === code.toLowerCase());
                });
                if (!line) return void toast.error(`${code} is not on this count`);
                setCounted((s) => ({ ...s, [line.variantId]: (s[line.variantId] ?? line.counted ?? 0) + 1 }));
              }}
            />
            <ul className="divide-y divide-divider rounded-card border border-line bg-surface">
              {c.lines.map((l) => (
                <li key={l.variantId} className="flex items-center justify-between gap-2 p-3 text-sm">
                  <span>{names.get(l.variantId)?.name ?? l.variantId}</span>
                  <Input type="number" min={0} className="w-20" aria-label={`Counted ${names.get(l.variantId)?.name}`} value={value(l.variantId, l.counted)} onChange={(e) => setCounted((s) => ({ ...s, [l.variantId]: Math.max(0, Math.floor(Number(e.target.value))) }))} />
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={back}>
                Back
              </Button>
              <Button variant="outline" onClick={() => void save().then(() => toast.success("Saved")).catch(fail)}>
                Save
              </Button>
              <Button onClick={() => void save().then(() => post(`/retail/counts/${refNo}/submit`, {})).then(() => { toast.success("Sent for approval"); back(); }).catch(fail)}>
                Submit count
              </Button>
            </div>
          </div>
        );
      }}
    </Loadable>
  );
}

type Po = { items: { sku: string; productName: string; line: { variantId: string; qty: number; receivedQty: number } }[] };

function Receive({ refNo, back }: { refNo: string; back: () => void }) {
  const q = useQuery({ queryKey: ["field", "po", refNo], queryFn: () => get<Po>(`/purchase-orders/${refNo}`) });
  const [arrived, setArrived] = useState<Record<string, number>>({});
  const [track, setTrack] = useState<Record<string, { code?: string; expiresOn?: string; serials?: string }>>({});
  const note = (id: string, patch: { code?: string; expiresOn?: string; serials?: string }) => setTrack((s) => ({ ...s, [id]: { ...s[id], ...patch } }));
  return (
    <Loadable q={q}>
      {(po) => {
        const lines = po.items.map((i) => ({ ...i.line, sku: i.sku, productName: i.productName, id: i.line.variantId }));
        return (
          <div className="space-y-3">
            <ScanBox
              onCode={(code) => {
                const line = lines.find((l) => l.sku.toLowerCase() === code.toLowerCase());
                if (!line) return void toast.error(`${code} is not on this order`);
                setArrived((s) => ({ ...s, [line.id]: (s[line.id] ?? 0) + 1 }));
              }}
            />
            <ul className="divide-y divide-divider rounded-card border border-line bg-surface">
              {lines.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <span>
                    {l.productName} ({l.sku}), {l.qty - l.receivedQty} due
                  </span>
                  <Input type="number" min={0} className="w-20" aria-label={`Arrived ${l.productName}`} value={arrived[l.id] ?? 0} onChange={(e) => setArrived((s) => ({ ...s, [l.id]: Math.max(0, Math.floor(Number(e.target.value))) }))} />
                  <details className="w-full">
                    <summary className="text-ink-4">Batch, expiry or serial numbers</summary>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Input aria-label={`Batch of ${l.productName}`} placeholder="Batch" className="w-32" onChange={(e) => note(l.id, { code: e.target.value.trim() })} />
                      <Input aria-label={`Expiry of ${l.productName}`} type="date" className="w-40" onChange={(e) => note(l.id, { expiresOn: e.target.value })} />
                      <Input aria-label={`Serial numbers of ${l.productName}`} placeholder="Serials, comma separated" onChange={(e) => note(l.id, { serials: e.target.value })} />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
            <AutoForm
              fields={[{ name: "supplierInvoiceNo", label: "Supplier invoice number", required: true }, { name: "note", label: "Note" }]}
              submit="Receive goods"
              onSubmit={async ({ supplierInvoiceNo, note }, key) => {
                await post(`/purchase-orders/${refNo}/receipts`, { lines: lines.map((l) => {
                  const t = track[l.id];
                  const serials = t?.serials?.split(",").map((s) => s.trim()).filter(Boolean);
                  return { variantId: l.id, arrived: arrived[l.id] ?? 0, damaged: 0, batch: t?.code ? { code: t.code, expiresOn: t.expiresOn || undefined } : undefined, serials: serials?.length ? serials : undefined };
                }), backOrder: true, supplierInvoiceNo, note: note || undefined }, key);
                toast.success("Received");
                back();
              }}
            />
            <Button variant="outline" onClick={back}>
              Back
            </Button>
          </div>
        );
      }}
    </Loadable>
  );
}

export function StockScreen() {
  const [open, setOpen] = useState<{ kind: "count" | "po"; ref: string }>();
  const counts = useQuery({ queryKey: ["field", "counts"], queryFn: () => get<{ items: { ref: string; location: string; status: string }[] }>("/retail/counts", { limit: 100 }) });
  const orders = useQuery({ queryKey: ["field", "pos"], queryFn: () => get<{ items: { po: { ref: string; status: string } }[] }>("/purchase-orders", { limit: 100 }) });
  const items = useQuery({ queryKey: ["field", "till-catalogue"], queryFn: catalogue, networkMode: "always" });
  const back = () => {
    setOpen(undefined);
    void counts.refetch();
    void orders.refetch();
  };
  return (
    <div className="space-y-4 p-4">
      <h1 className="text-title">{open ? open.ref : "Stock"}</h1>
      {open?.kind === "count" ? (
        <CountSheet refNo={open.ref} items={items.data ?? []} back={back} />
      ) : open?.kind === "po" ? (
        <Receive refNo={open.ref} back={back} />
      ) : (
        <>
          <h2 className="font-semibold">Counts to do</h2>
          <Loadable q={counts}>
            {(d) => {
              const todo = d.items.filter((c) => c.status === "planned" || c.status === "counting");
              return todo.length ? (
                <ul className="space-y-2">
                  {todo.map((c) => (
                    <li key={c.ref}>
                      <Button
                        variant="outline"
                        className="w-full justify-between"
                        onClick={() => void (c.status === "planned" ? post(`/retail/counts/${c.ref}/start`, {}) : Promise.resolve()).then(() => setOpen({ kind: "count", ref: c.ref })).catch(fail)}
                      >
                        <span>{c.location}</span>
                        <span>{c.ref}</span>
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No counts waiting" />
              );
            }}
          </Loadable>
          <h2 className="font-semibold">Goods to receive</h2>
          <Loadable q={orders}>
            {(d) => {
              const due = d.items.map((o) => o.po).filter((o) => o.status === "sent" || o.status === "partially-received");
              return due.length ? (
                <ul className="space-y-2">
                  {due.map((o) => (
                    <li key={o.ref}>
                      <Button variant="outline" className="w-full" onClick={() => setOpen({ kind: "po", ref: o.ref })}>
                        {o.ref}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="Nothing expected" />
              );
            }}
          </Loadable>
        </>
      )}
    </div>
  );
}
