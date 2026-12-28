/**
 * Text is separate from structure: two documents that differ only in texts render the same release once their texts
 * are written over with one key catalogue, and putting each document's texts back into that render gives that
 * document's own release, byte for byte. A text reaching the output outside an annotated path fails here.
 */
import { readFileSync } from "node:fs";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderRelease } from "../../src/react/render/index.js";
import { renderMarkdownServer } from "../../src/react/render/markdown-renderer.js";
import { applyText, extractText, isTextOnlyDiff, keyCatalogue } from "../../src/text/entry.js";
import { inputFor } from "./render-helpers.js";

const template = () => JSON.parse(readFileSync("src/templates/hello-world.json", "utf8"));

const INPUTS = {
  "tenant-a": () => inputFor("tenant-a"),
  "tenant-b": () => inputFor("tenant-b"),
  "hello-world": () => {
    const document = template();
    const { identity } = inputFor("tenant-a");
    return inputFor("tenant-a", { document, identity: { ...identity, tenantId: document.tenant.tenantId } });
  },
};

/** The release files a visitor reads as text: every page (with its payload), the sitemap and the theme CSS. */
function release(input: ReturnType<typeof inputFor>): Record<string, string> {
  const result = renderRelease(input);
  if (!result.ok) throw new Error(JSON.stringify(result));
  return Object.fromEntries(
    result.files
      .filter((file) => /\.(?:html|xml|css)$/.test(file.path))
      .map((file) => [file.path, new TextDecoder().decode(file.content)]),
  );
}

const write = (document: any, catalogue: Record<string, string>): any => {
  const result = applyText(document, catalogue);
  if (!result.ok) throw new Error(result.error);
  return result.document;
};

const html = (text: string) =>
  text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" })[char]!);
const json = (text: string) => JSON.stringify(text).slice(1, -1).replace(/</g, "\\u003c");

/** Put the document's texts back where the tokens are, escaped for the position: a JSON script or HTML. */
function restore(files: Record<string, string>, tokens: Record<string, string>, texts: Record<string, string>) {
  const byToken = new Map(Object.entries(tokens).map(([key, token]) => [token, { key, text: texts[key]! }]));
  return Object.fromEntries(
    Object.entries(files).map(([path, content]) => {
      const parts = content.split(/(<script type="application\/(?:ld\+)?json"[^>]*>[\s\S]*?<\/script>)/);
      const restored = parts.map((part, index) => {
        const inScript = index % 2 === 1;
        // A Markdown text is a whole paragraph of the token render; its own render is Markdown HTML.
        const markdown = inScript
          ? part
          : part.replace(/<p>(zq[0-9a-f]{16}qz)<\/p>/g, (all, token: string) => {
              const found = byToken.get(token);
              return found?.key.endsWith("/content")
                ? renderToStaticMarkup(createElement(Fragment, null, renderMarkdownServer(found.text)))
                : all;
            });
        return markdown.replace(/zq[0-9a-f]{16}qz/g, (token) => {
          const found = byToken.get(token);
          return found ? (inScript ? json : html)(found.text) : token;
        });
      });
      return [path, restored.join("")];
    }),
  );
}

describe.each(Object.entries(INPUTS))("%s: text separation", (_name, load) => {
  const a = load();
  const documentA = a.document as any;
  const changed = Object.fromEntries(
    Object.entries(extractText(documentA))
      .filter(([key]) => !key.startsWith("ui."))
      .map(([key, text]) => [key, `${text} B & "other"`]),
  );
  const documentB = write(documentA, changed);
  // Changed `ui.*` strings add `site.uiText` to the payload, so this comparison writes the document's texts only.
  const tokens = Object.fromEntries(Object.entries(keyCatalogue(documentA)).filter(([key]) => !key.startsWith("ui.")));
  const keyed = write(documentA, tokens);
  const keyRender = release({ ...a, document: keyed });

  it("has a second document that differs only in texts", () => {
    expect(documentB).not.toEqual(documentA);
    expect(isTextOnlyDiff(documentA, documentB)).toBe(true);
    expect(release({ ...a, document: documentB })).not.toEqual(release(a));
  });

  it("renders both the same once the key catalogue is written over them", () => {
    expect(release({ ...a, document: write(documentB, tokens) })).toEqual(keyRender);
  });

  it.each([
    ["A", documentA],
    ["B", documentB],
  ])("gives the render of %s when its texts replace the tokens", (_document, document) => {
    expect(restore(keyRender, tokens, extractText(document))).toEqual(release({ ...a, document }));
  });
});
