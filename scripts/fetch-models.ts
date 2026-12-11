// Verify local copies of pinned model files against the manifests (size + SHA-256) and print what
// still has to be uploaded to the models bucket. Download first (see docs/spikes/<model>.md), then
// run: node scripts/fetch-models.ts
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  SUPERTONIC_FILES,
  SUPERTONIC_REVISION,
} from "../src/engines/supertonic/manifest.ts";

let bad = 0;
for (const f of SUPERTONIC_FILES) {
  const path = `.models/supertonic-3/${f.file}`;
  try {
    const buf = await readFile(path);
    const ok =
      buf.length === f.bytes &&
      createHash("sha256").update(buf).digest("hex") === f.sha256;
    if (!ok) bad++;
    console.log(
      `${ok ? "ok " : "BAD"} supertonic-3/${SUPERTONIC_REVISION}/${f.file}`,
    );
  } catch {
    bad++;
    console.log(`missing ${path}`);
  }
}
process.exit(bad ? 1 : 0);
