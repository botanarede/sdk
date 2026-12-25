import type { CapabilityEntry, CapabilityId } from "./catalogue.js";
import type { ConnectorErrorCode } from "./errors.js";
import type { ConnectorContext } from "./fetch.js";

/**
 * Capability catalogue of the model-gateway port. Append-only. The task (for example `extract` or `draft`) is a
 * typed input field of `model.completions.create`, never a separate id.
 */
export const MODEL_CAPABILITIES = [
  { id: "model.completions.create", effect: "read" },
] as const satisfies readonly CapabilityEntry[];

/** The id of a capability in `MODEL_CAPABILITIES`. */
export type ModelCapabilityId = (typeof MODEL_CAPABILITIES)[number]["id"];

/**
 * What the host builds for one model run: the instructions, the text to work on, the schema the output must follow
 * and the output bound. The SDK defines only the shape; the values come from the host.
 */
export interface ModelRunInput {
  readonly instructions: string;
  readonly text: string;
  readonly outputSchema: Readonly<Record<string, unknown>>;
  readonly maxOutputTokens: number;
}

/** One model run: a task name, a registered schema id, its input and the time allowed for the attempt. */
export interface ModelRunRequest {
  readonly task: string;
  readonly schemaId: string;
  readonly input: ModelRunInput;
  readonly timeoutMs: number;
}

/**
 * A run answers the parsed JSON output (`ok`, not validated by the port) or one of the closed provider-answer
 * codes. It never carries provider text, the instructions or the input.
 */
export type ModelRunResult = { readonly kind: "ok"; readonly output: unknown } | { readonly kind: ConnectorErrorCode };

/**
 * The model-gateway port an adapter implements. `run` makes one attempt, never throws for a provider answer and
 * never retries inside the adapter.
 */
export interface ModelGatewayPort<
  S extends object = Record<string, unknown>,
  C extends object = Record<string, unknown>,
> {
  capabilities(): readonly CapabilityId[];
  run(context: ConnectorContext<S, C>, request: ModelRunRequest): Promise<ModelRunResult>;
}
