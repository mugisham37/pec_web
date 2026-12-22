import type { Company, Department, Delegation, LoginEvent, Role, RoleSlug, User } from "../../domain/index.ts";
import { ROLE_LABELS as ROLE_NAMES } from "../../domain/people.ts";
import type { OperatingDepartment } from "../../domain/common.ts";
import { APPROVAL_LIMITS } from "../../domain/rules.ts";
import { addDays, at, today } from "../clock.ts";
import { slugify, type Rng } from "./rng.ts";

const T0 = "2024-01-15T09:00:00+02:00";

export const company: Company = {
  id: "pec", createdAt: T0, name: "PEC Ltd", tin: "108220331", fiscalYearStart: 1, address: "KG 7 Ave, Kacyiru, Kigali",
};

export const departments: Department[] = [
  { id: "real-estate", name: "Real estate", createdAt: T0, headId: "usr-jean-bosco-habimana" },
  { id: "events", name: "Events & ticketing", createdAt: T0, headId: "usr-eric-habimana" },
  { id: "ecommerce", name: "E-commerce", createdAt: T0, headId: "usr-olivier-mugenzi" },
  { id: "finance", name: "Finance", createdAt: T0, headId: "usr-diane-kamanzi" },
  { id: "admin", name: "Administration", createdAt: T0, headId: "usr-eric-mugabo" },
];

const ROLE_DESCRIPTIONS: Record<RoleSlug, string> = {
  ceo: "Sees everything and gives final approval on any amount.",
  "system-admin": "Manages people, roles and settings. No money actions.",
  "finance-manager": "Runs finance and approves up to 5,000,000 RWF.",
  accountant: "Records and prepares finance work. Can't approve.",
  "department-manager": "Runs one department and approves its spending up to 2,000,000 RWF.",
  "department-staff": "Works in one department and raises their own requisitions.",
  "door-staff": "Checks in and sells tickets at events.",
  auditor: "Reads everything until their access end date.",
};
export const roles: Role[] = (Object.keys(ROLE_NAMES) as RoleSlug[]).map((id) => ({
  id,
  name: ROLE_NAMES[id],
  description: ROLE_DESCRIPTIONS[id],
  approvalLimit: id in APPROVAL_LIMITS ? (APPROVAL_LIMITS[id] ?? null) : 0,
  system: id === "ceo" || id === "system-admin",
}));

type U = [name: string, role: RoleSlug, title: string, dept?: OperatingDepartment, extra?: Partial<User>];
const PEOPLE: U[] = [
  ["Patrick Nshuti", "ceo", "Chief executive officer"],
  ["Eric Mugabo", "system-admin", "Systems administrator"],
  ["Diane Kamanzi", "finance-manager", "Finance manager"],
  ["Jeanne Uwamahoro", "accountant", "Senior accountant"],
  ["Samuel Niyonzima", "accountant", "Accountant"],
  ["Jean Bosco Habimana", "department-manager", "Property manager", "real-estate"],
  ["Eric Habimana", "department-manager", "Events manager", "events"],
  ["Olivier Mugenzi", "department-manager", "Store manager", "ecommerce"],
  ["Claudine Ingabire", "department-staff", "Leasing officer", "real-estate"],
  ["Theogene Nsengimana", "department-staff", "Maintenance coordinator", "real-estate"],
  ["Ishimwe Kevin", "department-staff", "Property officer", "real-estate", { status: "invited" }],
  ["Divine Uwera", "department-staff", "Rent collector", "real-estate", { status: "invited" }],
  ["Aline Mukamana", "department-staff", "Events coordinator", "events"],
  ["Fabrice Nkusi", "department-staff", "Production lead", "events"],
  ["Moses Iradukunda", "department-staff", "Marketing officer", "events"],
  ["Claudine Kamikazi", "department-staff", "Customer service", "ecommerce", { mfa: false }],
  ["Yvonne Umutoni", "department-staff", "Inventory clerk", "ecommerce"],
  ["Didier Gasana", "department-staff", "Dispatch officer", "ecommerce", { status: "suspended" }],
  ["Ange Uwineza", "department-staff", "Sales associate", "ecommerce"],
  ["Emmanuel Twagira", "door-staff", "Gate supervisor", "events"],
  ["Josiane Mutesi", "door-staff", "Ticket agent", "events"],
  ["Kevin Rukundo", "door-staff", "Ticket agent", "events"],
  ["Mutoni Sandrine", "auditor", "External auditor (EY Rwanda)", undefined, { accessEndsAt: "2027-01-31" }],
  ["Gilbert Karangwa", "auditor", "Internal audit review", undefined, { accessEndsAt: "2026-11-30" }],
  ["Liliane Munyaneza", "accountant", "Payroll accountant"],
];

export const userId = (name: string) => `usr-${slugify(name)}`;

export function buildUsers(rng: Rng): User[] {
  const managers: Partial<Record<OperatingDepartment, string>> = { "real-estate": userId("Jean Bosco Habimana"), events: userId("Eric Habimana"), ecommerce: userId("Olivier Mugenzi") };
  return PEOPLE.map(([name, role, title, department, extra = {}], i) => {
    const slug = slugify(name);
    const managerId =
      role === "ceo" ? undefined
      : role === "department-staff" || role === "door-staff" ? managers[department!]
      : role === "accountant" ? userId("Diane Kamanzi")
      : userId("Patrick Nshuti");
    const status = extra.status ?? "active";
    return {
      id: userId(name),
      slug,
      createdAt: status === "invited" ? at(addDays(today(), -2 - i % 3)) : T0,
      name,
      email: `${slug.split("-")[0]}.${slug.split("-").slice(1).join("")}@pec.rw`,
      phone: `+250 78${i % 10} ${300 + i * 7} ${String(100 + ((i * 37) % 900)).padStart(3, "0")}`,
      role,
      ...(department && { department }),
      title,
      status,
      mfa: extra.mfa ?? role !== "door-staff",
      ...(managerId && { managerId }),
      ...(extra.accessEndsAt && { accessEndsAt: extra.accessEndsAt }),
      ...(status === "active" && { lastLoginAt: at(addDays(today(), -rng.int(0, 4)), `0${rng.int(7, 9)}:${rng.int(10, 59)}`) }),
    } satisfies User;
  });
}

export function buildLogins(rng: Rng, users: User[]): LoginEvent[] {
  return users
    .filter((u) => u.lastLoginAt)
    .flatMap((u, i) => {
      const ok: LoginEvent = { id: `log-${i}-a`, createdAt: u.lastLoginAt!, userId: u.id, at: u.lastLoginAt!, ip: `41.186.${rng.int(1, 254)}.${rng.int(1, 254)}`, device: rng.pick(["Chrome on Windows", "Safari on iPhone", "Chrome on Android", "Edge on Windows"]), success: true };
      return i % 6 === 0 ? [{ ...ok, id: `log-${i}-f`, success: false, at: ok.at.replace(/:(\d\d):/, ":00:"), createdAt: ok.at.replace(/:(\d\d):/, ":00:") }, ok] : [ok];
    });
}

export const delegations: Delegation[] = [
  { id: "dlg-1", createdAt: "2026-12-18T10:00:00+02:00", createdBy: userId("Diane Kamanzi"), fromId: userId("Diane Kamanzi"), toId: userId("Jeanne Uwamahoro"), start: "2026-12-24", end: "2027-01-04" },
];
