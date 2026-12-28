import { z } from "zod";
import { AGENT_TOOL_CATALOGUE, type AgentToolName } from "./catalogue.js";

export interface AgentToolJsonSchema {
  readonly input: Record<string, unknown>;
  readonly output: Record<string, unknown>;
}

/**
 * The JSON Schema (draft 2020-12) of one tool's input and output. Limits that JSON Schema cannot express, such as the
 * depth of a free-form value, are enforced only by the Zod schemas. Throws on a name that is not in the catalogue.
 */
export function agentToolJsonSchema(name: AgentToolName): AgentToolJsonSchema {
  const definition = AGENT_TOOL_CATALOGUE.find((entry) => entry.name === name);
  if (!definition) throw new Error(`Unknown agent tool: ${name}`);
  return {
    input: z.toJSONSchema(definition.input, { io: "input" }) as Record<string, unknown>,
    output: z.toJSONSchema(definition.output, { io: "input" }) as Record<string, unknown>,
  };
}
