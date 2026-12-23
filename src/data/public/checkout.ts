/** `/api/public/v1/checkout/*` (server: src/checkout). One cart is shop goods or tickets for one event. */
import type { Amounts, Got } from "../http/api-types.ts";
import { money, publicHttp, read, send, surface } from "./client.ts";

/** The signed-in buyer, if any: no redirect to sign-in from a public page. */
const buyerHttp = surface("/api/account/v1/checkout", { csrfCookie: "pec_account_csrf" });

export type Line = { type: "variant" | "ticket-type"; id: string; qty: number; seatIds?: string[] };
export type Redeem = { codes: string[]; points: number };
export type Cart = { lines: Line[]; code?: string; accessCode?: string; pickup?: boolean; zoneId?: string; redeem?: Redeem };
export type Price = { subtotal: number; discount: number; deliveryFee: number; total: number; vat: number; redeemed?: number; due?: number; fees?: string; error?: string; promotions: { name: string }[] };
export type Buyer = { name: string; phone: string; email?: string };
type WireOrderStatus = Amounts<Got<"/api/public/v1/checkout/orders/{token}">, "amount">;
/** An order can also read "cancelled", which the server's declared union lacks. */
export type OrderStatus = Omit<WireOrderStatus, "status"> & { status: WireOrderStatus["status"] | "cancelled" };

/** With `signedIn`, the account route is used so that points count. */
export const price = async (cart: Cart, signedIn = false) => {
  const p = money(await send<Price>(signedIn ? buyerHttp : publicHttp, signedIn ? "/price" : "/checkout/price", cart), "subtotal", "discount", "deliveryFee", "total", "vat");
  return p.due === undefined ? p : money(p, "redeemed", "due");
};
/** Points and cards of the signed-in buyer; fails quietly for guests. */
export const balance = () => read<Got<"/api/account/v1/checkout/balance">>(buyerHttp, "/balance");
/** Reserves the cart for 10 minutes; the token places and then identifies the order. */
export const hold = (cart: Cart & { queueToken?: string }, key?: string) => send<{ token: string; expiresAt: string }>(publicHttp, "/checkout/hold", cart, key);
export const release = (token: string) => send(publicHttp, "/checkout/release", { token });
export const placeOrder = (body: Cart & { token: string; buyer: Buyer; method: string; area?: string; address?: string; slot?: string }, key?: string, signedIn = false) =>
  send<{ orderRef: string; amount: string }>(signedIn ? buyerHttp : publicHttp, signedIn ? "/orders" : "/checkout/orders", body, key);
export const orderStatus = async (token: string) => money(await read<OrderStatus>(publicHttp, `/checkout/orders/${encodeURIComponent(token)}`), "amount");
export const retryPayment = (token: string, body: { method: string; phone: string }, key?: string) => send(publicHttp, `/checkout/orders/${encodeURIComponent(token)}/retry`, body, key);
