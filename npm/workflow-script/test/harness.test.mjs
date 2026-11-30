import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runScript, resume, complete, fail, suspend } from "../testing.mjs";
import { StepError } from "../index.mjs";

const onboarding = async (input, ctx) => {
  const ref = ctx.uuid();
  const contact = await ctx.app("crm").run("act-create", { email: input.email }, { id: "create" });
  const answer = await ctx.human.ask({ message: `Approve ${ref}?`, actions: ["approve", "reject"] });
  if (answer.action !== "approve") return { ref, status: "rejected" };
  await ctx.http.post("https://api.example.test/welcome", { contact: contact.data.id }, { connection: "crm" });
  return { ref, status: "done", contact: contact.data.id };
};

test("a run parks at a human step and resumes with the answer, replaying the rest", async () => {
  const calls = [];
  const mock = (step) => {
    calls.push(step.key);
    if (step.op === "human") return suspend();
    if (step.op === "application") return complete({ data: { id: "c-1" } });
    return complete({ status: 200 });
  };
  const first = await runScript(onboarding, { input: { email: "ada@example.com" }, mock });
  assert.equal(first.suspended, true);
  assert.deepEqual(first.suspendedSteps, ["human:1"]);
  assert.deepEqual(calls, ["create", "human:1"]);
  assert.equal(first.steps[0].target, "crm:act-create");

  const done = await resume(first, { input: { email: "ada@example.com" }, mock, resolve: { "human:1": { action: "approve" } } });
  assert.equal(done.ok, true);
  assert.equal(done.output.status, "done");
  assert.equal(done.output.contact, "c-1");
  assert.equal(done.output.ref, first.journal["uuid:1"].output, "ctx.uuid() replays");
  assert.deepEqual(calls, ["create", "human:1", "http:1"], "replayed steps are not sent again");
  assert.equal(done.replayed, 3);
});

test("a failed step throws a StepError the script can catch", async () => {
  const res = await runScript(
    async (input, ctx) => {
      try {
        await ctx.http.get("https://x.test", { connection: "crm" });
      } catch (e) {
        return { isStepError: e instanceof StepError, code: e.code, status: e.status };
      }
    },
    { mock: { http: fail("http.status", "HTTP 503", { status: 503, retryable: true }) } },
  );
  assert.deepEqual(res.output, { isStepError: true, code: "http.status", status: 503 });
});

test("changed code at a journaled step fails the run, even when caught", async () => {
  const first = await runScript(async (i, ctx) => ctx.http.get("https://a.test", { id: "first" }), { mock: () => complete({ status: 200 }) });
  const res = await runScript(
    async (i, ctx) => {
      try {
        await ctx.app("crm").run("x", {}, { id: "first" });
      } catch {
        return "caught";
      }
    },
    { journal: first.journal, mock: () => complete(null) },
  );
  assert.equal(res.ok, false);
  assert.equal(res.error.code, "code.nondeterminism");
});

test("a missing mock fails the step", async () => {
  const res = await runScript(async (i, ctx) => ctx.agent("scorer").run({}), {});
  assert.equal(res.ok, false);
  assert.equal(res.error.code, "mock.missing");
});

test("ctx.map keys items by index", async () => {
  const res = await runScript(
    async (i, ctx) => ctx.map([1, 2, 3], async (n) => (await ctx.http.post("https://x.test", { n })).json.n * 10, { concurrency: 3 }),
    { mock: (step) => complete({ status: 200, json: step.metadata.json }) },
  );
  assert.deepEqual(res.output, [10, 20, 30]);
  assert.deepEqual(res.steps.map((s) => s.key).sort(), ["map:1[0]/http:1", "map:1[1]/http:1", "map:1[2]/http:1"]);
});

test("the CLI runs a script with mocks and saves its journal", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "lowco-script-"));
  writeFileSync(path.join(dir, "main.mjs"), `export default async (input, ctx) => {
  const r = await ctx.http.get("https://x.test/" + input.id);
  const a = await ctx.human.ask({ message: "ok?" });
  return { body: r.json, action: a.action };
};`);
  writeFileSync(path.join(dir, "mocks.mjs"), `export default { http: { status: 200, json: { hello: "world" } }, human: { status: "suspended" } };`);
  const bin = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "bin", "lowco-script.mjs");
  const journal = path.join(dir, "journal.json");
  const first = JSON.parse(execFileSync(process.execPath, [bin, "run", path.join(dir, "main.mjs"), "--input", '{"id":7}',
    "--mocks", path.join(dir, "mocks.mjs"), "--save", journal]).toString());
  assert.equal(first.suspended, false, "a plain object answer is an output, not a suspension");
  writeFileSync(path.join(dir, "mocks.mjs"), `import { suspend } from ${JSON.stringify(path.join(path.dirname(bin), "..", "testing.mjs"))};
export default { http: { status: 200, json: { hello: "world" } }, human: suspend() };`);
  const parked = JSON.parse(execFileSync(process.execPath, [bin, "run", path.join(dir, "main.mjs"), "--input", '{"id":7}',
    "--mocks", path.join(dir, "mocks.mjs"), "--save", journal]).toString());
  assert.deepEqual(parked.suspendedSteps, ["human:1"]);
  const done = JSON.parse(execFileSync(process.execPath, [bin, "run", path.join(dir, "main.mjs"), "--input", '{"id":7}',
    "--journal", journal, "--resolve", '{"human:1":{"action":"yes"}}']).toString());
  assert.deepEqual(done.output, { body: { hello: "world" }, action: "yes" });
});
