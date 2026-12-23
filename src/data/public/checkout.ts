/** `/api/public/v1/checkout/*` (server: src/checkout). One cart is shop goods or tickets for one event. */
import { money, publicHttp, read, send } from "./client.ts";

export type Line = { type: "variant" | "ticket-type"; id: string; qty: number; seatIds?: string[] };
export type Cart = { lines: Line[]; code?: string; accessCode?: string; pickup?: boolean; zoneId?: string };
export type Price = { subtotal: number; discount: number; deliveryFee: number; total: number; vat: number; fees?: string; error?: string; promotions: { name: string }[] };
export type Buyer = { name: string; phone: string; email?: string };
export type OrderStatus = {
  orderRef: string;
  amount: number;
  status: "pending" | "paid" | "expired" | "cancelled";
  expiresAt: string;
  payment?: { id: string; status: "created" | "pending" | "succeeded" | "failed" | "expired" | "cancelled"; redirectUrl?: string };
};

export const price = async (cart: Cart) => money(await send<Price>(publicHttp, "/checkout/price", cart), "subtotal", "discount", "deliveryFee", "total", "vat");
/** Reserves the cart for 10 minutes; the token places and then identifies the order. */
export const hold = (cart: Cart & { queueToken?: string }, key?: string) => send<{ token: string; expiresAt: string }>(publicHttp, "/checkout/hold", cart, key);
export const release = (token: string) => send(publicHttp, "/checkout/release", { token });
export const placeOrder = (body: Cart & { token: string; buyer: Buyer; method: string; area?: string; address?: string; slot?: string }, key?: string) =>
  send<{ orderRef: string }>(publicHttp, "/checkout/orders", body, key);
export const orderStatus = async (token: string) => money(await read<OrderStatus>(publicHttp, `/checkout/orders/${encodeURIComponent(token)}`), "amount");
