/**
 * One open SidePanel with an unsaved form registers here; row clicks / panel-param changes go
 * through `guardPanel` so the user is asked "Discard changes?" before the panel swaps or closes.
 */
type Ask = (go: () => void) => void;
let ask: Ask | null = null;

export function registerPanelGuard(fn: Ask | null) {
  ask = fn;
}

/** Runs `go` now, or after the dirty panel's "Discard changes?" is confirmed. */
export function guardPanel(go: () => void) {
  if (ask) ask(go);
  else go();
}

/** True while a dirty form is registered (links use it to decide whether to intercept). */
export function hasPanelGuard() {
  return ask !== null;
}
