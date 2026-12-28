import type { RegistryDesignManifest } from "../../src/registry/design-manifest.js";

export interface PreviewSource {
  key: string;
  slug: string;
  title: string;
  argTypes: Record<string, { control: { type: string }; options?: unknown[] }>;
  args: Record<string, unknown>;
}

export function kebabKey(key: string): string;
export function previewSources(
  manifest: RegistryDesignManifest,
  fixtures: Record<string, Record<string, unknown>>,
): { previews: PreviewSource[]; problems: string[] };
export function checkPreviews(manifest: RegistryDesignManifest, previews: readonly PreviewSource[]): string[];
export function previewModule(preview: PreviewSource): string;
