// The code node's SDK and its types are owned by the workflow engine, which
// ships them into every code node run (workflow-core/.../coderuntime/js in
// the workflow repo). This copies them into the package, so what a developer
// tests locally is what runs.
//
//   node scripts/sync.mjs           copy
//   node scripts/sync.mjs --check   fail if the copies are stale
//
// LOWCO_WORKFLOW is the workflow repo; it defaults to a checkout next to
// lowco-sdk.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const workflow = process.env.LOWCO_WORKFLOW || path.join(root, "..", "..", "..", "workflow");
const source = path.join(workflow, "workflow-core", "services", "workflow", "coderuntime", "js");

const MODULE_OPEN = 'declare module "@lowcoai/workflow-script" {';

// The engine's declarations are an ambient module (the editor loads them as a
// lib); a package's types are the module itself, so unwrap the block.
function unwrapModule(s) {
  const open = s.indexOf(MODULE_OPEN);
  const close = s.lastIndexOf("}");
  if (open < 0 || close < open) throw new Error(`workflow.d.ts no longer has ${MODULE_OPEN}; update scripts/sync.mjs`);
  const header = s.slice(0, open);
  const body = s
    .slice(open + MODULE_OPEN.length, close)
    .split("\n")
    .map((l) => (l.startsWith("  ") ? l.slice(2) : l))
    .join("\n")
    .trim();
  return `${header.trimEnd()}\n\n${body}\n`;
}

const copies = [
  { from: "workflow.mjs", to: "index.mjs", transform: (s) => s },
  { from: "workflow.d.ts", to: "index.d.ts", transform: unwrapModule },
];

const check = process.argv.includes("--check");
if (!existsSync(source)) {
  console.error(`engine sources not found at ${source}`);
  process.exit(check ? 0 : 1); // a published copy has nothing to compare against
}
let stale = 0;
for (const c of copies) {
  const want = c.transform(readFileSync(path.join(source, c.from), "utf8"));
  const target = path.join(root, c.to);
  const have = existsSync(target) ? readFileSync(target, "utf8") : null;
  if (have === want) continue;
  if (check) {
    console.error(`${c.to} differs from the engine's ${c.from}: run npm run sync`);
    stale++;
  } else {
    writeFileSync(target, want);
    console.log(`updated ${c.to}`);
  }
}
process.exit(stale ? 1 : 0);
