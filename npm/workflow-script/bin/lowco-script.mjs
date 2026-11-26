#!/usr/bin/env node
// lowco-script: run a code node's script locally.
//
//   lowco-script run main.mjs [--input '{"a":1}' | --input input.json]
//                             [--mocks mocks.mjs] [--journal journal.json]
//                             [--resolve '{"human:1":{"action":"approve"}}']
//                             [--save journal.json]
//
// mocks.mjs default-exports a mock function (step) => answer, or an object of
// answers by step key or op (see @lowcoai/workflow-script/testing). Without
// mocks every step fails with mock.missing. The result is printed as JSON;
// the exit code is 0 for a completed or suspended run, 1 for a failed one.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runScript } from "../testing.mjs";

function usage(msg) {
  if (msg) console.error(msg);
  console.error("usage: lowco-script run <main.mjs> [--input json|file] [--mocks file.mjs] [--journal file] [--resolve json] [--save file]");
  process.exit(2);
}

function jsonArg(v) {
  if (v === undefined) return undefined;
  if (existsSync(v)) return JSON.parse(readFileSync(v, "utf8"));
  return JSON.parse(v);
}

const [cmd, file, ...rest] = process.argv.slice(2);
if (cmd !== "run" || !file) usage();
const opts = {};
for (let i = 0; i < rest.length; i += 2) {
  const k = rest[i];
  const v = rest[i + 1];
  if (!k.startsWith("--") || v === undefined) usage(`bad argument ${k}`);
  opts[k.slice(2)] = v;
}

const mod = await import(pathToFileURL(path.resolve(file)).href);
let mock = {};
if (opts.mocks) {
  const m = await import(pathToFileURL(path.resolve(opts.mocks)).href);
  mock = m.default ?? m;
}
const journal = jsonArg(opts.journal) || {};
for (const [key, output] of Object.entries(jsonArg(opts.resolve) || {})) {
  journal[key] = { ...(journal[key] || { op: "" }), status: "completed", output };
}
const res = await runScript(mod, { input: jsonArg(opts.input), mock, journal });
if (opts.save) writeFileSync(opts.save, JSON.stringify(res.journal, null, 2));
const { target, ...printable } = res;
console.log(JSON.stringify(printable, null, 2));
process.exit(res.ok ? 0 : 1);
