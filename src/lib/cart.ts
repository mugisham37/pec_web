"use client";

import { useSyncExternalStore } from "react";
import type { CartItem } from "@/data/public/shop";

/** The cart lives on this device; the server prices it. */
const KEY = "pec:cart";
const EMPTY: CartItem[] = [];
let raw = "";
let items = EMPTY;

function snapshot() {
  const next = localStorage.getItem(KEY) ?? "";
  if (next !== raw) {
    raw = next;
    try {
      items = next ? (JSON.parse(next) as CartItem[]) : EMPTY;
    } catch {
      items = EMPTY;
    }
  }
  return items;
}
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}
function write(next: CartItem[]) {
  localStorage.setItem(KEY, JSON.stringify(next));
  for (const fn of listeners) fn();
}

export const useCart = () => useSyncExternalStore(subscribe, snapshot, () => EMPTY);
export const setQuantity = (variantId: string, quantity: number) =>
  write(snapshot().flatMap((i) => (i.variantId !== variantId ? [i] : quantity > 0 ? [{ ...i, quantity }] : [])));
export function addToCart(item: Omit<CartItem, "quantity">) {
  const all = snapshot();
  write(all.some((i) => i.variantId === item.variantId) ? all.map((i) => (i.variantId === item.variantId ? { ...i, quantity: i.quantity + 1 } : i)) : [...all, { ...item, quantity: 1 }]);
}
export const clearCart = () => write(EMPTY);
