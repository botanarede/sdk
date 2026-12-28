import type { z } from "zod";

/** Who a tool is offered to. */
export const AGENT_TOOL_AUDIENCES = Object.freeze(["tenant", "visitor", "platform"] as const);

/** What calling a tool does: the side-effect class. */
export const AGENT_TOOL_EFFECTS = Object.freeze([
  "read",
  "draft",
  "write",
  "publish",
  "request",
  "destructive",
] as const);

/** The lowest role a tool is meant for, from `none` (an anonymous visitor) up to `owner`. */
export const AGENT_TOOL_MIN_ROLES = Object.freeze(["none", "viewer", "editor", "owner"] as const);

export type AgentToolAudience = (typeof AGENT_TOOL_AUDIENCES)[number];
export type AgentToolEffect = (typeof AGENT_TOOL_EFFECTS)[number];
export type AgentToolMinRole = (typeof AGENT_TOOL_MIN_ROLES)[number];

/**
 * The description of one tool an agent can call. It is a definition only: `audience`, `minRole`, `scope` and `effect`
 * tell a server what to check, and none of them is a control. The server decides every call and validates every input.
 */
export interface AgentToolDefinition<
  Input extends z.ZodType = z.ZodType,
  Output extends z.ZodType = z.ZodType,
  Name extends string = string,
> {
  /** Dotted `resource.verb` name using only `A-Z`, `a-z`, `0-9`, `_`, `.` and `-`, at most 128 characters. */
  readonly name: Name;
  readonly title: string;
  readonly description: string;
  readonly input: Input;
  readonly output: Output;
  readonly audience: AgentToolAudience;
  readonly minRole: AgentToolMinRole;
  /** The capability word a credential needs, such as `site:read`. */
  readonly scope: string;
  readonly effect: AgentToolEffect;
  /** True when repeating the same call has no further effect. */
  readonly idempotent: boolean;
}
