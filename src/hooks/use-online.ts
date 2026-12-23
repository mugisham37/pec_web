"use client";

import { useSyncExternalStore } from "react";


const read = () => navigator.onLine;
function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

/** Browser connectivity; assumed online during SSR. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, read, () => true);
}
