import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
// @ts-expect-error the guard script ships no type declarations
import { CONNECTOR_PATTERNS } from "../../scripts/verify-neutrality.mjs";
import {
  AGENT_TOOL_AUDIENCES,
  AGENT_TOOL_CATALOGUE,
  AGENT_TOOL_CONTRACT_VERSION,
  AGENT_TOOL_EFFECTS,
  AGENT_TOOL_MIN_ROLES,
  agentToolJsonSchema,
  type AgentToolName,
} from "../../src/agent-tools/index.js";
import { describeRegistry } from "../../src/registry/index.js";
import { PageSchema } from "../../src/schema/tenant-config.js";

const here = dirname(fileURLToPath(import.meta.url));

const data = <T>(value: T) => ({ kind: "tenant-data", value });
const draft = {
  dryRun: true,
  version: 3,
  diff: [{ path: "title", before: data("A"), after: data("B") }],
  problems: [],
};
const approval = { approvalId: "approval-1", expiresAt: "2030-01-01T00:00:00Z", diff: draft.diff };
const rows = { items: [{ id: "row-1", fields: data({ name: "Synthetic" }) }] };

/** A fake call of every tool: one accepted input and the output a server would return. */
const FAKES: Record<AgentToolName, { input: unknown; output: unknown }> = {
  "site.get": { input: {}, output: { version: 1, document: data({ site: { title: "Synthetic" } }) } },
  "pages.list": {
    input: { limit: 10 },
    output: { items: [{ pageId: "home", path: "/", title: data("Home") }], nextCursor: "next" },
  },
  "schema.get": {
    input: { componentKeys: ["HeroCarousel"] },
    output: { engineVersion: "1.0.0", manifest: describeRegistry() },
  },
  "collection.items.list": { input: { collection: "events" }, output: rows },
  "page.draft.patch": {
    input: {
      expectedVersion: 3,
      operations: [{ op: "section.setProps", pageId: "home", sectionId: "intro", props: { heading: "Hi" } }],
    },
    output: draft,
  },
  "page.preview": {
    input: { pageId: "home", viewport: "mobile" },
    output: { engineVersion: "1.0.0", html: data("<p>Synthetic</p>") },
  },
  "theme.draft.set": {
    input: { expectedVersion: 3, dryRun: true, operations: [{ op: "theme.setToken", token: "bg", value: "#fff" }] },
    output: draft,
  },
  "collection.items.set": {
    input: { expectedVersion: 3, collection: "events", items: [{ id: "row-1", fields: { name: "Synthetic" } }] },
    output: draft,
  },
  "release.request-publish": { input: { expectedVersion: 3, note: "Please publish" }, output: approval },
  "locale.list": { input: {}, output: { defaultLocale: "en", locales: ["en", "pt-BR"] } },
  "text.get": { input: { locale: "en" }, output: { locale: "en", version: 3, texts: data({ "site.title": "A" }) } },
  "text.set": { input: { expectedVersion: 3, locale: "pt-BR", texts: { "site.title": "A" } }, output: draft },
  "text.apply": { input: { locale: "pt-BR", expectedVersion: 3 }, output: approval },
  "agenda.list": { input: {}, output: rows },
  "menu.list": { input: { cursor: "next" }, output: rows },
  "form.availability": {
    input: { formId: "contact" },
    output: { open: true, options: data({ time: [{ value: "1", label: "Morning" }] }) },
  },
};

function tool(name: AgentToolName) {
  return AGENT_TOOL_CATALOGUE.find((entry) => entry.name === name)!;
}

/** Every property name a JSON Schema declares, at any depth. */
function propertyNames(schema: unknown): string[] {
  if (Array.isArray(schema)) return schema.flatMap(propertyNames);
  if (schema === null || typeof schema !== "object") return [];
  const { properties } = schema as { properties?: Record<string, unknown> };
  return [...Object.keys(properties ?? {}), ...Object.values(schema).flatMap(propertyNames)];
}

describe("agent tool catalogue", () => {
  it("is frozen, versioned and holds exactly the declared tools", () => {
    expect(AGENT_TOOL_CONTRACT_VERSION).toBe(1);
    expect(Object.isFrozen(AGENT_TOOL_CATALOGUE)).toBe(true);
    expect(AGENT_TOOL_CATALOGUE.every((entry) => Object.isFrozen(entry))).toBe(true);
    expect(AGENT_TOOL_CATALOGUE.map((entry) => entry.name)).toEqual(Object.keys(FAKES));
    expect(AGENT_TOOL_CATALOGUE).toHaveLength(16);
  });

  it.each(AGENT_TOOL_CATALOGUE.map((entry) => [entry.name, entry] as const))("%s is fully described", (name, entry) => {
    expect(name).toMatch(/^[A-Za-z0-9_.-]{1,128}$/);
    expect(entry.title).not.toBe("");
    expect(entry.description).not.toBe("");
    expect(AGENT_TOOL_AUDIENCES).toContain(entry.audience);
    expect(AGENT_TOOL_EFFECTS).toContain(entry.effect);
    expect(AGENT_TOOL_MIN_ROLES).toContain(entry.minRole);
    expect(entry.scope).toMatch(/^[a-z]+:[a-z]+$/);
    expect(entry.idempotent).toBe(entry.effect === "read");
  });

  it("offers no write, publish or destructive tool and only anonymous reads to visitors", () => {
    for (const entry of AGENT_TOOL_CATALOGUE) {
      expect(["read", "draft", "request"]).toContain(entry.effect);
      expect(entry.audience).not.toBe("platform");
      expect(entry.minRole === "none").toBe(entry.audience === "visitor");
      if (entry.audience === "visitor") expect(entry.effect).toBe("read");
    }
  });

  it.each(Object.keys(FAKES) as AgentToolName[])("%s accepts its fake call and exports JSON Schema", (name) => {
    expect(tool(name).input.safeParse(FAKES[name].input).error).toBeUndefined();
    expect(tool(name).output.safeParse(FAKES[name].output).error).toBeUndefined();
    expect(tool(name).input.safeParse({ ...(FAKES[name].input as object), extra: true }).success).toBe(false);

    const schema = agentToolJsonSchema(name);
    expect(schema.input).toMatchObject({ type: "object", additionalProperties: false });
    expect(schema.output).toMatchObject({ type: "object", additionalProperties: false });
    expect(propertyNames(schema.input).filter((key) => /tenant|host|domain|url|uri|href/i.test(key))).toEqual([]);
  });

  it("refuses a name that is not in the catalogue", () => {
    expect(() => agentToolJsonSchema("site.delete" as AgentToolName)).toThrow("Unknown agent tool");
  });

  it("enforces size limits", () => {
    const patch = (props: unknown) =>
      tool("page.draft.patch").input.safeParse({
        expectedVersion: 0,
        operations: [{ op: "section.setProps", pageId: "home", sectionId: "intro", props }],
      }).success;
    let deep: unknown = "x";
    for (let level = 0; level < 10; level += 1) deep = { deep };
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(patch({ heading: "x" })).toBe(true);
    expect(patch({ heading: "x".repeat(4_097) })).toBe(false);
    expect(patch({ list: Array.from({ length: 501 }, () => 1) })).toBe(false);
    expect(patch({ deep })).toBe(false);
    expect(patch(cyclic)).toBe(false);
    expect(patch({ run: () => 1 })).toBe(false);

    const texts = Object.fromEntries(Array.from({ length: 501 }, (_, index) => [`ui.${index}`, "x"]));
    expect(tool("text.set").input.safeParse({ expectedVersion: 0, locale: "en", texts }).success).toBe(false);
    expect(tool("pages.list").input.safeParse({ limit: 101 }).success).toBe(false);
    expect(tool("theme.draft.set").input.safeParse({ expectedVersion: 0, operations: [] }).success).toBe(false);
    expect(agentToolJsonSchema("text.set").input).toMatchObject({ properties: { texts: { maxProperties: 500 } } });
  });

  it("accepts every page and section id the site document accepts, up to the size ceiling", () => {
    const calls = (id: string) => [
      tool("pages.list").output.safeParse({ items: [{ pageId: id, path: "/", title: data("T") }] }),
      tool("page.preview").input.safeParse({ pageId: id }),
      tool("page.draft.patch").input.safeParse({
        expectedVersion: 0,
        operations: [{ op: "section.setProps", pageId: id, sectionId: id, props: {} }],
      }),
    ];
    for (const id of ["about.us", "our team", "página", "-draft", "x".repeat(128)]) {
      expect(PageSchema.safeParse({ id, title: "T", route: "/", sections: [{ id, type: "Hero" }] }).success).toBe(true);
      expect(calls(id).map((result) => result.success)).toEqual([true, true, true]);
    }
    for (const id of ["", "x".repeat(129)]) {
      expect(calls(id).map((result) => result.success)).toEqual([false, false, false]);
    }
  });

  it("limits a text key an agent sends to 128 characters", () => {
    const set = (length: number) =>
      tool("text.set").input.safeParse({ expectedVersion: 0, locale: "en", texts: { ["k".repeat(length)]: "x" } });
    expect(set(128).success).toBe(true);
    expect(set(129).success).toBe(false);
    const output = { locale: "en", version: 0, texts: data({ ["k".repeat(129)]: "x" }) };
    expect(tool("text.get").output.safeParse(output).success).toBe(true);
  });

  it("returns people's content only as tenant data", () => {
    expect(tool("text.get").output.safeParse({ locale: "en", version: 1, texts: { a: "b" } }).success).toBe(false);
    const bare = { ...draft, diff: [{ path: "title", after: "B" }] };
    expect(tool("text.set").output.safeParse(bare).success).toBe(false);
  });

  it("names no route, host, environment or storage detail", () => {
    const directory = join(here, "../../src/agent-tools");
    for (const file of readdirSync(directory)) {
      const source = readFileSync(join(directory, file), "utf8");
      for (const { name, pattern } of CONNECTOR_PATTERNS as { name: string; pattern: RegExp }[]) {
        expect(pattern.test(source), `${file}: ${name}`).toBe(false);
      }
    }
  });
});
