/**
 * The texts of a site document: extract them to a `key -> string` catalogue, write a catalogue back, and tell whether
 * a change touches text only. Pure and deterministic; which strings are texts comes from the annotations of the
 * component contracts and of the site document. These are descriptions of the document, not access control: the
 * caller decides who may write.
 *
 * Keys: `site.nav[<item>].label`, `page:<id>/title`, `page:<id>/section:<id>/<propPath>` and `ui.*`. A list item is
 * named by its `id`, else by a value that is not text (`href`, image `src`, ...), else by `#<index>`; so reordering a
 * list of links keeps its keys, and a key never depends on a text.
 */
import { TextCatalogueSchema, type TextCatalogue } from "../schema/text-catalogue.js";
import type { SiteDocument } from "../schema/site-document.js";
import { SITE_TEXT_FIELDS } from "../registry/site-fields.js";
import { V1_COMPONENT_CONTRACTS } from "../registry/v1-contracts.js";
import { DEFAULT_TEXT_CATALOGUE } from "./index.js";

export { SITE_TEXT_FIELDS, TextCatalogueSchema, type TextCatalogue };

export interface IgnoredText {
  readonly key: string;
  /**
   * `unknown-key`: no annotated text of the document has this key. `ui-string-not-stored`: the document has no place
   * for a changed `ui.*` string. `empty-value`: the document requires this text.
   */
  readonly reason: "unknown-key" | "ui-string-not-stored" | "empty-value";
}

export type ApplyTextResult =
  | { readonly ok: true; readonly document: SiteDocument; readonly ignored: readonly IgnoredText[] }
  | { readonly ok: false; readonly error: "invalid-catalogue" | "invalid-document" };

// ---------------------------------------------------------------------------
// Annotation paths as a tree
// ---------------------------------------------------------------------------

interface PathNode {
  leaf: boolean;
  items?: PathNode;
  /** Every key of a record (`*`). */
  any?: PathNode;
  readonly children: Map<string, PathNode>;
}

const emptyNode = (): PathNode => ({ leaf: false, children: new Map() });

/** Build the tree of paths such as `a.b[].c`, `lines[]` or `suggestions.*[]`. */
function treeOf(paths: readonly string[]): PathNode {
  const root = emptyNode();
  for (const path of paths) {
    let node = root;
    for (const part of path.split(".")) {
      const name = part.replace(/(\[\])+$/, "");
      if (name === "*") node = node.any ??= emptyNode();
      else {
        if (!node.children.has(name)) node.children.set(name, emptyNode());
        node = node.children.get(name)!;
      }
      for (let depth = (part.length - name.length) / 2; depth > 0; depth--) node = node.items ??= emptyNode();
    }
    node.leaf = true;
  }
  return root;
}

const textPaths = (fields: Readonly<Record<string, { kind: string; layer: string }>>) =>
  Object.entries(fields)
    .filter(([, annotation]) => annotation.kind === "text" && annotation.layer === "content")
    .map(([path]) => path);

const PAGE_PREFIX = "tenant.pages[].";
const SITE_PATHS = textPaths(SITE_TEXT_FIELDS);
const SITE_TREE = treeOf(SITE_PATHS.filter((path) => path.startsWith("site.")));
const PAGE_TREE = treeOf(
  SITE_PATHS.filter((path) => path.startsWith(PAGE_PREFIX)).map((path) => path.slice(PAGE_PREFIX.length)),
);
/** Item rows name their text props through `fieldMap`, so they are walked separately. */
const ROW_PREFIX = "items[].";
const COMPONENT_TREES = new Map(
  Object.entries(V1_COMPONENT_CONTRACTS).map(([type, contract]) => {
    const paths = textPaths(contract.fields ?? {});
    return [type, treeOf(type === "ItemShowcase" ? paths.filter((path) => !path.startsWith(ROW_PREFIX)) : paths)];
  }),
);

// ---------------------------------------------------------------------------
// Keys
// ---------------------------------------------------------------------------

/** 64-bit FNV-1a, for short stable names; not a security hash. */
function fnv1a(text: string): string {
  let hash = 0xcbf29ce484222325n;
  for (let index = 0; index < text.length; index++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(text.charCodeAt(index))) * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, "0");
}

const MAX_SEGMENT_LENGTH = 80;

/** One key segment: unsafe characters are escaped, so segments never collide with the key's own punctuation. */
function segment(value: string): string {
  const escaped = value.replace(/[^A-Za-z0-9_.:@-]/g, (char) => `%${char.charCodeAt(0).toString(16)}%`);
  return escaped.length <= MAX_SEGMENT_LENGTH ? escaped : `${escaped.slice(0, 40)}~${fnv1a(value)}`;
}

/** Values that identify a list item without being text, in order of preference. */
const IDENTITY_PROPS = [
  "id",
  "href",
  "url",
  "src",
  "desktopImage",
  "front",
  "poster",
  "photo",
  "image",
  "value",
  "code",
];

type Obj = Record<string, unknown>;

const isObject = (value: unknown): value is Obj => value !== null && typeof value === "object" && !Array.isArray(value);

/** A name for each list item, unique within the list. */
function itemNames(items: readonly unknown[], textProps: ReadonlySet<string>): string[] {
  const seen = new Map<string, number>();
  return items.map((item, index) => {
    let identity: string | undefined;
    if (isObject(item)) {
      const prop = IDENTITY_PROPS.find(
        (name) => !textProps.has(name) && (typeof item[name] === "string" ? item[name] !== "" : false),
      );
      if (prop !== undefined) identity = segment(item[prop] as string);
    }
    const name = identity ?? `#${index}`;
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return count === 1 ? name : `${name}~${count}`;
  });
}

// ---------------------------------------------------------------------------
// Slots: every annotated string of a document, with its key and a setter
// ---------------------------------------------------------------------------

interface Slot {
  readonly value: string;
  readonly write: (value: string) => void;
  readonly required?: boolean;
}

type Slots = Map<string, Slot>;

/** Add a slot; a repeated key (duplicate page or section ids) gets `~2`, `~3`, ... */
function addSlot(slots: Slots, key: string, slot: Slot): void {
  let unique = key;
  for (let count = 2; slots.has(unique); count++) unique = `${key}~${count}`;
  slots.set(unique, slot);
}

function addProp(slots: Slots, key: string, holder: Obj | unknown[], prop: string | number, required?: boolean): void {
  const record = holder as Obj;
  const value = record[prop];
  if (typeof value !== "string") return;
  addSlot(slots, key, {
    value,
    write: (next) => {
      record[prop] = next;
    },
    ...(required ? { required } : {}),
  });
}

/** Walk the children of an object along an annotation tree. `prefix` ends where a property name starts. */
function walkObject(slots: Slots, value: unknown, node: PathNode, prefix: string): void {
  if (!isObject(value)) return;
  for (const [name, child] of node.children) walkValue(slots, value, name, child, `${prefix}${name}`);
  if (node.any) {
    for (const name of Object.keys(value)) walkValue(slots, value, name, node.any, `${prefix}${segment(name)}`);
  }
}

function walkValue(slots: Slots, holder: Obj | unknown[], prop: string | number, node: PathNode, key: string): void {
  const value = (holder as Obj)[prop];
  if (node.leaf) addProp(slots, key, holder, prop);
  if (node.items && Array.isArray(value)) {
    const item = node.items;
    const textProps = new Set([...item.children].filter(([, child]) => child.leaf).map(([name]) => name));
    itemNames(value, textProps).forEach((name, index) => walkValue(slots, value, index, item, `${key}[${name}]`));
  }
  if (node.children.size > 0 || node.any) walkObject(slots, value, node, `${key}.`);
}

/** The default of `ItemShowcase`'s `fieldMap`. */
const DEFAULT_FIELD_MAP: Obj = {
  title: "title",
  description: "description",
  value: "value",
  group: "group",
  image: "image",
  subtitle: "subtitle",
};

/** The rows of an `ItemShowcase`: its `fieldMap` says which row props are shown. */
function walkRows(slots: Slots, props: Obj, prefix: string): void {
  const rows = props.items;
  if (!Array.isArray(rows)) return;
  const fieldMap = isObject(props.fieldMap) ? props.fieldMap : DEFAULT_FIELD_MAP;
  const mapped = (role: string) => (typeof fieldMap[role] === "string" ? (fieldMap[role] as string) : undefined);
  const groupField = mapped("group");
  const kind = isObject(props.valueFormat) ? props.valueFormat.kind : undefined;
  const roles = ["title", "description", "subtitle", ...(kind === "currency" || kind === "number" ? [] : ["value"])];
  // `id` and the image path identify a row, and the group is renamed as a whole below.
  const excluded = new Set(["id", mapped("image"), groupField]);
  const textProps = new Set(
    roles.map(mapped).filter((field): field is string => field !== undefined && !excluded.has(field)),
  );
  const names = itemNames(rows, textProps);
  rows.forEach((row, index) => {
    if (!isObject(row)) return;
    for (const field of textProps) addProp(slots, `${prefix}items[${names[index]}].${segment(field)}`, row, field);
  });

  if (!groupField || groupField === "id") return;
  const groups = new Map<string, Obj[]>();
  for (const row of rows) {
    if (!isObject(row)) continue;
    const group = row[groupField];
    if (typeof group !== "string" || group === "") continue;
    groups.set(group, [...(groups.get(group) ?? []), row]);
  }
  const order = Array.isArray(props.groupOrder) ? props.groupOrder : [];
  [...groups].forEach(([group, members], index) => {
    // Captured before any write, so swapping two group names does not merge them.
    const positions = order.flatMap((entry, position) => (entry === group ? [position] : []));
    addSlot(slots, `${prefix}items.groups[#${index}]`, {
      value: group,
      write: (next) => {
        for (const row of members) row[groupField] = next;
        for (const position of positions) order[position] = next;
      },
    });
  });
}

/** Sections nested in sections are limited to this depth, so the walk always ends. */
const MAX_DEPTH = 16;

function walkSection(slots: Slots, type: unknown, props: unknown, prefix: string, depth: number): void {
  if (typeof type !== "string" || !isObject(props) || depth > MAX_DEPTH) return;
  const tree = COMPONENT_TREES.get(type);
  if (!tree) return;
  walkObject(slots, props, tree, prefix);
  if (type === "ItemShowcase") walkRows(slots, props, prefix);

  const nested = (sections: unknown, path: string) => {
    if (!Array.isArray(sections)) return;
    const names = itemNames(sections, new Set());
    sections.forEach((section, index) => {
      if (isObject(section)) {
        walkSection(slots, section.type, section.props, `${path}[${names[index]}].`, depth + 1);
      }
    });
  };
  if (type === "SectionDialog") nested(props.sections, `${prefix}sections`);
  if ((type === "ContactTabs" || type === "ContactTabsAdvanced") && Array.isArray(props.tabs)) {
    const names = itemNames(props.tabs, new Set(["label"]));
    props.tabs.forEach((tab, index) => {
      if (isObject(tab)) nested(tab.sections, `${prefix}tabs[${names[index]}].sections`);
    });
  }
}

function collectSlots(document: unknown): Slots {
  const slots: Slots = new Map();
  if (!isObject(document)) return slots;
  walkObject(slots, document, SITE_TREE, "");
  const pages = isObject(document.tenant) ? document.tenant.pages : undefined;
  if (!Array.isArray(pages)) return slots;
  for (const page of pages) {
    if (!isObject(page)) continue;
    const pageKey = `page:${segment(String(page.id))}/`;
    addProp(slots, `${pageKey}title`, page, "title", true);
    walkObject(slots, page.seo, PAGE_TREE.children.get("seo") ?? emptyNode(), `${pageKey}seo.`);
    if (!Array.isArray(page.sections)) continue;
    for (const section of page.sections) {
      if (!isObject(section)) continue;
      walkSection(slots, section.type, section.props, `${pageKey}section:${segment(String(section.id))}/`, 0);
    }
  }
  return slots;
}

// ---------------------------------------------------------------------------
// Public functions
// ---------------------------------------------------------------------------

/** The `site` object of a document, or `undefined` for anything else. */
const siteOf = (document: unknown): Obj | undefined =>
  isObject(document) && isObject(document.site) ? document.site : undefined;

/** The `ui.*` strings of a document: the defaults under the document's replacements. */
function uiStrings(document: unknown): Record<string, string> {
  const site = siteOf(document);
  const strings: Record<string, string> = { ...DEFAULT_TEXT_CATALOGUE, ...(site?.uiText as Obj | undefined) } as never;
  // The language switcher's name exists only with a switcher, so a one-locale site's text file is unchanged.
  if (!Array.isArray(site?.locales) || site.locales.length < 2) delete strings["ui.nav.language"];
  return strings;
}

/**
 * Every non-empty annotated text of the document by key, plus the `ui.*` strings (the default catalogue under
 * `site.uiText`). An absent or empty text has no entry.
 */
export function extractText(document: SiteDocument): TextCatalogue {
  const texts = [...collectSlots(document)].filter(([, slot]) => slot.value !== "");
  return Object.fromEntries([
    ...texts.map(([key, slot]) => [key, slot.value] as const),
    ...Object.entries(uiStrings(document)),
  ]);
}

/** A copy of `document` with the catalogue's texts written into it; only annotated text paths are ever written. */
export function applyText(document: SiteDocument, catalogue: TextCatalogue): ApplyTextResult {
  const parsed = TextCatalogueSchema.safeParse(catalogue);
  if (!parsed.success) return { ok: false, error: "invalid-catalogue" };
  let copy: SiteDocument;
  try {
    copy = structuredClone(document);
  } catch {
    return { ok: false, error: "invalid-document" };
  }
  if (!isObject(copy)) return { ok: false, error: "invalid-document" };

  const slots = collectSlots(copy);
  const ignored: IgnoredText[] = [];
  for (const [key, value] of Object.entries(parsed.data)) {
    const slot = slots.get(key);
    if (slot) {
      if (slot.required && value === "") ignored.push({ key, reason: "empty-value" });
      else if (value !== slot.value) slot.write(value);
    } else if (!Object.hasOwn(DEFAULT_TEXT_CATALOGUE, key)) {
      ignored.push({ key, reason: "unknown-key" });
    } else {
      const site = siteOf(copy);
      const current =
        (site?.uiText as Obj | undefined)?.[key] ?? DEFAULT_TEXT_CATALOGUE[key as keyof typeof DEFAULT_TEXT_CATALOGUE];
      if (value === current) continue;
      if (!site) ignored.push({ key, reason: "ui-string-not-stored" });
      else site.uiText = { ...(site.uiText as Obj | undefined), [key]: value };
    }
  }
  return { ok: true, document: copy, ignored };
}

/** Equality of JSON values; the order of object keys does not count. */
function sameValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((item, index) => sameValue(item, right[index]))
    );
  }
  if (!isObject(left) || !isObject(right)) return false;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && sameValue(left[key], right[key]))
  );
}

const isStringRecord = (value: unknown, key: (name: string) => boolean): value is Obj =>
  isObject(value) && Object.entries(value).every(([name, text]) => key(name) && typeof text === "string");

/** Replacements of `ui.*` strings are texts: take `after`'s when it holds known keys and strings only. */
function copyUiText(copy: unknown, after: unknown): void {
  const [site, next] = [siteOf(copy), siteOf(after)];
  if (!site || !next) return;
  if (next.uiText === undefined) delete site.uiText;
  else if (isStringRecord(next.uiText, (name) => Object.hasOwn(DEFAULT_TEXT_CATALOGUE, name)))
    site.uiText = next.uiText;
}

/** A translation of a locale listed (not as the default) in `copy` is a text; any other difference stays. */
function copyTranslations(copy: unknown, after: unknown): void {
  if (!isObject(copy) || !isObject(after)) return;
  const locales = siteOf(copy)?.locales;
  const listed = Array.isArray(locales) ? locales.slice(1).map((entry) => (isObject(entry) ? entry.code : entry)) : [];
  const before = isObject(copy.translations) ? copy.translations : {};
  const next = isObject(after.translations) ? after.translations : {};
  const merged: Obj = { ...before };
  for (const code of listed) {
    if (typeof code !== "string") continue;
    if (next[code] === undefined) delete merged[code];
    else if (TextCatalogueSchema.safeParse(next[code]).success) merged[code] = next[code];
  }
  if (Object.keys(merged).length > 0 || after.translations !== undefined) copy.translations = merged;
  else delete copy.translations;
}

/**
 * Whether every difference between the two documents is in an annotated text that both have. An added or removed
 * page, section, list item, link or text prop is a structural change, so the answer is `false`.
 */
export function isTextOnlyDiff(before: SiteDocument, after: SiteDocument): boolean {
  try {
    const copy = structuredClone(before);
    const texts = collectSlots(after);
    for (const [key, slot] of collectSlots(copy)) {
      const next = texts.get(key);
      if (next && next.value !== slot.value) slot.write(next.value);
    }
    copyUiText(copy, after);
    copyTranslations(copy, after);
    return sameValue(copy, after);
  } catch {
    return false;
  }
}

/**
 * Every key of `extractText` mapped to a token derived from the key, unlikely to occur anywhere else in a render, and
 * made of letters and digits only so no output format escapes it. Rendering with these shows where each text goes.
 */
export function keyCatalogue(document: SiteDocument): TextCatalogue {
  return Object.fromEntries(Object.keys(extractText(document)).map((key) => [key, `zq${fnv1a(key)}qz`]));
}
