/**
 * ComponentRegistry — immutable typed component registry.
 *
 * A frozen value mapping case-sensitive PascalCase keys to typed Component Contracts.
 * Extension returns a new frozen instance; duplicate keys fail immediately.
 *
 * Architecture: immutable typed component registry, no mutation.
 */
import type { ComponentContract, FieldAnnotation } from "./component-contract.js";
import { RegistryCollisionError } from "./registry-collision-error.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * A read-only map of PascalCase component keys to their contracts.
 */
export type ContractMap = Readonly<Record<string, ComponentContract>>;

/**
 * The Component Registry: a frozen value with a published contract map.
 * Both the registry object and its contract map are frozen (Object.freeze).
 */
export interface ComponentRegistry {
  /** The frozen map of component keys to contracts */
  readonly contracts: ContractMap;

  /** Number of registered components */
  readonly size: number;

  /** Check if a key is registered */
  has(key: string): boolean;

  /** Get a contract by key, or undefined if not registered */
  get(key: string): ComponentContract | undefined;

  /** Get all registered keys */
  keys(): readonly string[];
}

// ---------------------------------------------------------------------------
// Internal Implementation
// ---------------------------------------------------------------------------

/**
 * Deep-freeze a ComponentContract: freezes the contract object itself,
 * plus its slots, declaredBehaviors and any capability arrays. Returns a
 * frozen copy that keeps every field of the given contract.
 */
function deepFreezeContract(contract: ComponentContract): ComponentContract {
  const fields: Record<string, FieldAnnotation> | undefined =
    contract.fields !== undefined
      ? Object.freeze(
          Object.fromEntries(
            Object.entries(contract.fields).map(([path, annotation]) => [path, Object.freeze({ ...annotation })]),
          ),
        )
      : undefined;
  const frozen: ComponentContract = Object.freeze({
    ...contract,
    slots: Object.freeze([...contract.slots]),
    declaredBehaviors: Object.freeze([...contract.declaredBehaviors]),
    ...(contract.interactions !== undefined ? { interactions: Object.freeze([...contract.interactions]) } : {}),
    ...(contract.motion !== undefined ? { motion: Object.freeze([...contract.motion]) } : {}),
    ...(fields !== undefined ? { fields } : {}),
  });
  return frozen;
}

/**
 * Validates a registry key: must be a non-empty string starting with an uppercase letter.
 * Keys are case-sensitive PascalCase identifiers.
 */
function isValidRegistryKey(key: string): boolean {
  return key.length > 0 && /^[A-Z]/.test(key);
}

class ComponentRegistryImpl implements ComponentRegistry {
  readonly contracts: ContractMap;
  readonly size: number;

  private readonly _keys: readonly string[];
  /** Null-prototype store to avoid Object.prototype pollution */
  private readonly _store: Record<string, ComponentContract>;

  constructor(contracts: Record<string, ComponentContract>) {
    // Create a null-prototype object to avoid prototype pollution
    const store: Record<string, ComponentContract> = Object.create(null) as Record<string, ComponentContract>;
    for (const key of Object.keys(contracts)) {
      if (!isValidRegistryKey(key)) {
        throw new Error(
          `Invalid registry key "${key}": must be a non-empty PascalCase identifier (starts with uppercase)`,
        );
      }
      // Deep-freeze each contract to prevent mutation through shared references
      store[key] = deepFreezeContract(contracts[key]);
    }
    this._store = store;
    this.contracts = Object.freeze({ ...store });
    this._keys = Object.freeze(Object.keys(store));
    this.size = this._keys.length;
  }

  has(key: string): boolean {
    return key in this._store;
  }

  get(key: string): ComponentContract | undefined {
    if (key in this._store) {
      return this._store[key];
    }
    return undefined;
  }

  keys(): readonly string[] {
    return this._keys;
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Create a new Component Registry from a map of contracts.
 *
 * The resulting registry and its contract map are frozen. Individual contracts
 * are deep-copied and frozen to prevent mutation through shared references.
 * Keys must be non-empty PascalCase identifiers (start with uppercase letter).
 *
 * @param contracts - Record of component keys to contracts
 * @returns A frozen ComponentRegistry
 * @throws Error if any key is not a valid PascalCase identifier
 */
export function createRegistry(contracts: Record<string, ComponentContract> = {}): ComponentRegistry {
  const registry = new ComponentRegistryImpl(contracts);
  return Object.freeze(registry);
}

/**
 * Extend a base registry with additional contracts, returning a new frozen registry.
 *
 * The base registry remains unchanged (immutable extension).
 * Duplicate keys throw a RegistryCollisionError immediately.
 *
 * @param base - The existing registry to extend
 * @param additions - New contracts to add
 * @returns A new frozen ComponentRegistry containing base + additions
 * @throws RegistryCollisionError if any addition key already exists in base
 */
export function extendRegistry(
  base: ComponentRegistry,
  additions: Record<string, ComponentContract>,
): ComponentRegistry {
  // Check for collisions before any mutation
  for (const key of Object.keys(additions)) {
    if (base.has(key)) {
      throw new RegistryCollisionError(key);
    }
  }

  // Merge contracts into a new record
  const merged: Record<string, ComponentContract> = { ...base.contracts, ...additions };
  return createRegistry(merged);
}
