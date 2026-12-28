/**
 * DTCG (`.tokens.json`) translator for the theme tokens that exist today: colours and font families.
 *
 * Both directions are pure: no I/O, no network, no environment read. Import is all-or-nothing and never throws.
 */
import {
  DESIGN_TOKEN_NAMES,
  DesignPatchSchema,
  DesignTokenValueSchema,
  ThemeSetTokenOperationSchema,
  fontStackOf,
  isFontTokenName,
  type DesignPatch,
  type DesignProblem,
  type DesignProblemCode,
  type DesignTokenName,
} from "./patch.js";

/** The one group that holds the tokens. */
export const DESIGN_TOKENS_GROUP = "theme";
/** The `$extensions` key for what DTCG cannot express: colour values that are not hex, under `css`. */
export const DESIGN_TOKENS_EXTENSION = "dev.botanarede.sdk";
/** The longest alias chain import follows. */
export const MAX_DESIGN_ALIAS_DEPTH = 8;

const MAX_PROBLEMS = 100;
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const ALIAS = /^\{([^{}]*)\}$/;
const TOKEN_NAMES: ReadonlySet<string> = new Set(DESIGN_TOKEN_NAMES);

export type DesignTokensImportResult =
  { readonly patch: DesignPatch } | { readonly refused: true; readonly problems: readonly DesignProblem[] };

/** `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa` to four 0–255 channels. */
function hexChannels(hex: string): number[] {
  const digits = hex.slice(1);
  const full = digits.length < 6 ? [...digits].map((digit) => digit + digit).join("") : digits;
  return [0, 2, 4, 6].map((at) => (at < full.length ? parseInt(full.slice(at, at + 2), 16) : 255));
}

/** Lower-case `#rrggbb`, or `#rrggbbaa` when not opaque. */
function channelsHex(channels: readonly number[]): string {
  const shown = channels[3] === 255 ? channels.slice(0, 3) : channels;
  return `#${shown.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

function colorValue(hex: string): Record<string, unknown> {
  const channels = hexChannels(hex);
  // Four decimals recover every 8-bit channel exactly.
  const [r, g, b, a] = channels.map((channel) => Math.round((channel / 255) * 10_000) / 10_000);
  return {
    colorSpace: "srgb",
    components: [r, g, b],
    ...(channels[3] === 255 ? {} : { alpha: a }),
    hex: channelsHex([...channels.slice(0, 3), 255]),
  };
}

/**
 * The `.tokens.json` text of a patch's `theme.setToken` operations, in token-list order; the last operation on a token
 * wins and `section.setProps` operations are not tokens. Hex spellings are normalised. A colour that is not hex has no
 * DTCG form and is kept under `$extensions`. Throws on an invalid patch.
 */
export function exportDesignTokens(patch: DesignPatch): string {
  const values = new Map<DesignTokenName, string>();
  for (const operation of DesignPatchSchema.parse(patch).operations) {
    if (operation.op === "theme.setToken") values.set(operation.token, operation.value);
  }
  const group: Record<string, unknown> = {};
  const css: Record<string, string> = {};
  for (const name of DESIGN_TOKEN_NAMES) {
    const value = values.get(name);
    if (value === undefined) continue;
    if (isFontTokenName(name)) group[name] = { $type: "fontFamily", $value: fontStackOf(value) };
    else if (HEX_COLOR.test(value)) group[name] = { $type: "color", $value: colorValue(value) };
    else css[name] = value;
  }
  const document = {
    [DESIGN_TOKENS_GROUP]: group,
    ...(Object.keys(css).length > 0 ? { $extensions: { [DESIGN_TOKENS_EXTENSION]: { css } } } : {}),
  };
  return `${JSON.stringify(document, null, 2)}\n`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function own(record: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

class Refusal {
  constructor(
    readonly code: DesignProblemCode,
    readonly message: string,
  ) {}
}

/** The patch value of a DTCG colour: a hex string (older files) or an `srgb` colour object. */
function colorFrom(value: unknown): string {
  // shortcut: sRGB only, add other colour spaces when a theme token can hold them.
  if (typeof value === "string" && HEX_COLOR.test(value)) return channelsHex(hexChannels(value));
  if (isRecord(value) && value.colorSpace === "srgb" && Array.isArray(value.components)) {
    const channels: unknown[] = [...value.components, value.alpha ?? 1];
    const unit = (channel: unknown) => typeof channel === "number" && channel >= 0 && channel <= 1;
    if (channels.length === 4 && channels.every(unit)) {
      return channelsHex((channels as number[]).map((channel) => Math.round(channel * 255)));
    }
  }
  throw new Refusal("INVALID_TOKEN_VALUE", "Colour must be an sRGB colour or a hex string");
}

/** Follows aliases from `name` to a literal value and turns it into a patch value. */
function resolveToken(group: Record<string, unknown>, name: DesignTokenName): string {
  const type = isFontTokenName(name) ? "fontFamily" : "color";
  const seen = new Set<string>();
  let current: string = name;
  for (;;) {
    seen.add(current);
    const token = own(group, current);
    if (!isRecord(token)) throw new Refusal("MISSING_TARGET", "Alias target is not in the file");
    const declared = token.$type ?? group.$type;
    if (declared !== undefined && declared !== type) {
      throw new Refusal("INVALID_TOKEN_VALUE", `Token type must be ${type}`);
    }
    const value = token.$value;
    const alias = typeof value === "string" ? ALIAS.exec(value) : null;
    if (!alias) {
      if (type === "color") return colorFrom(value);
      const stack: unknown[] = Array.isArray(value) ? value : [value];
      // A comma inside one name would split it into two families.
      if (stack.every((family) => typeof family === "string" && !family.includes(","))) return stack.join(", ");
      throw new Refusal("INVALID_TOKEN_VALUE", "Font family must be a name or a list of names");
    }
    const [groupName, target, ...rest] = alias[1]!.split(".");
    if (groupName !== DESIGN_TOKENS_GROUP || target === undefined || rest.length > 0 || !TOKEN_NAMES.has(target)) {
      throw new Refusal("MISSING_TARGET", "Alias must point at a token of the theme group");
    }
    if (seen.has(target)) throw new Refusal("CIRCULAR_ALIAS", "Aliases form a cycle");
    if (seen.size > MAX_DESIGN_ALIAS_DEPTH) throw new Refusal("TOO_DEEP", "Alias chain is too long");
    current = target;
  }
}

/**
 * Reads a parsed `.tokens.json` document into `theme.setToken` operations, in token-list order. Only names on the
 * closed token list are read; any other token or group refuses the whole file. The host validates the patch again.
 */
export function importDesignTokens(input: unknown): DesignTokensImportResult {
  const problems: DesignProblem[] = [];
  const refuse = (code: DesignProblemCode, path: string, message: string) => {
    if (problems.length < MAX_PROBLEMS) problems.push({ code, path, message });
  };
  const values = new Map<DesignTokenName, string>();
  const add = (name: DesignTokenName, path: string, value: string) => {
    if (ThemeSetTokenOperationSchema.safeParse({ op: "theme.setToken", token: name, value }).success) {
      values.set(name, value);
    } else refuse("INVALID_TOKEN_VALUE", path, "Value does not fit this token");
  };

  try {
    if (!isRecord(input)) {
      refuse("INVALID_INPUT", "input", "Input must be a token document object");
      return { refused: true, problems };
    }
    for (const key of Object.keys(input)) {
      if (key !== DESIGN_TOKENS_GROUP && !key.startsWith("$")) {
        refuse("UNKNOWN_TOKEN", `input.${key}`, "Only the theme group is read");
      }
    }

    const group = own(input, DESIGN_TOKENS_GROUP) ?? {};
    if (!isRecord(group)) refuse("INVALID_INPUT", `input.${DESIGN_TOKENS_GROUP}`, "Group must be an object");
    else {
      for (const key of Object.keys(group)) {
        if (key.startsWith("$")) continue;
        const path = `input.${DESIGN_TOKENS_GROUP}.${key}`;
        if (!TOKEN_NAMES.has(key)) {
          refuse("UNKNOWN_TOKEN", path, "Token name is not on the closed list");
          continue;
        }
        const name = key as DesignTokenName;
        try {
          add(name, path, resolveToken(group, name));
        } catch (error) {
          if (!(error instanceof Refusal)) throw error;
          refuse(error.code, path, error.message);
        }
      }
    }

    const extensions = own(input, "$extensions");
    const namespace = isRecord(extensions) ? own(extensions, DESIGN_TOKENS_EXTENSION) : undefined;
    const css = isRecord(namespace) ? own(namespace, "css") : undefined;
    for (const [key, value] of Object.entries(isRecord(css) ? css : {})) {
      const path = `input.$extensions.${DESIGN_TOKENS_EXTENSION}.css.${key}`;
      const name = key as DesignTokenName;
      if (!TOKEN_NAMES.has(key) || isFontTokenName(key)) {
        refuse("UNKNOWN_TOKEN", path, "Not a colour token name");
      } else if (isRecord(group) && Object.hasOwn(group, key)) {
        refuse("INVALID_TOKEN_VALUE", path, "Token is set twice");
      } else if (!DesignTokenValueSchema.safeParse(value).success) {
        refuse("INVALID_TOKEN_VALUE", path, "Value must be a plain CSS value");
      } else add(name, path, value as string);
    }
  } catch {
    return { refused: true, problems: [{ code: "INVALID_INPUT", path: "input", message: "Input could not be read" }] };
  }

  if (problems.length > 0) return { refused: true, problems };
  return {
    patch: {
      operations: DESIGN_TOKEN_NAMES.filter((name) => values.has(name)).map((token) => ({
        op: "theme.setToken" as const,
        token,
        value: values.get(token)!,
      })),
    },
  };
}
