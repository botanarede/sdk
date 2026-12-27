import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { V1_COMPONENT_CONTRACTS } from "@botanarede/sdk";

/**
 * `website/fixtures/`, where one synthetic JSON config may exist per registry key.
 *
 * Astro bundles this module for `getStaticPaths`, so a source-relative URL would point into the build output. The
 * build runs from `website/`; the second candidate also supports a run from the repository root.
 */
const fixtureDirectoryCandidates = [
  path.resolve(process.cwd(), "fixtures"),
  path.resolve(process.cwd(), "website", "fixtures"),
];
export const FIXTURES_DIRECTORY =
  fixtureDirectoryCandidates.find((candidate) => existsSync(candidate)) ?? fixtureDirectoryCandidates[0];

/** `FaqAccordion` -> `faq-accordion`, the fixture file name and playground URL segment. */
export function kebabKey(key) {
  return key
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-z\d])([A-Z])/g, "$1-$2")
    .toLowerCase();
}

/**
 * Components whose preview needs data the playground cannot supply. The page says so instead of pretending the
 * empty render is the component's normal state.
 */
const EMPTY_STATE_NOTES = {
  MarkdownPage: "needs bound data: preview shows the empty state",
  DeclaredForm: "needs bound data: preview shows the empty state",
  ContactSection: "the host draws the declared form: preview shows the contact details only",
  ContactSectionConnected: "the host draws the declared form: preview shows the contact details only",
};

/**
 * Every registry key with the fixture path it would use. A key has a playground page exactly when
 * `website/fixtures/<kebab-key>.json` exists.
 */
export function playgroundEntries() {
  return Object.keys(V1_COMPONENT_CONTRACTS).map((key) => {
    const slug = kebabKey(key);
    const fixturePath = path.join(FIXTURES_DIRECTORY, `${slug}.json`);
    return {
      key,
      slug,
      fixturePath,
      hasFixture: existsSync(fixturePath),
      note: EMPTY_STATE_NOTES[key] ?? null,
    };
  });
}

/** Read a fixture as the plain JSON config its component receives. */
export function readFixture(fixturePath) {
  return JSON.parse(readFileSync(fixturePath, "utf8"));
}
