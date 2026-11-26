// @lowcoai/workflow-script: the `ctx` a code node's script gets, and the
// runner that calls the script. Shipped with every code node run, next to the
// script (docs/code-workflow-plan.md §4).
//
//   export default async function main(input, ctx) { ... }
//
// Every call that runs another node (ctx.http, ctx.app, ctx.agent,
// ctx.workflow, ctx.embed, ctx.node, ctx.nodes.run) is a step: it goes over
// the run's relay socket to the engine, which runs the existing node for it
// (retries, timeouts, egress guard, idempotency key) and records it as a child
// row of the code node. Credentials never enter the sandbox: a connection is
// named by the alias the node declares.
//
// Durable execution (plan §6): the engine ships the steps this node already
// ran in this execution as args.journal, and a step whose key is journaled
// returns its recorded result without running again. A step that parks the
// run (ctx.human.ask, ctx.sleep, an async ctx.app call) answers "suspended":
// the script stops (every later ctx call throws Suspend, whatever it
// catches), the node pauses, and the step's resolution re-runs the script
// from the top, replaying up to there. Code between steps must therefore make
// the same calls in the same order: ctx.now(), ctx.uuid(), ctx.random() and
// ctx.step(name, fn) are journaled for that.
//
// A run never throws to the harness: it returns
//   { ok: true, output, logs, context }
//   | { ok: true, suspended: true, suspendedSteps, logs, context }
//   | { ok: false, error, logs, context }

import http from "node:http";
import crypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";

const MAX_LOGS = 200;
const MAX_LOG_CHARS = 4000;
const STEP_OPTION_KEYS = ["id", "retry", "timeout", "timeoutMs"];

// StepError is a step that failed: the node it ran reported a failure, or the
// engine refused it. `code` is stable (http.status, agent.error,
// unknown_connection, code.budget_exhausted, ...); `status` is the remote's
// HTTP status when there was one.
export class StepError extends Error {
  constructor(message, { code = "step.failed", status, retryable = false, details, stepKey } = {}) {
    super(message);
    this.name = "StepError";
    this.code = code;
    if (status !== undefined) this.status = status;
    this.retryable = !!retryable;
    if (details !== undefined) this.details = details;
    if (stepKey !== undefined) this.stepKey = stepKey;
    this.lowcoKind = "step";
  }
}

// Suspend stops a script whose step parked the run. It is not a failure:
// the node pauses and the script runs again, replaying, once the step
// resolves. Catching it changes nothing.
export class Suspend extends Error {
  constructor(stepKey) {
    super(`the run is suspended at step ${stepKey}`);
    this.name = "Suspend";
    this.stepKey = stepKey;
    this.lowcoKind = "suspend";
  }
}

// Failures no catch can hide: the code no longer matches the execution it
// is replaying.
const FATAL_CODES = new Set(["code.nondeterminism", "code.version_unavailable"]);

// targetOf names what a step acts on, for the journal's nondeterminism check.
function targetOf(op, m) {
  switch (op) {
    case "http": {
      let host = String(m.url || "");
      try {
        host = new URL(host).host;
      } catch {
        /* not absolute: keep it */
      }
      return `${m.method || "GET"} ${host}`;
    }
    case "application":
      return `${m.connection || m.applicationId || ""}:${m.action || ""}`;
    case "agent":
      return String(m.agentId || "");
    case "workflow":
    case "workflow.start":
      return String(m.workflowId || "");
    case "embed":
      return String(m.model || "");
    case "node":
      return String(m.key || "");
    case "nodes.run":
      return String(m.type || "");
    default:
      return "";
  }
}

function jsonValue(v) {
  return v === undefined ? null : JSON.parse(JSON.stringify(v));
}

function relayCall(path, payload) {
  const socketPath = process.env.LOWCO_SOCKET;
  if (!socketPath) {
    return Promise.reject(new StepError("steps are not available in this run (no relay)", { code: "steps_unavailable" }));
  }
  return new Promise((resolve, reject) => {
    const body = Buffer.from(JSON.stringify(payload));
    const req = http.request(
      { socketPath, path, method: "POST", headers: { "content-type": "application/json", "content-length": body.length } },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          let data = null;
          try {
            data = JSON.parse(text);
          } catch {
            /* not JSON */
          }
          if (res.statusCode !== 200) {
            const err = (data && data.error) || {};
            reject(new StepError(err.message || `relay answered ${res.statusCode}`, { code: err.code || "relay_error", stepKey: payload.key }));
            return;
          }
          resolve(data);
        });
      },
    );
    req.on("error", (e) => reject(new StepError(`relay unreachable: ${e.message}`, { code: "relay_unreachable", stepKey: payload.key })));
    req.end(body);
  });
}

const relayTransport = (payload) => relayCall("/step", payload);

function splitOptions(opts) {
  const step = {};
  const rest = {};
  for (const [k, v] of Object.entries(opts || {})) {
    if (STEP_OPTION_KEYS.includes(k)) step[k] = v;
    else rest[k] = v;
  }
  return [step, rest];
}

function frozenCopy(v) {
  if (v === null || v === undefined) return Object.freeze({});
  return Object.freeze(structuredClone(v));
}

export function createContext(args, { logs = [], writes = {}, transport = relayTransport, run } = {}) {
  args = args || {};
  run = run || newRunState();
  const journal = args.journal || {};
  // Replay-aware: while the script is still going through journaled steps,
  // its logs were already written by the run that made those steps.
  let journalLeft = Object.values(journal).filter((e) => e && (e.status === "completed" || e.status === "failed")).length;
  run.replaying = journalLeft > 0;
  function consumed() {
    run.replayed += 1;
    journalLeft -= 1;
    if (journalLeft <= 0) run.replaying = false;
  }

  // Keys are scoped: the root scope, or one per ctx.map item, whose steps
  // are keyed under the item ("map:1[3]/http:1") so concurrent items get
  // the same keys on every run whatever order they interleave in.
  const rootScope = { prefix: "", counters: new Map(), usedKeys: new Set() };
  const scopes = new AsyncLocalStorage();

  // keyFor gives a step its key: "<op>:<n>", or the script's id with #2, #3
  // on repeats. Calls are issued in program order, so keys are stable across
  // runs of the same code with the same input: that is what replay matches.
  function keyFor(op, id) {
    const scope = scopes.getStore() || rootScope;
    let key;
    if (id !== undefined && id !== null && String(id) !== "") {
      key = String(id);
      if (scope.usedKeys.has(key)) {
        let n = 2;
        while (scope.usedKeys.has(`${key}#${n}`)) n += 1;
        key = `${key}#${n}`;
      }
    } else {
      const n = (scope.counters.get(op) || 0) + 1;
      scope.counters.set(op, n);
      key = `${op}:${n}`;
    }
    scope.usedKeys.add(key);
    return scope.prefix + key;
  }

  function fatal(err) {
    if (!run.fatal) run.fatal = err;
    return run.fatal;
  }

  function guard() {
    if (run.fatal) throw run.fatal;
    if (run.suspending) throw new Suspend(run.suspendedSteps[0].key);
  }

  // checkJournal refuses a journaled key that the code now uses for another
  // op or target: the code or its input changed under the execution.
  function checkJournal(key, entry, op, target) {
    if (entry.op === op && (!entry.target || !target || entry.target === target)) return;
    throw fatal(
      new StepError(
        `step ${key} replays ${entry.op}${entry.target ? ` ${entry.target}` : ""} but the code now calls ${op}${
          target ? ` ${target}` : ""
        }: the code or its input changed under a running execution`,
        { code: "code.nondeterminism", stepKey: key, details: { journaled: { op: entry.op, target: entry.target || "" }, now: { op, target } } },
      ),
    );
  }

  // settle turns a step's outcome into its value or its throw. n is the
  // step's issue order: parked steps are reported in it, whichever answer
  // came first.
  function settle(key, res, n) {
    if (res && res.status === "completed") return res.output === undefined ? null : res.output;
    if (res && res.status === "suspended") {
      run.suspending = true;
      if (!run.suspendedSteps.some((s) => s.key === key)) run.suspendedSteps.push({ key, n });
      throw new Suspend(key);
    }
    const e = (res && res.error) || {};
    const err = new StepError(e.message || `step ${key} failed`, {
      code: e.code,
      status: e.status,
      retryable: e.retryable,
      details: e.details,
      stepKey: key,
    });
    if (FATAL_CODES.has(e.code)) throw fatal(err);
    throw err;
  }

  async function step(op, metadata, options = {}) {
    guard();
    metadata = metadata ?? {};
    const key = keyFor(op, options.id);
    const n = ++run.issued;
    const target = targetOf(op, metadata);
    const entry = Object.prototype.hasOwnProperty.call(journal, key) ? journal[key] : null;
    if (entry) {
      checkJournal(key, entry, op, target);
      if (!entry.lazy) {
        if (entry.status !== "suspended") consumed();
        return settle(key, entry, n);
      }
      consumed();
    } else {
      run.replaying = false;
    }
    const opts = {};
    if (options.retry !== undefined) opts.retry = options.retry;
    if (options.timeout !== undefined) opts.timeout = Number(options.timeout);
    if (options.timeoutMs !== undefined) opts.timeoutMs = Number(options.timeoutMs);
    const req = { key, op, metadata, options: opts, target };
    if (run.locals.length) req.locals = run.locals.splice(0);
    return settle(key, await transport(req), n);
  }

  // local journals a value the script makes without a step: the first run
  // records it (sent with the next step), a replay returns the recorded one.
  function local(op, name, make) {
    if (run.fatal) throw run.fatal;
    const key = keyFor(op, name);
    const entry = Object.prototype.hasOwnProperty.call(journal, key) ? journal[key] : null;
    if (entry) {
      checkJournal(key, entry, op, name === undefined ? "" : String(name));
      consumed();
      return entry.output;
    }
    const value = jsonValue(make());
    run.locals.push({ key, op, target: name === undefined ? "" : String(name), output: value });
    return value;
  }

  // ---- http ----
  const request = async (opts) => {
    if (!opts || !opts.url) throw new TypeError("ctx.http.request needs { url }");
    const [stepOpts, o] = splitOptions(opts);
    const method = String(o.method || "GET").toUpperCase();
    const out = await step(
      "http",
      {
        method,
        url: String(o.url),
        headers: o.headers || {},
        query: o.query || {},
        json: o.json,
        body: o.body === undefined ? undefined : String(o.body),
        connection: o.connection,
        throwOnError: o.throwOnError !== false,
      },
      stepOpts,
    );
    return {
      status: out.status,
      ok: out.status >= 200 && out.status < 300,
      headers: out.headers || {},
      text: out.body ?? "",
      json: out.json ?? null,
    };
  };
  const verb = (method) => (url, opts = {}) => request({ ...opts, url, method });
  const withJson = (method) => (url, json, opts = {}) => request({ ...opts, url, method, json });
  const httpApi = Object.freeze({
    request,
    get: verb("GET"),
    delete: verb("DELETE"),
    post: withJson("POST"),
    put: withJson("PUT"),
    patch: withJson("PATCH"),
  });

  // ---- other nodes ----
  // { async: true } lets a long job park the run instead of holding the
  // sandbox: the step suspends until the job calls back.
  const app = (alias) =>
    Object.freeze({
      run: (action, input = {}, options = {}) =>
        step("application", { connection: alias, action, input, async: !!options.async }, options),
    });
  app.run = ({ applicationId, connection, action, input = {} } = {}, options = {}) =>
    step("application", { applicationId, connection, action, input, async: !!options.async }, options);

  const agent = (agentId) =>
    Object.freeze({
      run: ({ query = "", variables, knowledgeFilter } = {}, options = {}) =>
        step("agent", { agentId, query, variables, knowledgeFilter }, options),
    });

  // run waits for the child workflow and returns its output; start only
  // starts it (journaled: a replay never starts it twice) and returns its
  // execution id.
  const workflow = (workflowId) =>
    Object.freeze({
      run: (input = {}, options = {}) => step("workflow", { workflowId, input }, options),
      start: async (input = {}, options = {}) => {
        const out = await step("workflow.start", { workflowId, input }, options);
        const body = (out && out.response) || {};
        const data = (body && body.data) || body;
        return { executionId: (data && data.executionId) || null };
      },
    });

  const embed = ({ model, input, collection, connection } = {}, options = {}) =>
    step("embed", { model, input, collection, connection }, options);

  const node = (key, inputs = {}, options = {}) => {
    const [stepOpts, o] = splitOptions(options);
    return step("node", { key, version: o.version, inputs }, stepOpts);
  };

  const nodes = Object.freeze({
    run: (type, metadata = {}, options = {}) => step("nodes.run", { type, metadata }, options),
  });

  // Steps that park the run: the node pauses until a person answers or the
  // time comes, then the script runs again and the step returns its answer.
  const human = Object.freeze({
    ask: (task = {}, options = {}) => step("human", task, options),
  });
  // A duration is milliseconds (a number) or a string such as "30s", "5m",
  // "2h", "1d".
  const sleep = (duration, options = {}) =>
    step("wait", { duration: typeof duration === "number" ? `${duration}ms` : String(duration) }, options);
  const sleepUntil = (until, options = {}) =>
    step("wait", { until: until instanceof Date ? until.toISOString() : String(until) }, options);

  // ctx.map runs fn(item, index) over items, at most `concurrency` at a
  // time, and resolves to the results in order. Each item's steps are keyed
  // under the item, so the same code replays whatever order items finished
  // in. The first failure stops new items from starting and rejects.
  const map = async (items, fn, options = {}) => {
    if (!Array.isArray(items)) throw new TypeError("ctx.map(items, fn) needs an array");
    if (typeof fn !== "function") throw new TypeError("ctx.map(items, fn) needs a function");
    guard();
    const concurrency = Math.max(1, Math.min(Number(options.concurrency) || 5, 16));
    const mapKey = keyFor("map", options.id);
    const results = new Array(items.length);
    let next = 0;
    let failed = null;
    const worker = async () => {
      while (failed === null && next < items.length) {
        const i = next++;
        const scope = { prefix: `${mapKey}[${i}]/`, counters: new Map(), usedKeys: new Set() };
        try {
          results[i] = await scopes.run(scope, () => fn(items[i], i));
        } catch (e) {
          if (failed === null) failed = e;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
    if (failed !== null) throw failed;
    return results;
  };

  // ---- local ----
  const log = (level) => (message, fields) => {
    if (run.replaying) return;
    if (logs.length >= MAX_LOGS) return;
    const entry = { level, message: String(message).slice(0, MAX_LOG_CHARS) };
    if (fields !== undefined) entry.fields = fields;
    logs.push(entry);
  };
  const snapshot = { ...(args.context || {}) };
  const context = Object.freeze({
    get: (k) => (Object.prototype.hasOwnProperty.call(writes, k) ? writes[k] : snapshot[k]),
    set: (k, v) => {
      writes[String(k)] = v === undefined ? null : structuredClone(v);
    },
  });

  return Object.freeze({
    http: httpApi,
    app,
    agent,
    workflow,
    embed,
    node,
    nodes,
    human,
    sleep,
    sleepUntil,
    map,
    // True while the script is going through steps an earlier run of this
    // node already made (their logs are not repeated).
    get isReplaying() {
      return run.replaying;
    },
    // A connection input for ctx.node / ctx.nodes.run: the engine puts the
    // declared alias's connection id in its place.
    connection: (alias) => Object.freeze({ $connection: String(alias) }),
    log: Object.freeze({ debug: log("debug"), info: log("info"), warn: log("warn"), error: log("error") }),
    context,
    steps: frozenCopy(args.steps),
    env: frozenCopy(args.env),
    run: frozenCopy(args.run),
    // Journaled helpers: the first run records the value, a replay returns
    // it. ctx.step memoises any non-deterministic block; its result must be
    // JSON (it is returned as JSON on the first run too, so both agree).
    step: async (name, fn) => {
      if (typeof fn !== "function") throw new TypeError("ctx.step(name, fn) needs a function");
      if (name === undefined || name === null || String(name) === "") throw new TypeError("ctx.step(name, fn) needs a name");
      guard();
      const key = keyFor("memo", name);
      const entry = Object.prototype.hasOwnProperty.call(journal, key) ? journal[key] : null;
      if (entry) {
        checkJournal(key, entry, "memo", String(name));
        return entry.output;
      }
      const value = jsonValue(await fn());
      run.locals.push({ key, op: "memo", target: String(name), output: value });
      return value;
    },
    now: () => new Date(local("now", undefined, () => new Date().toISOString())),
    uuid: () => local("uuid", undefined, () => crypto.randomUUID()),
    random: () => local("random", undefined, () => Math.random()),
  });
}

function newRunState() {
  return { suspending: false, suspendedSteps: [], fatal: null, locals: [], issued: 0, replaying: false, replayed: 0 };
}

function toError(e) {
  if (e && e.lowcoKind === "step") {
    return {
      kind: "step",
      message: String(e.message || e.name),
      code: e.code ?? "step.failed",
      status: e.status ?? 0,
      retryable: !!e.retryable,
      details: e.details ?? null,
      stepKey: e.stepKey ?? "",
    };
  }
  const message = e && e.message ? String(e.message) : String(e);
  return { kind: "code", message, code: "uncaught", details: { name: e && e.name, stack: trimStack(e && e.stack) } };
}

function trimStack(stack) {
  if (!stack) return null;
  return String(stack).split("\n").slice(0, 8).join("\n");
}

// runWorkflowCode runs the script's main(input, ctx). options.transport
// replaces how steps go out (tests and the local harness).
export async function runWorkflowCode(mod, args, options = {}) {
  args = args || {};
  const logs = [];
  const writes = {};
  const fn = typeof mod.default === "function" ? mod.default : typeof mod.main === "function" ? mod.main : null;
  if (!fn) {
    return {
      ok: false,
      logs,
      context: writes,
      error: { kind: "internal", message: "the code exports no function: write `export default async function main(input, ctx) { ... }`" },
    };
  }
  const run = newRunState();
  const ctx = createContext(args, { logs, writes, transport: options.transport, run });
  let out;
  let thrown;
  try {
    out = await fn(args.input ?? null, ctx);
  } catch (e) {
    thrown = e;
  }
  // Once the code no longer matches its journal, or a step parked the run,
  // what main returned or threw does not count.
  const replayed = run.replayed;
  if (run.fatal) return { ok: false, logs, context: writes, replayed, error: toError(run.fatal) };
  if (run.suspending) {
    const suspendedSteps = run.suspendedSteps.sort((a, b) => a.n - b.n).map((s) => s.key);
    return { ok: true, suspended: true, suspendedSteps, output: null, logs, context: writes, replayed };
  }
  if (thrown !== undefined) return { ok: false, logs, context: writes, replayed, error: toError(thrown) };
  return { ok: true, output: out === undefined ? null : out, logs, context: writes, replayed };
}
