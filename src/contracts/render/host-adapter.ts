/**
 * Host adapter contracts. Types only: host writers and publishers
 * implement them outside the SDK.
 */
import type { ReleaseFile, ReleaseManifest, ReleaseRequirement } from "./release-manifest.js";

export type HostCapabilities = Readonly<Record<ReleaseRequirement, boolean>>;

/** What a symbolic upstream (`platform-api`) resolves to. Comes from the adapter's configuration, never from Git. */
export type UpstreamRef =
  | { readonly kind: "service"; readonly serviceId: string; readonly region: string }
  | { readonly kind: "url"; readonly url: string };

export interface HostConfigGap {
  readonly requirement: ReleaseRequirement;
  readonly effect: string;
}

/** Export only: turns a neutral release into a host's config files or settings. Pure, no I/O. */
export interface HostConfigWriter {
  readonly id: string;
  readonly capabilities: HostCapabilities;
  write(
    manifest: ReleaseManifest,
    options: { readonly upstreams: Readonly<Record<string, UpstreamRef>> },
  ): {
    readonly files: Readonly<Record<string, Uint8Array>>;
    readonly settings?: unknown;
    readonly gaps: readonly HostConfigGap[];
  };
}

/** Append-only error codes of a publish. */
export const PUBLISH_ERROR_CODES = [
  "requirements_not_met",
  "target_refused",
  "upload_failed",
  "finalize_failed",
  "release_failed",
  "host_publish_failed",
] as const;
export type PublishErrorCode = (typeof PUBLISH_ERROR_CODES)[number];

export interface HostTarget {
  /** Opaque host-specific target reference, resolved by the caller from the tenant record. */
  readonly ref: string;
}

export type PublishResult =
  | { readonly ok: true; readonly hostVersion: string; readonly uploaded: number; readonly skipped: number }
  | { readonly ok: false; readonly code: PublishErrorCode; readonly stage: string };

/** Export and publish: a writer plus a deployer for that host's API. */
export interface HostPublisher extends HostConfigWriter {
  publish(
    release: { readonly files: readonly ReleaseFile[]; readonly manifest: ReleaseManifest },
    target: HostTarget,
    signal: AbortSignal,
  ): Promise<PublishResult>;
  /** A data-only release: the live file map with only the data files replaced. */
  publishData(
    live: { readonly manifest: ReleaseManifest },
    dataFiles: readonly ReleaseFile[],
    target: HostTarget,
    signal: AbortSignal,
  ): Promise<PublishResult>;
  live(
    target: HostTarget,
    signal: AbortSignal,
  ): Promise<{ readonly hostVersion: string; readonly releaseId?: string } | null>;
  rollback(target: HostTarget, hostVersion: string, signal: AbortSignal): Promise<PublishResult>;
}
