// @lowcoai/workflow-script/testing — run a code node's script locally, with
// the same SDK the engine ships into the sandbox, its steps answered by your
// mocks instead of the engine.
//
//   import { runScript, resume, complete, fail, suspend } from "@lowcoai/workflow-script/testing";
//   import * as onboarding from "./main.mjs";
//
//   const first = await runScript(onboarding, {
//     input: { email: "ada@example.com" },
//     mock: (step) => step.op === "human" ? suspend() : complete({ id: "c-1" }),
//   });
//   // first.suspended === true, first.suspendedSteps === ["human:1"]
//   const done = await resume(first, { resolve: { "human:1": { action: "approve" } } });
//
// A run records every step it sent to the mock (`steps`) and returns the journal a real
// run would have left (`journal`); resume() runs the script again from the
// top with that journal, as the engine does after a pause, so replayed steps
// are not sent to your mock again. Differences from a real run, by design:
// steps never reach a real node, there is no time budget or segments, and
// ctx.env / ctx.steps / ctx.context are what you pass.

import { runWorkflowCode } from "./index.mjs";

const MARK = Symbol("lowco.stepAnswer");

/** A step that completed with this output. */
export function complete(output) {
  return { [MARK]: true, status: "completed", output: output === undefined ? null : output };
}

/** A step that failed: what the script's StepError carries. */
export function fail(code, message, { status, retryable = false, details } = {}) {
  return { [MARK]: true, status: "failed", error: { code, message: message || code, status, retryable, details } };
}

/** A step that parks the run (a human task, a durable wait, an async job). */
export function suspend() {
  return { [MARK]: true, status: "suspended" };
}

function answerOf(value) {
  if (value && value[MARK]) return value;
  return complete(value);
}

function asModule(target) {
  if (typeof target === "function") return { default: target };
  return target || {};
}

/** Look a step up in a mocks object: by key first, then by op. */
function fromObject(mocks) {
  return (step) => {
    const m = Object.prototype.hasOwnProperty.call(mocks, step.key) ? mocks[step.key] : mocks[step.op];
    if (m === undefined) return fail("mock.missing", `no mock for step ${step.key} (${step.op})`);
    return typeof m === "function" ? m(step) : m;
  };
}

/**
 * Run a script once.
 *
 * options.input    the run's input (main's first argument)
 * options.steps    outputs of earlier nodes (ctx.steps)
 * options.env      ctx.env
 * options.context  the run's global context (ctx.context.get)
 * options.run      ctx.run
 * options.mock     (step) => answer | Promise<answer>, or an object of
 *                  answers by step key or op. An answer is complete(...),
 *                  fail(...), suspend(), or a plain value (completed).
 *                  step is { key, op, metadata, target, options }.
 * options.journal  a previous run's journal (what resume() passes)
 *
 * Resolves to { ok, output, error, suspended, suspendedSteps, logs, context,
 * steps, journal }.
 */
export async function runScript(target, options = {}) {
  const mock = typeof options.mock === "function" ? options.mock : fromObject(options.mock || {});
  const journal = { ...(options.journal || {}) };
  const steps = [];
  const transport = async (req) => {
    for (const l of req.locals || []) {
      journal[l.key] = { op: l.op, target: l.target || "", status: "completed", output: l.output };
    }
    const step = { key: req.key, op: req.op, metadata: req.metadata, target: req.target || "", options: req.options || {} };
    steps.push(step);
    const known = journal[req.key];
    if (known && known.status !== "suspended") return { key: req.key, ...known, replayed: true };
    const answer = answerOf(await mock(step));
    const entry = { op: req.op, target: req.target || "", status: answer.status };
    if (answer.status === "completed") entry.output = answer.output;
    if (answer.status === "failed") entry.error = answer.error;
    journal[req.key] = entry;
    return { key: req.key, status: answer.status, output: answer.output, error: answer.error };
  };
  const args = {
    input: options.input ?? null,
    steps: options.steps || {},
    env: options.env || {},
    context: options.context || {},
    run: options.run || { executionId: "local", workflowId: "local", activityId: "code", label: "code", orgId: "local" },
    journal,
  };
  const res = await runWorkflowCode(asModule(target), args, { transport });
  return { ...res, steps, journal, suspendedSteps: res.suspendedSteps || [], suspended: !!res.suspended, target };
}

/**
 * Run the script again after a pause, as the engine does once the parked
 * steps resolve: options.resolve maps each parked step's key to its answer
 * (a value, complete(...) or fail(...)). Other options are runScript's; the
 * input and mocks of the previous run are not remembered, so pass them again.
 */
export async function resume(previous, options = {}) {
  const journal = { ...(previous.journal || {}) };
  for (const [key, value] of Object.entries(options.resolve || {})) {
    const answer = answerOf(value);
    const prior = journal[key] || {};
    journal[key] = { op: prior.op || "", target: prior.target || "", status: answer.status, output: answer.output, error: answer.error };
  }
  return runScript(options.target || previous.target, { ...options, journal });
}
