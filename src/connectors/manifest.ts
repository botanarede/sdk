import { z } from "zod";
import { CapabilityIdSchema } from "./catalogue.js";
import { ConnectorFieldSchema, parseFieldValues } from "./fields.js";
import type { ConnectorConfigError } from "./fields.js";

/** Integer version of this contract. A manifest declares the version it was written against. */
export const CONNECTOR_CONTRACT_VERSION = 1;

/** Neutral, lower-case ids: no provider, product or tenant name belongs in an adapter id or a port name. */
export const ADAPTER_ID_PATTERN = /^[a-z][a-z0-9-]{1,63}$/;

export const ConnectorManifestSchema = z
  .object({
    adapterId: z.string().regex(ADAPTER_ID_PATTERN),
    version: z.string().min(1).max(64),
    contract: z.number().int().min(1),
    port: z.string().regex(ADAPTER_ID_PATTERN),
    capabilities: z.array(CapabilityIdSchema).max(200),
    settings: z.array(ConnectorFieldSchema).max(50),
    credentials: z.array(ConnectorFieldSchema).max(50),
  })
  .strict()
  .superRefine((manifest, context) => {
    const capabilities = new Set<string>();
    manifest.capabilities.forEach((id, index) => {
      if (capabilities.has(id)) {
        context.addIssue({ code: "custom", path: ["capabilities", index], message: "Duplicate capability id" });
      }
      capabilities.add(id);
    });
    const keys = new Set<string>();
    for (const bucket of ["settings", "credentials"] as const) {
      manifest[bucket].forEach((field, index) => {
        if (keys.has(field.key)) {
          context.addIssue({ code: "custom", path: [bucket, index, "key"], message: "Duplicate field key" });
        }
        keys.add(field.key);
      });
    }
  });

export type ConnectorManifest = z.infer<typeof ConnectorManifestSchema>;

/** Thrown at author time for an invalid manifest. It lists paths and reasons, never values. */
export class ConnectorManifestError extends Error {
  readonly issues: readonly { readonly path: string; readonly message: string }[];

  constructor(issues: readonly { readonly path: string; readonly message: string }[]) {
    super(
      `Invalid connector manifest: ${issues.map((issue) => `${issue.path || "(root)"}: ${issue.message}`).join("; ")}`,
    );
    this.name = "ConnectorManifestError";
    this.issues = issues;
  }
}

/** Validates and types a manifest. No I/O; throws `ConnectorManifestError` when it is invalid. */
export function defineConnectorManifest(manifest: ConnectorManifest): ConnectorManifest {
  const parsed = ConnectorManifestSchema.safeParse(manifest);
  if (!parsed.success) {
    throw new ConnectorManifestError(
      parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
    );
  }
  return parsed.data;
}

export type ConnectorConfigResult =
  | {
      readonly ok: true;
      readonly settings: Record<string, unknown>;
      readonly credentials: Record<string, unknown>;
    }
  | { readonly ok: false; readonly errors: readonly ConnectorConfigError[] };

/**
 * Validates a tenant's settings and credentials against a manifest. Only declared fields are read; the errors
 * name a field and a code and never echo a value. The platform API and a self-hosted host call the same function.
 */
export function parseConnectorConfig(
  manifest: Pick<ConnectorManifest, "settings" | "credentials">,
  input: { readonly settings?: unknown; readonly credentials?: unknown },
): ConnectorConfigResult {
  const settings = parseFieldValues(manifest.settings, input.settings, "settings");
  const credentials = parseFieldValues(manifest.credentials, input.credentials, "credentials");
  const errors = [...settings.errors, ...credentials.errors];
  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, settings: settings.values, credentials: credentials.values };
}
