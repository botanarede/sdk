export function inspectPackedFile(
  path: string,
  text: string,
  manifest: {
    name: string;
    dependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  },
  paths: ReadonlySet<string>,
  denylist?: readonly string[],
): string[];

export function installedPackageRoot(fixture: string): Promise<string>;

export const PACKAGE_FILES: readonly string[];
export const PACK_ALLOW_LIST: readonly RegExp[];
export function checkPackedPaths(paths: Iterable<string>): string[];
export const IMPLEMENTATION_SIGNATURES: readonly { readonly name: string; readonly pattern: RegExp }[];
export function parsePackageDenylist(value: string | undefined): string[];
export function scanImplementationSignatures(path: string, text: string, packageDenylist?: readonly string[]): string[];
