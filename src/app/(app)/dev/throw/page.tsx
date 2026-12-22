"use client";

import { useEffect, useState } from "react";

/** Dev QA: throws after mount so (app)/error.tsx renders inside the shell. */
export default function Throw() {
  const [boom, setBoom] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- deliberate: throw only in the browser, never at prerender
  useEffect(() => setBoom(true), []);
  if (boom) throw new Error("Dev: forced render error");
  return null;
}
