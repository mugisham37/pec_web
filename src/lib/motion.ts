import type { Transition, Variants } from "motion/react";

/** One easing and three durations for the whole app (mirrors --ease-standard / --duration-* in globals.css). */
export const ease = [0.2, 0, 0, 1] as const;
export const duration = { fast: 0.15, base: 0.2, panel: 0.28 } as const;

export const transition: Record<keyof typeof duration, Transition> = {
  fast: { duration: duration.fast, ease },
  base: { duration: duration.base, ease },
  panel: { duration: duration.panel, ease },
};

/** Rows entering/leaving a list (approval queue, notifications, toasts of rows). */
export const listItem: Variants = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: transition.base },
  exit: { opacity: 0, x: -12, transition: transition.fast },
};

/** Content swapping inside a pane (next approval loads, tab change). */
export const fadeSwap: Variants = {
  initial: { opacity: 0, y: 4 },
  animate: { opacity: 1, y: 0, transition: transition.base },
  exit: { opacity: 0, transition: transition.fast },
};

/** Cards: lift on hover, settle on press. */
export const hoverLift = {
  whileHover: { y: -2 },
  whileTap: { y: 0 },
  transition: transition.fast,
} as const;
