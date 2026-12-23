import { readdir, readFile, stat } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Neutrality guard (no tenant identifiers or credentials in the repository).
 *
 * Fails when the repository contains credential patterns, or when any file path
 * or file content contains an identifier listed in the TENANT_DENYLIST
 * environment variable (comma-separated, case-insensitive). The denylist is
 * supplied by the environment only and is never stored in the repository, so
 * matches are reported by entry index, never by value.
 *
 * Sources under `src/connectors/` are also scanned for platform implementation details (routes, vault and
 * credential-opening vocabulary, secret names, hosts, registry internals).
 *
 * It also fails when internal planning labels (acceptance-criterion, task, decision, story or epic ids) appear in
 * `src`, `tests` or `scripts`. Lines carrying a data URI are exempt.
 */

const SKIPPED_DIRECTORIES = new Set([".git", "node_modules", "dist", "coverage", ".pnpm-store", ".next", ".turbo"]);

const MAX_FILE_BYTES = 2 * 1024 * 1024;

export const CREDENTIAL_PATTERNS = [
  { name: "private key block", pattern: /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/ },
  { name: "service account JSON", pattern: /"type"\s*:\s*"service_account"/ },
  { name: "private_key field", pattern: /"private_key"\s*:\s*"/ },
  { name: "AWS access key id", pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: "Google API key", pattern: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/ },
  { name: "GitHub token", pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})/ },
  { name: "Slack token", pattern: /\bxox[abposr]-[A-Za-z0-9-]{10,}/ },
  { name: "Stripe live secret key", pattern: /\b[sr]k_live_[A-Za-z0-9]{16,}/ },
];

const PLANNING_LABEL_SCOPE = /^(?:src|tests|scripts)\//;
// The guard and its test spell out the patterns, so they are the only allowlisted files.
const PLANNING_LABEL_ALLOWLIST = new Set(["scripts/verify-neutrality.mjs", "tests/neutrality.test.ts"]);
// Id forms are case-sensitive; the prose words are not.
const PLANNING_ID_PATTERN =
  /(?<!#)\b(?:AC[- ]?[0-9]+|T[0-9]{1,2}|D[0-9]{1,2}|OD-[0-9]+|Story[- ]?[0-9]+(?:\.[0-9]+)?|Epic[- ]?[0-9]+)\b/;
const PLANNING_WORD_PATTERN = /\b(?:story|stories|epic)\b/i;

// The connector contracts are shapes only. They must reveal nothing of the platform that implements them: no route,
// vault or credential-opening vocabulary, no secret or variable name, no host, and no registry internals.
const CONNECTOR_SCOPE = /^src\/connectors\//;
export const CONNECTOR_PATTERNS = [
  { name: "platform route", pattern: /(?<![\w.])\/api\//i },
  { name: "vault or credential-opening flow", pattern: /\b(?:vault|seal|sealed|unseal|decrypt\w*|encrypt\w*|AAD)\b/i },
  { name: "secret or variable name", pattern: /\b(?:STUDIO_SYSTEM_\w*|INTEGRATION_CREDENTIALS\w*)|studio-system-/ },
  { name: "URL or host literal", pattern: /\b(?:https?|wss?):\/\/|\blocalhost\b|\b\d{1,3}(?:\.\d{1,3}){3}\b/i },
  { name: "registry internals", pattern: /\bregistry\b/i },
];

/** Parse the TENANT_DENYLIST value into lower-case, non-empty entries. */
export function parseDenylist(value) {
  if (!value) return [];
  return value
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
}

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = resolve(directory, entry.name);
      if (entry.isDirectory()) {
        return SKIPPED_DIRECTORIES.has(entry.name) ? [] : listFiles(path);
      }
      return entry.isFile() ? [path] : [];
    }),
  );
  return files.flat().sort();
}

function toPosix(path) {
  return path.split(sep).join("/");
}

/** Return sorted, de-duplicated violation messages for the tree at `projectRoot`. */
export async function verifyNeutrality(projectRoot = process.cwd(), denylistValue = process.env.TENANT_DENYLIST) {
  const root = resolve(projectRoot);
  const denylist = parseDenylist(denylistValue);
  const errors = [];

  for (const file of await listFiles(root)) {
    const relativePath = toPosix(relative(root, file));
    const lowerPath = relativePath.toLowerCase();

    denylist.forEach((entry, index) => {
      if (lowerPath.includes(entry)) {
        errors.push(`${relativePath}: file path contains denylist entry #${index + 1}`);
      }
    });

    if ((await stat(file)).size > MAX_FILE_BYTES) continue;
    const buffer = await readFile(file);
    if (buffer.includes(0)) continue; // binary file

    const lines = buffer.toString("utf8").split(/\r?\n/);
    lines.forEach((line, lineIndex) => {
      const location = `${relativePath}:${lineIndex + 1}`;
      for (const { name, pattern } of CREDENTIAL_PATTERNS) {
        if (pattern.test(line)) errors.push(`${location}: credential pattern (${name})`);
      }
      if (CONNECTOR_SCOPE.test(relativePath)) {
        for (const { name, pattern } of CONNECTOR_PATTERNS) {
          if (pattern.test(line)) errors.push(`${location}: connector contract reveals implementation (${name})`);
        }
      }
      if (
        PLANNING_LABEL_SCOPE.test(relativePath) &&
        !PLANNING_LABEL_ALLOWLIST.has(relativePath) &&
        !line.includes("data:") &&
        (PLANNING_ID_PATTERN.test(line) || PLANNING_WORD_PATTERN.test(line))
      ) {
        errors.push(`${location}: internal planning label`);
      }
      if (denylist.length > 0) {
        const lowerLine = line.toLowerCase();
        denylist.forEach((entry, index) => {
          if (lowerLine.includes(entry)) errors.push(`${location}: contains denylist entry #${index + 1}`);
        });
      }
    });
  }

  return [...new Set(errors)].sort();
}

async function main() {
  const denylist = parseDenylist(process.env.TENANT_DENYLIST);
  const errors = await verifyNeutrality(process.argv[2]);
  if (errors.length > 0) {
    console.error(`Neutrality verification failed:\n${errors.map((error) => `- ${error}`).join("\n")}`);
    process.exitCode = 1;
    return;
  }
  const scope =
    denylist.length > 0
      ? `credential patterns and ${denylist.length} denylist entries`
      : "credential patterns (TENANT_DENYLIST unset)";
  console.log(`Neutrality verification passed: ${scope}.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
