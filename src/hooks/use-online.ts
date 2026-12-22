"use client";

import { useSyncExternalStore } from "react";

/** Dev flag that makes the app behave as offline (check-in queue, box-office cash only). */
export const OFFLINE_FLAG = "pec:offline";
const EVT = "pec:offline-change";

const read = () => typeof navigator !== "undefined" && navigator.onLine && localStorage.getItem(OFFLINE_FLAG) !== "1";
function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Browser connectivity, AND the dev "Simulate offline" switch; assumed online during SSR. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, read, () => true);
}

export function setSimulatedOffline(off: boolean) {
  if (off) localStorage.setItem(OFFLINE_FLAG, "1");
  else localStorage.removeItem(OFFLINE_FLAG);
  window.dispatchEvent(new Event(EVT));
}
