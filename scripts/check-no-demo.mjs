/** After `next build`: fails when an api-mode build still carries the demo seed. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const marker = /DEMO_MARKER = "([^"]+)"/.exec(readFileSync("src/data/seed/index.ts", "utf8"))?.[1];
if (!marker) throw new Error("DEMO_MARKER is missing from src/data/seed/index.ts");
if (!existsSync(".next/required-server-files.json")) throw new Error("No .next build found. Run `next build` first.");

const { config } = JSON.parse(readFileSync(".next/required-server-files.json", "utf8"));
if (config.env?.NEXT_PUBLIC_DATA_SOURCE !== "api") {
  console.log("check-no-demo: demo build, skipped.");
  process.exit(0);
}

const hits = ["static", "server"].flatMap((dir) =>
  readdirSync(join(".next", dir), { recursive: true })
    .filter((f) => /\.(js|html|rsc|json)$/.test(f))
    .map((f) => join(".next", dir, f))
    .filter((f) => readFileSync(f, "utf8").includes(marker)),
);
if (hits.length) {
  console.error(`check-no-demo: demo seed found in the api build:\n${hits.join("\n")}`);
  process.exit(1);
}
console.log("check-no-demo: ok");
