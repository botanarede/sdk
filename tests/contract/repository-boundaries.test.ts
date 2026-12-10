/**
 * Boundary constraints on the real repository tree.
 *
 * Runs the actual verify-boundaries script against this repo's own src/,
 * proving (not merely asserting) that root does not import a provider SDK and
 * that the new tenancy/policy/dynamic-table modules introduce no forbidden
 * cross-entry dependency or cycle.
 */
import { describe, it, expect } from "vitest";
// @ts-expect-error — verify-boundaries.mjs is untyped JS; used here read-only to prove the boundaries on the real tree.
import { verifyBoundaries } from "../../scripts/verify-boundaries.mjs";

describe("repository boundary verification", () => {
  it("the real src/ tree passes boundary verification", async () => {
    const errors = await verifyBoundaries(process.cwd());
    expect(errors).toEqual([]);
  }, 30_000);
});
