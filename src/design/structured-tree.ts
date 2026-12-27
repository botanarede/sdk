import { z } from "zod";
import {
  describeRegistry,
  type ComponentContract,
  type ComponentRegistry,
  type ContractMap,
} from "../registry/index.js";
import type { RegistryDesignManifest } from "../registry/design-manifest.js";
import { validateJsonSchemaValue } from "./json-schema.js";
import {
  DesignPatchSchema,
  inspectDesignValue,
  MAX_DESIGN_IDENTIFIER_LENGTH,
  MAX_DESIGN_PATCH_OPERATIONS,
  type DesignPatchOperation,
  type DesignProblem,
  type DesignProblemCode,
} from "./patch.js";
import {
  DESIGN_ADAPTER_ID_PATTERN,
  DESIGN_SOURCE_CONTRACT_VERSION,
  type DesignSourceAdapter,
  type DesignSourceContext,
  type DesignSourceResult,
  type DesignSourceTarget,
} from "./source-adapter.js";

export const STRUCTURED_TREE_ADAPTER_ID = "structured-tree";

interface StructuredNode {
  readonly type: string;
  readonly props?: Record<string, unknown>;
  readonly children?: readonly StructuredNode[];
}

const StructuredTreeNodeSchema: z.ZodType<StructuredNode> = z.lazy(() =>
  z
    .object({
      type: z.string().min(1).max(MAX_DESIGN_IDENTIFIER_LENGTH),
      props: z.record(z.string(), z.unknown()).optional(),
      children: z.array(StructuredTreeNodeSchema).max(MAX_DESIGN_PATCH_OPERATIONS).optional(),
    })
    .strict(),
);

const StructuredTreeInputSchema = z.union([
  StructuredTreeNodeSchema,
  z.array(StructuredTreeNodeSchema).max(MAX_DESIGN_PATCH_OPERATIONS),
]);

interface FlatNode {
  readonly node: StructuredNode;
  readonly path: readonly (string | number)[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function pathString(path: readonly (string | number)[]): string {
  return path.reduce<string>(
    (result, part) => (typeof part === "number" ? `${result}[${part}]` : `${result ? "." : ""}${part}`),
    "",
  );
}

function problem(code: DesignProblemCode, path: readonly (string | number)[], message: string): DesignProblem {
  return { code, path: pathString(path), message };
}

function isManifest(value: unknown): value is RegistryDesignManifest {
  return isRecord(value) && typeof value.version === "string" && isRecord(value.components);
}

function contractMapOf(registry: ComponentRegistry | ContractMap): ContractMap | undefined {
  const candidate = registry as unknown as ComponentRegistry;
  if (isRecord(registry) && typeof candidate.get === "function") {
    const source = candidate;
    const entries: Record<string, ComponentContract> = {};
    for (const key of source.keys()) {
      const contract = source.get(key);
      if (contract) entries[key] = contract;
    }
    return entries;
  }
  if (isRecord(registry)) return registry as ContractMap;
  return undefined;
}

let defaultManifest: RegistryDesignManifest | undefined;
function fallbackManifest(): RegistryDesignManifest {
  defaultManifest ??= describeRegistry();
  return defaultManifest;
}

interface ResolvedContext {
  readonly manifest: RegistryDesignManifest;
  readonly manifestVersion: string;
  readonly contracts?: ContractMap;
}

function resolveContext(context: DesignSourceContext | undefined): ResolvedContext | DesignProblem[] {
  const raw = context as unknown;
  if (raw === undefined || raw === null) {
    return { manifest: fallbackManifest(), manifestVersion: fallbackManifest().version };
  }
  if (isManifest(raw)) {
    return { manifest: raw, manifestVersion: raw.version };
  }
  if (!isRecord(raw)) return [problem("INVALID_INPUT", ["context"], "Context must be an object")];

  const explicitManifest = raw.manifest;
  const contracts = raw.contracts ?? raw.registry;
  let contractMap: ContractMap | undefined;
  if (contracts !== undefined) {
    contractMap = contractMapOf(contracts as ComponentRegistry | ContractMap);
    if (!contractMap) return [problem("INVALID_INPUT", ["context", "registry"], "Registry is invalid")];
  }

  let manifest: RegistryDesignManifest;
  if (explicitManifest !== undefined) {
    if (!isManifest(explicitManifest)) {
      return [problem("MANIFEST_INVALID", ["context", "manifest"], "Design manifest is invalid")];
    }
    manifest = explicitManifest;
  } else if (contractMap) {
    try {
      manifest = describeRegistry(contractMap);
    } catch {
      return [problem("MANIFEST_INVALID", ["context", "registry"], "Design manifest cannot be derived")];
    }
  } else {
    manifest = fallbackManifest();
  }

  const override = raw.manifestVersion;
  if (override !== undefined && (typeof override !== "string" || override.length === 0 || override.length > 64)) {
    return [problem("MANIFEST_INVALID", ["context", "manifestVersion"], "Manifest version is invalid")];
  }
  return {
    manifest,
    manifestVersion: typeof override === "string" ? override : manifest.version,
    ...(contractMap ? { contracts: contractMap } : {}),
  };
}

function targetFrom(value: string | DesignSourceTarget, pageId: string | undefined): DesignSourceTarget | undefined {
  if (typeof value === "string") {
    return pageId === undefined ? undefined : { pageId, sectionId: value };
  }
  if (!isRecord(value)) return undefined;
  const sectionId = typeof value.sectionId === "string" ? value.sectionId : undefined;
  const resolvedPage = typeof value.pageId === "string" ? value.pageId : pageId;
  if (sectionId === undefined || resolvedPage === undefined) return undefined;
  const component = typeof value.component === "string" ? value.component : undefined;
  return { pageId: resolvedPage, sectionId, ...(component ? { component } : {}) };
}

function contextTargets(context: DesignSourceContext):
  | {
      readonly pageId?: string;
      readonly single?: DesignSourceTarget;
      readonly list?: readonly (string | DesignSourceTarget)[];
      readonly byName?: Readonly<Record<string, string | DesignSourceTarget>>;
      readonly sectionIds?: readonly string[];
    }
  | undefined {
  const raw = context as unknown as Record<string, unknown>;
  const pageValue = raw.page;
  const pageId =
    typeof raw.pageId === "string"
      ? raw.pageId
      : typeof pageValue === "string"
        ? pageValue
        : isRecord(pageValue) && typeof pageValue.id === "string"
          ? pageValue.id
          : undefined;
  const sectionValue = raw.section;
  const sectionId =
    typeof raw.sectionId === "string"
      ? raw.sectionId
      : typeof sectionValue === "string"
        ? sectionValue
        : isRecord(sectionValue) && typeof sectionValue.id === "string"
          ? sectionValue.id
          : undefined;
  const single =
    raw.target !== undefined
      ? targetFrom(raw.target as DesignSourceTarget, pageId)
      : pageId !== undefined && sectionId !== undefined
        ? { pageId, sectionId }
        : undefined;

  const source = raw.targets ?? raw.sections;
  const list = Array.isArray(source) ? (source as readonly (string | DesignSourceTarget)[]) : undefined;
  const byName = isRecord(source) ? (source as Readonly<Record<string, string | DesignSourceTarget>>) : undefined;
  const sectionIds = Array.isArray(raw.sectionIds)
    ? raw.sectionIds.filter((entry): entry is string => typeof entry === "string")
    : undefined;
  return {
    ...(pageId !== undefined ? { pageId } : {}),
    ...(single ? { single } : {}),
    ...(list ? { list } : {}),
    ...(byName ? { byName } : {}),
    ...(sectionIds ? { sectionIds } : {}),
  };
}

function resolveTarget(
  context: DesignSourceContext,
  node: StructuredNode,
  index: number,
  total: number,
): DesignSourceTarget | undefined {
  const targets = contextTargets(context);
  if (!targets) return undefined;
  const pageId = targets.pageId;

  if (targets.single && total === 1) return targets.single;
  if (targets.byName) {
    const named = targets.byName[node.type] ?? targets.byName[String(index)] ?? targets.byName["*"];
    if (named !== undefined) return targetFrom(named, pageId);
  }
  if (targets.list) {
    const matching = targets.list.find(
      (entry: string | DesignSourceTarget) =>
        typeof entry !== "string" && entry.component !== undefined && entry.component === node.type,
    );
    if (matching !== undefined) return targetFrom(matching, pageId);
    const atIndex = targets.list[index];
    if (atIndex !== undefined) return targetFrom(atIndex, pageId);
  }
  if (targets.sectionIds) {
    const sectionId = targets.sectionIds[index];
    if (sectionId !== undefined && pageId !== undefined) return { pageId, sectionId };
  }
  if (targets.single && index === 0) return targets.single;
  return undefined;
}

function flatten(nodes: readonly StructuredNode[]): FlatNode[] {
  const flat: FlatNode[] = [];
  const visit = (node: StructuredNode, path: readonly (string | number)[]) => {
    flat.push({ node, path });
    const children = Array.isArray(node.children) ? node.children : [];
    children.forEach((child, index) => {
      if (isRecord(child) && typeof child.type === "string") {
        visit(child as unknown as StructuredNode, [...path, "children", index]);
      }
    });
  };
  nodes.forEach((node, index) => visit(node, ["input", ...(nodes.length > 1 ? [index] : [])]));
  return flat;
}

function cloneJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(cloneJson);
  if (isRecord(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) result[key] = cloneJson(child);
    return result;
  }
  return value;
}

function zodProblems(error: z.ZodError, base: readonly (string | number)[]): DesignProblem[] {
  const problems: DesignProblem[] = [];
  for (const issue of error.issues) {
    const path = [...base, ...issue.path.map((part) => (typeof part === "number" ? part : String(part)))];
    const code: DesignProblemCode =
      issue.code === "unrecognized_keys"
        ? "UNKNOWN_NODE_KEY"
        : issue.code === "too_big"
          ? "TOO_LARGE"
          : issue.path.at(-1) === "op"
            ? "UNKNOWN_OPERATION"
            : issue.path.includes("props")
              ? "INVALID_PROP"
              : "INVALID_NODE";
    problems.push(problem(code, path, issue.message));
  }
  return problems;
}

function patchProblems(error: z.ZodError): DesignProblem[] {
  const problems: DesignProblem[] = [];
  for (const issue of error.issues) {
    const path = issue.path.map((part) => (typeof part === "number" ? part : String(part)));
    const reason = (issue as { params?: { reason?: unknown } }).params?.reason;
    let code: DesignProblemCode = typeof reason === "string" ? (reason as DesignProblemCode) : "INVALID_PATCH";
    if (issue.code === "unrecognized_keys") code = "UNKNOWN_NODE_KEY";
    if (issue.path.at(-1) === "op") code = "UNKNOWN_OPERATION";
    if (issue.path.at(-1) === "token") code = "UNKNOWN_TOKEN";
    if (path.at(-1) === "value" && path.includes("token")) code = "INVALID_TOKEN_VALUE";
    problems.push(problem(code, path, issue.message));
  }
  return problems;
}

function validateProps(
  manifest: RegistryDesignManifest,
  contracts: ContractMap | undefined,
  component: string,
  props: Record<string, unknown>,
  path: readonly (string | number)[],
): DesignProblem[] {
  const componentManifest = manifest.components[component];
  if (!componentManifest)
    return [problem("UNKNOWN_COMPONENT", [...path, "type"], "Component is not in the design manifest")];
  const schema = componentManifest.props as Parameters<typeof validateJsonSchemaValue>[1];
  const problems = [...validateJsonSchemaValue(props, schema, path)];

  const contract = contracts?.[component];
  if (contract) {
    try {
      const parsed = contract.configSchema.safeParse(props);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const issuePath = [...path, ...issue.path.map((part) => (typeof part === "number" ? part : String(part)))];
          problems.push(problem("INVALID_PROP", issuePath, issue.message));
        }
      }
    } catch {
      problems.push(problem("INVALID_PROP", path, "Component props could not be validated"));
    }
  }
  return problems;
}

/** The neutral `{ type, props }` adapter. It reads only its arguments and never throws. */
export function createStructuredTreeDesignSourceAdapter(): DesignSourceAdapter {
  return Object.freeze({
    id: STRUCTURED_TREE_ADAPTER_ID,
    contractVersion: DESIGN_SOURCE_CONTRACT_VERSION,
    translate(input: unknown, context: DesignSourceContext): DesignSourceResult {
      try {
        const resolved = resolveContext(context);
        if (Array.isArray(resolved)) return { refused: true, problems: resolved };

        const inputIssues = inspectDesignValue(input, ["input"]);
        if (inputIssues.length > 0) {
          return {
            refused: true,
            problems: inputIssues.map((entry) => problem(entry.code, entry.path, entry.message)),
          };
        }

        const parsed = StructuredTreeInputSchema.safeParse(input);
        if (!parsed.success) return { refused: true, problems: zodProblems(parsed.error, ["input"]) };
        const rawNodes = (Array.isArray(parsed.data) ? parsed.data : [parsed.data]) as StructuredNode[];
        const flat = flatten(rawNodes);
        if (flat.length > MAX_DESIGN_PATCH_OPERATIONS) {
          return {
            refused: true,
            problems: [
              problem(
                "TOO_MANY_OPERATIONS",
                ["input"],
                `At most ${MAX_DESIGN_PATCH_OPERATIONS} source nodes are accepted`,
              ),
            ],
          };
        }

        const operations: DesignPatchOperation[] = [];
        const problems: DesignProblem[] = [];
        flat.forEach(({ node, path }, index) => {
          const component = node.type;
          const props = (node.props ?? {}) as Record<string, unknown>;
          const propsProblems = validateProps(resolved.manifest, resolved.contracts, component, props, [
            ...path,
            "props",
          ]);
          if (propsProblems.length > 0) {
            problems.push(...propsProblems);
            return;
          }
          const target = resolveTarget(context, node, index, flat.length);
          if (!target) {
            problems.push(problem("MISSING_TARGET", path, "No page/section target is provided for this node"));
            return;
          }
          if (
            target.pageId.length === 0 ||
            target.sectionId.length === 0 ||
            target.pageId.length > MAX_DESIGN_IDENTIFIER_LENGTH ||
            target.sectionId.length > MAX_DESIGN_IDENTIFIER_LENGTH
          ) {
            problems.push(problem("INVALID_TARGET", path, "Page and section ids must be non-empty short strings"));
            return;
          }
          operations.push({
            op: "section.setProps",
            pageId: target.pageId,
            sectionId: target.sectionId,
            props: cloneJson(props) as Record<string, unknown>,
          });
        });

        if (problems.length > 0) return { refused: true, problems };
        const patch = { operations };
        const checked = DesignPatchSchema.safeParse(patch);
        if (!checked.success) return { refused: true, problems: patchProblems(checked.error) };
        return {
          patch: checked.data,
          report: Object.freeze({
            manifestVersion: resolved.manifestVersion,
            mapped: operations.length,
            lossy: Object.freeze([]),
            refused: Object.freeze([]),
          }),
        };
      } catch {
        return {
          refused: true,
          problems: [problem("INVALID_INPUT", ["input"], "Input could not be translated safely")],
        };
      }
    },
  });
}

/** Shared stateless adapter instance. */
export const structuredTreeDesignSourceAdapter: DesignSourceAdapter = createStructuredTreeDesignSourceAdapter();

/** Short aliases for callers that name the adapter after its source shape. */
export const createStructuredTreeAdapter = createStructuredTreeDesignSourceAdapter;
export const structuredTreeAdapter = structuredTreeDesignSourceAdapter;
export const StructuredTreeDesignSourceAdapter = structuredTreeDesignSourceAdapter;

/** Compile-time check of the public id convention. */
if (!DESIGN_ADAPTER_ID_PATTERN.test(STRUCTURED_TREE_ADAPTER_ID)) {
  throw new Error("Invalid structured-tree adapter id");
}
