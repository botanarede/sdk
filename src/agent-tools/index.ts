/**
 * Agent tool contract entry point — @botanarede/sdk/agent-tools
 *
 * Definitions of the tools an agent can call: names, input and output schemas, side-effect class and required
 * capability. Contracts only: nothing here runs a tool, checks a permission or touches a network. Imports only `zod`.
 */
export {
  AGENT_TOOL_AUDIENCES,
  AGENT_TOOL_EFFECTS,
  AGENT_TOOL_MIN_ROLES,
  type AgentToolAudience,
  type AgentToolDefinition,
  type AgentToolEffect,
  type AgentToolMinRole,
} from "./definition.js";
export { AGENT_TOOL_CATALOGUE, AGENT_TOOL_CONTRACT_VERSION, type AgentToolName } from "./catalogue.js";
export { agentToolJsonSchema, type AgentToolJsonSchema } from "./json-schema.js";
