import type { User } from "../domain/index.ts";
import { homeFor } from "./auth.ts";
import type { DB } from "./db.ts";
import { startPages } from "./rules/profile.ts";

/**
 * Sign-in landing: the start page the user saved in Display settings (if they may still open it),
 * else the role default from `homeFor`. Unsaved preferences never override the role default.
 */
export function startPageFor(db: Pick<DB, "preferences">, user: User): string {
  const saved = db.preferences.find((p) => p.userId === user.id)?.display.startPage;
  return saved && startPages(user).some((p) => p.value === saved) ? saved : homeFor(user);
}
