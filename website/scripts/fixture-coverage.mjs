/**
 * Report which registry components have a synthetic playground fixture.
 *
 * T4a only reports: the build stays green while the first fixture batch is added. T4b turns a missing fixture into a
 * build failure. Run before `astro build`, so the coverage line is always in the build log.
 */
import path from "node:path";
import { playgroundEntries } from "./playground-fixtures.mjs";

const entries = playgroundEntries();
const covered = entries.filter((entry) => entry.hasFixture);
const missing = entries.filter((entry) => !entry.hasFixture);

console.log(`Registry components: ${entries.length}`);
console.log(`With fixture: ${covered.map((entry) => entry.key).join(", ") || "none"}`);
console.log(`Without fixture: ${missing.map((entry) => entry.key).join(", ") || "none"}`);
console.log(
  `covered ${covered.length}/${entries.length}, missing: ${
    missing.map((entry) => `${entry.key} (${path.basename(entry.fixturePath)})`).join(", ") || "none"
  }`,
);

process.exitCode = 0;
