/**
 * Golden parity: for the two synthetic fixtures, the engine release equals the golden reference export of the same
 * fixture in body markup (scripts stripped), visible text, links, head metas, JSON-LD and logo bytes. The goldens
 * are parity extracts of an earlier framework export; that export and its regeneration script were retired, so the
 * committed goldens are the fixed reference.
 */
import { SITE_CHROME_CURRENT_CSS } from "../../src/react/render/site-chrome.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  parityDifferences,
  parityExtract,
  renderRelease,
  routeFile,
  type ParityExtract,
} from "../../src/react/render/index.js";
import { FIXTURES, inputFor } from "./render-helpers.js";

interface Golden {
  readonly source: string;
  readonly kind: string;
  readonly routes: Record<string, ParityExtract>;
}

/**
 * The one designed difference: the engine renders `MarkdownPage` through the SDK markdown renderer (a `<p>` per
 * paragraph), the reference site shows the same content as escaped text. Everything else of that page is equal.
 */
const DESIGNED: Record<string, { kinds: string[]; normalize: (body: string) => string }> = {
  "tenant-a /members": {
    kinds: ["body"],
    normalize: (body) => body.replace("<p>Members sign in here.</p>", "Members sign in here."),
  },
};

for (const tenant of ["tenant-a", "tenant-b"] as const) {
  describe(`${tenant}: engine release equals the golden reference`, () => {
    const golden = JSON.parse(readFileSync(join(FIXTURES, "golden", `${tenant}.json`), "utf8")) as Golden;
    const result = renderRelease(inputFor(tenant));
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const files = new Map(result.files.map((file) => [file.path, new TextDecoder().decode(file.content)]));

    it("covers every route and the not-found page", () => {
      expect(golden.source).toBe("next export");
      expect(Object.keys(golden.routes).sort()).toEqual([...Object.keys(result.manifest.routes), "/404"].sort());
    });

    for (const route of Object.keys(golden.routes)) {
      it(`${route}: body, text, links, metas, JSON-LD and logo bytes are equal`, () => {
        const html = files.get(route === "/404" ? "/404.html" : routeFile(route))!;
        // The current page's menu link carries `aria-current` and the page its rule; the reference site has neither.
        const extracted = parityExtract(html);
        const actual = {
          ...extracted,
          body: extracted.body.replaceAll(' aria-current="page"', "").replaceAll(SITE_CHROME_CURRENT_CSS, ""),
        };
        const expected = golden.routes[route]!;
        const designed = DESIGNED[`${tenant} ${route}`];
        expect(parityDifferences(expected, actual)).toEqual(designed?.kinds ?? []);
        expect(designed ? { ...actual, body: designed.normalize(actual.body) } : actual).toEqual(expected);
      });
    }

    it("the logo is really compared (positive control)", () => {
      expect(golden.routes["/"]!.logos).toHaveLength(1);
    });
  });
}

describe("parity mode", () => {
  it("strips scripts, comments and the hidden placeholder from the body, and nothing else", () => {
    const html =
      '<html><head><title>T</title><meta name="cms-release" content="x"/></head><body><div hidden=""><!--$--><!--/$--></div><p>A<!-- --> B</p><script>x()</script></body></html>';
    expect(parityExtract(html)).toMatchObject({ body: "<p>A B</p>", metadata: ["title:T"], visibleText: "A B" });
  });

  it("reports each kind of difference", () => {
    const base = parityExtract('<html><head><title>T</title></head><body><a href="/a">A</a></body></html>');
    const other = parityExtract('<html><head><title>U</title></head><body><a href="/b">A</a></body></html>');
    expect(parityDifferences(base, other)).toEqual(["body", "links", "metadata"]);
  });
});
