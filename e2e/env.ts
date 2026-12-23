import { join } from "node:path";

export const DIR = join(process.cwd(), "e2e", ".run");
export const STATE = join(DIR, "state.json");
export const API_LOG = join(DIR, "api.log");
export const DB = "pec_browser";
export const DATABASE_URL = `postgres://pec:pec@localhost:5436/${DB}`;
export const WEB_PORT = 3200;
export const API_PORT = 4200;
export const CONSOLE = `http://localhost:${WEB_PORT}`;
export const SITE = `http://site.localhost:${WEB_PORT}`;
export const ADMIN = `http://admin.localhost:${WEB_PORT}`;

/** Simulators and dev secrets; its own database and Redis index. */
export const SERVER_ENV = {
  NODE_ENV: "development",
  DATABASE_URL,
  REDIS_URL: "redis://localhost:6382/9",
  PORT: String(API_PORT),
  THROTTLE_LIMIT: "100000",
  APP_ORIGIN: CONSOLE,
  SITE_ORIGIN: SITE,
  CORS_ORIGINS: [CONSOLE, SITE, ADMIN].join(","),
};
export const WEB_ENV = { NEXT_PUBLIC_COMPANY_SLUG: "pec", API_ORIGIN: `http://localhost:${API_PORT}`, SITE_HOST: `site.localhost:${WEB_PORT}`, ADMIN_HOST: `admin.localhost:${WEB_PORT}` };
