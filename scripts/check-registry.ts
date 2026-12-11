// Usage: node scripts/check-registry.ts [--require-samples]
// Runs before the build and in CI. Exits 1 with every problem listed.
import { readFileSync } from "node:fs";
import { checkRegistry } from "./lib/registry-check.ts";

const file = new URL("../registry/models.json", import.meta.url);
const data = JSON.parse(readFileSync(file, "utf8"));
const errors = checkRegistry(data, {
  requireSamples: process.argv.includes("--require-samples"),
});

if (errors.length) {
  console.error(`Registry check failed (${errors.length}):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
const n = (data.models as unknown[]).length;
console.log(`Registry OK: ${n} models.`);
