import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { mkdirSync, openSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { API_LOG, API_PORT, CONSOLE, DB, DIR, SERVER_ENV, STATE, WEB_ENV, WEB_PORT } from "./env";

const server = resolve(process.cwd(), "../pec_server");
const need = createRequire(join(server, "package.json"));
/** The web app is built from a copy: a `next build` or `next dev` in the checkout can't pull files from under the run. */
const web = join(tmpdir(), "pec-e2e-web");

function snapshot() {
  rmSync(web, { recursive: true, force: true });
  mkdirSync(web);
  execFileSync("cp", ["-a", "src", "public", "next.config.ts", "tsconfig.json", "package.json", "next-env.d.ts", web]);
  // Hard links are instant; copy when /tmp is another filesystem.
  try {
    execFileSync("cp", ["-al", "node_modules", web], { stdio: "pipe" });
  } catch {
    rmSync(join(web, "node_modules"), { recursive: true, force: true });
    execFileSync("cp", ["-a", "node_modules", web]);
  }
}

async function admin(query: string) {
  const { Client } = need("pg") as { Client: new (o: object) => { connect(): Promise<void>; query(q: string): Promise<unknown>; end(): Promise<void> } };
  const client = new Client({ connectionString: "postgres://pec:pec@localhost:5436/pec" });
  await client.connect();
  try {
    await client.query(query);
  } finally {
    await client.end();
  }
}

async function up(url: string, what: string) {
  for (let i = 0; i < 120; i++) {
    if (await fetch(url, { signal: AbortSignal.timeout(5000) }).then((r) => r.status < 500, () => false)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${what} did not start; see e2e/.run/*.log`);
}

export default async function setup() {
  // Iterating on tests against a stack that is already up.
  if (process.env.E2E_REUSE) return;
  mkdirSync(DIR, { recursive: true });
  // A port already in use would silently test someone else's server.
  for (const port of [API_PORT, WEB_PORT]) if (await fetch(`http://localhost:${port}`).then(() => true, () => false)) throw new Error(`Port ${port} is taken.`);

  await admin(`drop database if exists ${DB} with (force)`);
  await admin(`create database ${DB}`);
  const Redis = need("ioredis").Redis as new (url: string) => { flushdb(): Promise<unknown>; quit(): Promise<unknown> };
  const redis = new Redis(SERVER_ENV.REDIS_URL);
  await redis.flushdb();
  await redis.quit();

  const run = (cmd: string, args: string[], cwd: string, env: object) => execFileSync(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: "pipe" });
  try {
    if (!process.env.E2E_SKIP_BUILD) {
      run("pnpm", ["build"], server, {});
      snapshot();
      run("node", ["node_modules/next/dist/bin/next", "build"], web, WEB_ENV); // rewrites bake API_ORIGIN in; types are `pnpm typecheck`'s job
    }
    run("node", ["migrate.mjs"], server, SERVER_ENV);
    run("pnpm", ["seed:browser"], server, { ...SERVER_ENV, NODE_ENV: "test", E2E_STATE: STATE });
  } catch (e) {
    const err = e as { stdout?: Buffer; stderr?: Buffer };
    throw new Error(`setup failed:\n${String(err.stdout).slice(-4000)}\n${String(err.stderr).slice(-4000)}`);
  }

  const children: ChildProcess[] = [];
  const start = (name: string, args: string[], cwd: string, env: object) => {
    const log = openSync(join(DIR, `${name}.log`), "w");
    // Its own process group, so teardown stops exactly this tree.
    children.push(spawn("node", args, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", log, log], detached: true }));
  };
  const teardown = async () => {
    for (const child of children) if (child.exitCode === null && child.pid) process.kill(-child.pid, "SIGTERM");
    await new Promise((r) => setTimeout(r, 1500));
    for (const child of children) if (child.exitCode === null && child.signalCode === null && child.pid) process.kill(-child.pid, "SIGKILL");
    if (!process.env.E2E_KEEP_DB) await admin(`drop database if exists ${DB} with (force)`);
  };
  try {
    start(API_LOG.slice(DIR.length + 1, -4), ["dist/main.js"], server, SERVER_ENV);
    start("worker", ["dist/worker.js"], server, SERVER_ENV);
    start("web", ["node_modules/next/dist/bin/next", "start", "-p", String(WEB_PORT)], web, WEB_ENV);
    await up(`http://localhost:${API_PORT}/health`, "API");
    await up(`${CONSOLE}/sign-in`, "Web");
  } catch (e) {
    await teardown();
    throw e;
  }
  return teardown;
}
