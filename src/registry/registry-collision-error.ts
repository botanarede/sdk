/**
 * RegistryCollisionError — typed error for duplicate key registration.
 *
 * Architecture: duplicate keys fail immediately with an explicit error.
 * Error idiom: explicit typed error, never last-write-wins.
 */
export class RegistryCollisionError extends Error {
  public readonly code = "REGISTRY_COLLISION" as const;
  public readonly key: string;

  constructor(key: string) {
    super(`Registry collision: component key "${key}" already exists`);
    this.name = "RegistryCollisionError";
    this.key = key;
  }
}
