/**
 * Parity mode of an engine release against a golden reference export (also reused on a preview
 * channel). A whole-document comparison fails by design (no flight scripts,
 * other script tags), so this mode compares what a visitor and a crawler get:
 *
 * - `body`: the body markup with every `<script>` removed, HTML comments removed (React and framework Suspense markers),
 *   and the reference's empty `<div hidden="">` placeholder removed. Nothing else is normalized;
 * - `visibleText`, `links`, `metadata` (title, head `meta` and canonical, the release meta excluded), `jsonLd`
 *   (parsed blocks, order-insensitive) and `logos` (SHA-256 of every inline `data:image` source).
 *
 * Pure string functions, so they run in tests, in an operator script and in the API alike.
 */
import { fromBase64, sha256Hex } from "./hash.js";

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#x27;": "'",
  "&#39;": "'",
  "&nbsp;": " ",
};

/** Body markup with scripts, comments and the reference's hidden placeholder removed. */
export function bodyMarkup(html: string): string {
  const body = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? "";
  return body
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<div hidden=""><\/div>/g, "");
}

/** Text a visitor reads: markup, scripts and styles removed, entities decoded, whitespace collapsed. */
export function visibleText(html: string): string {
  return html
    .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<head\b[\s\S]*?<\/head>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:amp|lt|gt|quot|nbsp|#x27|#39);/g, (entity) => ENTITIES[entity]!)
    .replace(/\s+/g, " ")
    .trim();
}

/** `href` values of every anchor, in document order. */
export function linksOf(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/gi)].map((match) => match[1]!);
}

/** Title and every head `meta` / `link rel=canonical` tag, the release meta excluded, sorted. */
export function metadataOf(html: string): string[] {
  const head = /<head\b[\s\S]*?<\/head>/i.exec(html)?.[0] ?? "";
  const title = /<title>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? "";
  const tags = [...head.matchAll(/<(?:meta|link\s+rel="canonical")\b[^>]*>/gi)]
    .map((match) => match[0])
    .filter((tag) => !/name="cms-release"/i.test(tag));
  return [`title:${title}`, ...tags].sort();
}

/** Parsed JSON-LD blocks, as canonical strings, sorted (their place in the document is not compared). */
export function jsonLdOf(html: string): string[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)]
    .map((match) => JSON.stringify(JSON.parse(match[1]!)))
    .sort();
}

/** SHA-256 of the decoded bytes of every distinct inline `data:image/...;base64` image source. */
export function logosOf(html: string): string[] {
  const sources = new Set(
    [...html.matchAll(/<img\b[^>]*?\ssrc="(data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+)"/gi)].map((match) => match[1]!),
  );
  return [...sources].map((src) => sha256Hex(fromBase64(src.slice(src.indexOf(",") + 1)) ?? new Uint8Array())).sort();
}

export interface ParityExtract {
  readonly body: string;
  readonly visibleText: string;
  readonly links: readonly string[];
  readonly metadata: readonly string[];
  readonly jsonLd: readonly string[];
  readonly logos: readonly string[];
}

export type ParityKind = keyof ParityExtract;

/** Everything the parity mode compares for one page. */
export function parityExtract(html: string): ParityExtract {
  const body = bodyMarkup(html);
  return {
    body,
    visibleText: visibleText(html),
    links: linksOf(body),
    metadata: metadataOf(html),
    jsonLd: jsonLdOf(html),
    logos: logosOf(body),
  };
}

/** Kinds of difference between two extracts; empty when they are equal. */
export function parityDifferences(expected: ParityExtract, actual: ParityExtract): ParityKind[] {
  return (Object.keys(expected) as ParityKind[]).filter(
    (kind) => JSON.stringify(expected[kind]) !== JSON.stringify(actual[kind]),
  );
}
