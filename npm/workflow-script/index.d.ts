// Types of @lowcoai/workflow-script: the ctx a code node's script gets.
// The engine serves this file with per-node declarations merged in
// (POST /v1/wf/code/types): the node's connection aliases, the org's
// workflows and custom nodes. In plain JS, type main with JSDoc:
//
//   /** @param {any} input @param {import("@lowcoai/workflow-script").Ctx} ctx */
//   export default async function main(input, ctx) { ... }

/** The node's declared connections, by alias (filled in per node). */
export interface Connections {}
/** The org's workflows, by id (filled in per node). */
export interface Workflows {}
/** The org's custom nodes, by key, with their inputs (filled in per node). */
export interface Nodes {}

type KeyOr<T, Fallback> = [keyof T] extends [never] ? Fallback : Extract<keyof T, string>;
export type ConnectionAlias = KeyOr<Connections, string>;
export type WorkflowId = KeyOr<Workflows, string>;
export type NodeKey = KeyOr<Nodes, string>;
export type NodeInputs<K> = K extends keyof Nodes ? Nodes[K] : Record<string, unknown>;

/** Options every step takes. */
export interface StepOptions {
  /** The step's key in the journal; defaults to "<op>:<n>". Give one to keep keys stable when code changes around the step. */
  id?: string;
  /** Retry, shaped like a node's advancedSettings.retry; `true` for the defaults. */
  retry?: boolean | { enabled?: boolean; maxRetries?: number; backoffStrategy?: "fixed" | "exponential"; delaySeconds?: number; idempotent?: boolean };
  /** Per-attempt timeout in seconds. */
  timeout?: number;
  /** Per-attempt timeout in milliseconds. */
  timeoutMs?: number;
}

export interface HttpRequest extends StepOptions {
  url: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
  headers?: Record<string, string>;
  query?: Record<string, string | number | boolean>;
  json?: unknown;
  body?: string;
  /** A declared connection whose credentials the engine adds (they never enter the sandbox). */
  connection?: ConnectionAlias;
  /** Throw a StepError (code "http.status") on a non-2xx answer. Default true. */
  throwOnError?: boolean;
}

export interface HttpResponse<T = any> {
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  text: string;
  json: T | null;
}

export interface HttpClient {
  request<T = any>(req: HttpRequest): Promise<HttpResponse<T>>;
  get<T = any>(url: string, options?: Omit<HttpRequest, "url" | "method">): Promise<HttpResponse<T>>;
  delete<T = any>(url: string, options?: Omit<HttpRequest, "url" | "method">): Promise<HttpResponse<T>>;
  post<T = any>(url: string, json?: unknown, options?: Omit<HttpRequest, "url" | "method" | "json">): Promise<HttpResponse<T>>;
  put<T = any>(url: string, json?: unknown, options?: Omit<HttpRequest, "url" | "method" | "json">): Promise<HttpResponse<T>>;
  patch<T = any>(url: string, json?: unknown, options?: Omit<HttpRequest, "url" | "method" | "json">): Promise<HttpResponse<T>>;
}

export interface AppStepOptions extends StepOptions {
  /** Let a long job park the run until it calls back, instead of holding the sandbox. */
  async?: boolean;
}

export interface AppClient {
  /** Runs an action of the connection's application by action id. */
  run<T = any>(action: string, input?: Record<string, unknown>, options?: AppStepOptions): Promise<T>;
}

export interface AgentClient {
  run<T = any>(req?: { query?: string; variables?: Record<string, unknown>; knowledgeFilter?: Record<string, unknown> }, options?: StepOptions): Promise<T>;
}

export interface WorkflowClient {
  /** Runs the workflow and waits for its output. */
  run<T = any>(input?: Record<string, unknown>, options?: StepOptions): Promise<T>;
  /** Starts the workflow without waiting; journaled, so a replay never starts it twice. */
  start(input?: Record<string, unknown>, options?: StepOptions): Promise<{ executionId: string | null }>;
}

export interface HumanTaskAction {
  text: string;
  value: string;
}

export interface HumanTask {
  message: string;
  assignedTo?: string;
  actions?: Array<string | HumanTaskAction>;
  /** Channel delivery, as the Human Task node configures it; its body must embed {{humanTask.callbackToken}}. */
  delivery?: Record<string, unknown>;
}

export interface HumanAnswer {
  action: string;
  performedAt: string;
  performedBy?: string;
  taskId?: string;
}

export interface WaitResult {
  resumedBy: "timer" | "timeout" | "manual" | "event" | string;
  resumedAt?: string;
  [k: string]: unknown;
}

/** A connection input of ctx.node / ctx.nodes.run: the engine puts the alias's connection id in its place. */
export interface ConnectionRef {
  $connection: ConnectionAlias;
}

export interface Logger {
  debug(message: string, fields?: Record<string, unknown>): void;
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
}

export interface Ctx {
  /** HTTP through the engine: egress-checked, credentials from a declared connection. */
  readonly http: HttpClient;
  /** An application action through a declared connection. */
  app: ((alias: ConnectionAlias) => AppClient) & {
    run<T = any>(req: { applicationId?: string; connection?: ConnectionAlias; action: string; input?: Record<string, unknown> }, options?: AppStepOptions): Promise<T>;
  };
  agent(agentId: string): AgentClient;
  workflow(workflowId: WorkflowId): WorkflowClient;
  embed<T = any>(req: { model?: string; input: string; collection?: string; connection?: ConnectionAlias }, options?: StepOptions): Promise<T>;
  /** Runs one of the org's custom nodes by key. */
  node<K extends NodeKey, T = any>(key: K, inputs?: NodeInputs<K>, options?: StepOptions & { version?: number }): Promise<T>;
  readonly nodes: {
    /** Runs any step-capable node type with its metadata (http, application, aiAgent, subflow, embedding, custom, log, humanTask, wait). */
    run<T = any>(type: string, metadata?: Record<string, unknown>, options?: StepOptions): Promise<T>;
  };
  readonly human: {
    /** Parks the run until a person answers; the script then runs again and this returns the answer. */
    ask(task: HumanTask, options?: StepOptions): Promise<HumanAnswer>;
  };
  /** Waits; up to 5 s inside the run, longer ones park the run. A number is milliseconds; strings take ms, s, m, h, d. */
  sleep(duration: number | string, options?: StepOptions): Promise<WaitResult>;
  sleepUntil(until: Date | string, options?: StepOptions): Promise<WaitResult>;
  /** fn over items, at most `concurrency` at a time (default 5, max 16); each item's steps are keyed under the item. */
  map<I, O>(items: I[], fn: (item: I, index: number) => Promise<O>, options?: { concurrency?: number; id?: string }): Promise<O[]>;
  connection(alias: ConnectionAlias): ConnectionRef;
  readonly log: Logger;
  readonly context: { get(key: string): unknown; set(key: string, value: unknown): void };
  /** Outputs of the nodes before this one. */
  readonly steps: Readonly<Record<string, { input?: any; output?: any }>>;
  readonly env: Readonly<Record<string, any>>;
  readonly run: Readonly<{ executionId: string; workflowId: string; activityId: string; label: string; orgId: string }>;
  /** True while the script goes through steps an earlier run of this node already made. */
  readonly isReplaying: boolean;
  /** Memoises a non-deterministic block; its result must be JSON. */
  step<T>(name: string, fn: () => T | Promise<T>): Promise<T>;
  /** Journaled clock, uuid and random: the same values on every replay. */
  now(): Date;
  uuid(): string;
  random(): number;
}

/** A step that failed: the node it ran reported a failure, or the engine refused it. */
export class StepError extends Error {
  readonly code: string;
  readonly status?: number;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;
  readonly stepKey?: string;
}

/** Thrown when a step parks the run; catching it changes nothing. */
export class Suspend extends Error {
  readonly stepKey: string;
}

export type Main = (input: any, ctx: Ctx) => unknown | Promise<unknown>;
