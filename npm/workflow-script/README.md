# @lowcoai/workflow-script

Write Lowco **code workflows**: one script runs a whole business flow, and every call it makes to an application, an agent, HTTP, another workflow, a person or a timer is a **step** the engine runs as a real node, with retries, timeouts, the egress guard, credentials that never enter the script, and a row in the run's history. This package is:

- the `ctx` a code node's script gets, the same file the engine ships into its sandbox;
- its TypeScript types;
- a local harness (`@lowcoai/workflow-script/testing`) and CLI (`lowco-script`) for running scripts with mocked steps, pausing and resuming them.

```js
/** @param {any} input @param {import("@lowcoai/workflow-script").Ctx} ctx */
export default async function main(input, ctx) {
  const contact = await ctx.app("crm").run("act-create-contact", { email: input.email }, { id: "create" });
  const answer = await ctx.human.ask({ message: `Approve ${input.email}?`, actions: ["approve", "reject"] });
  if (answer.action !== "approve") return { status: "rejected" };
  await ctx.http.post("https://api.example.com/welcome", { contact: contact.data.id }, { connection: "crm", retry: true, timeout: 20 });
  return { status: "done", contact: contact.data.id };
}
```

## How a script runs

- **Steps.** `ctx.http`, `ctx.app(alias).run`, `ctx.agent(id).run`, `ctx.workflow(id).run/start`, `ctx.embed`, `ctx.node(key, inputs)`, `ctx.nodes.run(type, metadata)`, `ctx.human.ask`, `ctx.sleep` / `ctx.sleepUntil`. A step resolves to the node's own output: `ctx.app(...).run()` gives the Application node's output, so the response body is under `data`; `ctx.http.*` gives `{ status, ok, headers, text, json }`. Every step takes `{ id, retry, timeout, timeoutMs }`. A failed step throws a `StepError` (`code`, `status`, `retryable`, `details`, `stepKey`) that the script can catch.
- **Connections.** A connection is named by the alias the node declares (`"crm"`); its credentials are added by the engine.
- **Durable.** The steps a node has run are its journal. When the script parks (a person, a long wait, an async job), the run pauses; when the step resolves, the script runs again from the top, and journaled steps return their recorded results instead of running again. Code between steps must make the same calls in the same order. Use `ctx.now()`, `ctx.uuid()`, `ctx.random()` and `ctx.step(name, fn)` instead of `Date.now()`, `Math.random()` and the like. A journaled step called differently fails the run with `code.nondeterminism`.
- **Long and parallel.** Steps that outlast one sandbox run continue in a fresh run automatically. `ctx.map(items, fn, { concurrency })` runs items in parallel with per-item step keys.
- **Also available.** `ctx.log`, `ctx.context.get/set`, `ctx.steps` (earlier nodes' outputs), `ctx.env`, `ctx.run`, `ctx.isReplaying`.
- **Stored functions.** `import slug from "lowco:fn/<function id>@<version>"` imports one of your org's stored functions.

The full reference is in the workflow docs (docs-site: Studio → Workflows → Nodes → Code).

## Testing locally

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { runScript, resume, complete, fail, suspend } from "@lowcoai/workflow-script/testing";
import * as onboarding from "./main.mjs";

test("approval path", async () => {
  const mock = (step) => {
    if (step.op === "human") return suspend();
    if (step.op === "application") return complete({ data: { id: "c-1" } }); // the Application node's output
    return complete({ status: 200 });
  };
  const first = await runScript(onboarding, { input: { email: "ada@example.com" }, mock });
  assert.deepEqual(first.suspendedSteps, ["human:1"]);

  const done = await resume(first, { input: { email: "ada@example.com" }, mock, resolve: { "human:1": { action: "approve" } } });
  assert.equal(done.output.status, "done");
});
```

`mock` is a function `(step) => answer` (step is `{ key, op, metadata, target, options }`), or an object of answers by step key or op. An answer is `complete(output)`, `fail(code, message, { status, retryable })`, `suspend()`, or a plain value, which counts as completed. A run returns `{ ok, output, error, suspended, suspendedSteps, steps, journal, logs, context }`, and `resume()` runs the script again with the journal, as the engine does after a pause.

```sh
npx lowco-script run main.mjs --input '{"email":"ada@example.com"}' --mocks mocks.mjs --save journal.json
npx lowco-script run main.mjs --input '{"email":"ada@example.com"}' --journal journal.json --resolve '{"human:1":{"action":"approve"}}'
```

## Against a real environment

Use the Lowco CLI to push a script into a workflow's code node, lint it, fetch its types, and run the workflow:

```sh
lowco workflow code push <WORKFLOW_ID> --node <NODE_ID> --file main.mjs
lowco workflow code lint --file main.mjs --workflow <WORKFLOW_ID> --node <NODE_ID>
lowco workflow code types --workflow <WORKFLOW_ID> --node <NODE_ID> > ctx.d.ts
lowco workflow workflows run <WORKFLOW_ID> --set email=ada@example.com
```

## Keeping in sync

`index.mjs` and `index.d.ts` are copies of the engine's `coderuntime/js/workflow.mjs` and `workflow.d.ts` in the workflow repo. `npm run sync` refreshes them; `npm test` fails when they are stale (set `LOWCO_WORKFLOW` if the workflow repo is not next to lowco-sdk).
