import type { Main } from "./index.js";

export interface StepCall {
  key: string;
  op: string;
  metadata: Record<string, any>;
  target: string;
  options: { retry?: unknown; timeout?: number; timeoutMs?: number };
}

export interface StepAnswer {
  status: "completed" | "failed" | "suspended";
  output?: unknown;
  error?: { code: string; message: string; status?: number; retryable?: boolean; details?: Record<string, unknown> };
}

export interface JournalEntry {
  op: string;
  target?: string;
  status: "completed" | "failed" | "suspended";
  output?: unknown;
  error?: StepAnswer["error"];
}

export type Mock = (step: StepCall) => StepAnswer | unknown | Promise<StepAnswer | unknown>;

export interface RunOptions {
  input?: unknown;
  steps?: Record<string, { input?: unknown; output?: unknown }>;
  env?: Record<string, unknown>;
  context?: Record<string, unknown>;
  run?: Record<string, unknown>;
  /** A function, or answers by step key or op. */
  mock?: Mock | Record<string, unknown>;
  journal?: Record<string, JournalEntry>;
}

export interface RunResult {
  ok: boolean;
  output: unknown;
  error?: { kind: "step" | "code" | "internal"; message: string; code?: string; status?: number; retryable?: boolean; details?: unknown; stepKey?: string };
  suspended: boolean;
  suspendedSteps: string[];
  replayed: number;
  logs: Array<{ level: string; message: string; fields?: unknown }>;
  context: Record<string, unknown>;
  /** Every step the run sent to the mock (journaled steps replay without it). */
  steps: StepCall[];
  /** The journal the run left: pass it to resume(). */
  journal: Record<string, JournalEntry>;
  target: unknown;
}

export type ScriptModule = { default?: Main; main?: Main } | Main;

export function complete(output?: unknown): StepAnswer;
export function fail(code: string, message?: string, extra?: { status?: number; retryable?: boolean; details?: Record<string, unknown> }): StepAnswer;
export function suspend(): StepAnswer;
export function runScript(target: ScriptModule, options?: RunOptions): Promise<RunResult>;
export function resume(previous: RunResult, options?: RunOptions & { resolve?: Record<string, unknown>; target?: ScriptModule }): Promise<RunResult>;
