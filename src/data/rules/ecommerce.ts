/** Pure ecommerce rules. No I/O. */
import type { User } from "../../domain/index.ts";

/** Cost, margin and profit are for managers and finance, not shop staff. */
export const seesCost = (u: Pick<User, "role">) =>
  u.role !== "department-staff" && u.role !== "door-staff";

/** Payment terms for shop orders billed by invoice. */
export const ORDER_INVOICE_DAYS = 14;
