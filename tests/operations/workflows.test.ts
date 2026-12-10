/**
 * Workflow operation process-stub tests.
 *
 * Architecture: operational modules tested with process stubs.
 * Lifecycle operations with failure halt semantics.
 * Local testability through injected ports.
 *
 * Tests cover onboarding and update workflows, deterministic stage ordering,
 * failure halt semantics, and all edge cases.
 */
import { describe, expect, it } from "vitest";
import { onboardTenant, updateTenant } from "../../src/operations/workflows.js";
import type { WorkflowDependencies } from "../../src/operations/workflows.js";
import type { OnboardConfig, UpdateConfig } from "../../src/operations/workflow-types.js";
import type { TenantConfiguration } from "../../src/schema/index.js";
import type { TenantRepository } from "../../src/lifecycle/tenant-repository.js";
import type { ProcessExecutor } from "../../src/operations/process-executor.js";
import type { FilesystemPort } from "../../src/operations/filesystem-port.js";
import { createRegistry } from "../../src/registry/index.js";
import type { ComponentRegistry, ComponentContract } from "../../src/registry/index.js";
import { TenantLifecycleError } from "../../src/lifecycle/tenant-lifecycle-error.js";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const HERO_SECTION_CONTRACT: ComponentContract = {
  category: "section",
  configSchema: z.record(z.string(), z.any()),
  slots: [],
  dataBinding: "none",
  declaredBehaviors: [],
};

function createTestRegistry(): ComponentRegistry {
  return createRegistry({ HeroSection: HERO_SECTION_CONTRACT });
}

function createValidTenantConfig(
  tenantId: string = "test-tenant",
): TenantConfiguration {
  return {
    tenantId,
    name: "Test Tenant",
    features: {},
    pages: [
      {
        id: "home",
        route: "/",
        title: "Home",
        layoutId: "default",
        sections: [
          {
            id: "hero",
            type: "HeroSection",
          },
        ],
      },
    ],
    layouts: [
      {
        id: "default",
        slots: [{ id: "main" }],
      },
    ],
    metadata: {
      version: "1.0.0",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    },
  };
}

// ---------------------------------------------------------------------------
// Stubs
// ---------------------------------------------------------------------------

class StubTenantRepository implements TenantRepository {
  private store: Map<string, TenantConfiguration> = new Map();
  public shouldThrowOnCreate: Error | null = null;
  public shouldThrowOnUpdate: Error | null = null;
  public shouldThrowOnRead: Error | null = null;

  constructor(configs: TenantConfiguration[] = []) {
    for (const c of configs) {
      this.store.set(c.tenantId, structuredClone(c));
    }
  }

  read(tenantId: string): TenantConfiguration | null {
    if (this.shouldThrowOnRead) throw this.shouldThrowOnRead;
    const config = this.store.get(tenantId);
    return config ? structuredClone(config) : null;
  }

  create(config: TenantConfiguration): TenantConfiguration {
    if (this.shouldThrowOnCreate) throw this.shouldThrowOnCreate;
    if (this.store.has(config.tenantId)) {
      throw new TenantLifecycleError({
        operation: "create",
        code: "DUPLICATE_TENANT",
        message: `Tenant "${config.tenantId}" already exists`,
        tenantId: config.tenantId,
      });
    }
    this.store.set(config.tenantId, structuredClone(config));
    return structuredClone(config);
  }

  list() {
    return [...this.store.values()].map((c) => ({
      tenantId: c.tenantId,
      name: c.name,
      version: c.metadata.version,
      createdAt: c.metadata.createdAt,
      updatedAt: c.metadata.updatedAt,
    }));
  }

  update(
    tenantId: string,
    partial: Partial<TenantConfiguration>,
  ): TenantConfiguration {
    if (this.shouldThrowOnUpdate) throw this.shouldThrowOnUpdate;
    const existing = this.store.get(tenantId);
    if (!existing) {
      throw new TenantLifecycleError({
        operation: "update",
        code: "TENANT_NOT_FOUND",
        message: `Tenant "${tenantId}" not found`,
        tenantId,
      });
    }
    const merged = deepMergeStub(structuredClone(existing), partial);
    this.store.set(tenantId, merged);
    return structuredClone(merged);
  }

  delete(tenantId: string): void {
    this.store.delete(tenantId);
  }

  has(tenantId: string): boolean {
    return this.store.has(tenantId);
  }
}

/**
 * Deep-merge helper for tests — mirrors the production algorithm.
 */
function deepMergeStub<T extends Record<string, unknown>>(
  target: T,
  source: Partial<T>,
): T {
  const result = structuredClone(target);
  for (const key of Object.keys(source) as Array<keyof T>) {
    const sourceVal = source[key];
    const targetVal = result[key];
    if (
      sourceVal !== null &&
      sourceVal !== undefined &&
      typeof sourceVal === "object" &&
      !Array.isArray(sourceVal) &&
      targetVal !== null &&
      targetVal !== undefined &&
      typeof targetVal === "object" &&
      !Array.isArray(targetVal)
    ) {
      (result as Record<string, unknown>)[key as string] = deepMergeStub(
        targetVal as Record<string, unknown>,
        sourceVal as Record<string, unknown>,
      );
    } else {
      (result as Record<string, unknown>)[key as string] = structuredClone(sourceVal);
    }
  }
  return result;
}

class StubProcessExecutor implements ProcessExecutor {
  public calls: Array<{ command: string; cwd: string; env?: Record<string, string> }> = [];
  private nextPid = 1000;
  private runningPids: Set<number> = new Set();
  public shouldThrowOnSpawn: Error | null = null;

  async exec(
    command: string,
    options: { cwd: string; env?: Record<string, string> },
  ) {
    this.calls.push({ command, cwd: options.cwd, env: options.env as Record<string, string> | undefined });
    return { exitCode: 0, stdout: "", stderr: "" };
  }

  async spawn(
    command: string,
    options: { cwd: string; env?: Record<string, string> },
  ): Promise<{ pid: number }> {
    this.calls.push({ command, cwd: options.cwd, env: options.env as Record<string, string> | undefined });
    if (this.shouldThrowOnSpawn) throw this.shouldThrowOnSpawn;
    const pid = this.nextPid++;
    this.runningPids.add(pid);
    return { pid };
  }

  isRunning(pid: number): boolean {
    return this.runningPids.has(pid);
  }

  kill(pid: number): boolean {
    if (this.runningPids.has(pid)) {
      this.runningPids.delete(pid);
      return true;
    }
    return false;
  }
}

class StubFilesystem implements FilesystemPort {
  public files: Map<string, string> = new Map();
  public existingPaths: Set<string> = new Set();
  public createdDirs: string[] = [];

  async exists(path: string): Promise<boolean> {
    return this.existingPaths.has(path) || this.files.has(path);
  }

  async copyFile(_s: string, _d: string): Promise<void> {}
  async ensureDir(path: string): Promise<void> {
    this.createdDirs.push(path);
  }
  async readFile(path: string): Promise<string> {
    const content = this.files.get(path);
    if (content === undefined) throw new Error(`File not found: ${path}`);
    return content;
  }
  async writeFile(path: string, content: string): Promise<void> {
    this.files.set(path, content);
  }
  async deleteFile(path: string): Promise<void> {
    this.files.delete(path);
  }

  async readDir(_path: string): Promise<string[]> {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createWorkflowDeps(
  configs: TenantConfiguration[] = [],
): {
  deps: WorkflowDependencies;
  tenantRepository: StubTenantRepository;
  processExecutor: StubProcessExecutor;
  filesystem: StubFilesystem;
} {
  const tenantRepository = new StubTenantRepository(configs);
  const registry = createTestRegistry();
  const processExecutor = new StubProcessExecutor();
  const filesystem = new StubFilesystem();
  return {
    deps: { tenantRepository, registry, processExecutor, filesystem },
    tenantRepository,
    processExecutor,
    filesystem,
  };
}

// ---------------------------------------------------------------------------
// Tests: Onboarding Workflow
// ---------------------------------------------------------------------------

describe("Onboarding Workflow", () => {
  it("succeeds with valid configuration and no preview", async () => {
    const { deps, tenantRepository } = createWorkflowDeps();
    const config: OnboardConfig = {
      configuration: createValidTenantConfig("new-tenant"),
    };

    const result = await onboardTenant(config, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tenantId).toBe("new-tenant");
      expect(result.completedStages).toEqual([
        "validate-identifier",
        "validate-configuration",
        "create",
      ]);
      expect(result.previewStarted).toBe(false);
    }

    // Verify tenant was created
    expect(tenantRepository.has("new-tenant")).toBe(true);
  });

  it("succeeds with valid configuration and preview", async () => {
    const { deps } = createWorkflowDeps();
    const config: OnboardConfig = {
      configuration: createValidTenantConfig("new-tenant"),
      startPreview: true,
      previewOptions: {
        projectPath: "/project",
        command: "node botanarede.mjs serve",
        port: 3000,
        stateDir: "/state",
      },
    };

    const result = await onboardTenant(config, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.previewStarted).toBe(true);
      expect(result.completedStages).toContain("preview");
    }
  });

  it("fails at validate-identifier for invalid tenant ID", async () => {
    const { deps } = createWorkflowDeps();
    const config: OnboardConfig = {
      configuration: {
        ...createValidTenantConfig(),
        tenantId: "INVALID ID WITH SPACES",
      },
    };

    const result = await onboardTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.stage).toBe("validate-identifier");
      expect(result.failure.code).toBe("INVALID_IDENTIFIER");
      expect(result.completedStages).toEqual([]);
    }
  });

  it("fails at validate-configuration for invalid config", async () => {
    const { deps } = createWorkflowDeps();
    const invalidConfig: TenantConfiguration = {
      ...createValidTenantConfig(),
      pages: [
        {
          id: "home",
          route: "/",
          title: "Home",
          layoutId: "nonexistent-layout",
          sections: [{ id: "hero", type: "HeroSection" }],
        },
      ],
    };
    const config: OnboardConfig = {
      configuration: invalidConfig,
    };

    const result = await onboardTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.stage).toBe("validate-configuration");
      expect(result.failure.code).toBe("INVALID_CONFIGURATION");
      expect(result.completedStages).toEqual(["validate-identifier"]);
    }
  });

  it("fails at create for duplicate tenant", async () => {
    const existingConfig = createValidTenantConfig("existing-tenant");
    const { deps } = createWorkflowDeps([existingConfig]);
    const config: OnboardConfig = {
      configuration: existingConfig,
    };

    const result = await onboardTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.stage).toBe("create");
      expect(result.failure.code).toBe("DUPLICATE_TENANT");
      expect(result.completedStages).toEqual([
        "validate-identifier",
        "validate-configuration",
      ]);
    }
  });

  it("fails at create when repository throws unexpected error", async () => {
    const { deps, tenantRepository } = createWorkflowDeps();
    tenantRepository.shouldThrowOnCreate = new Error("Disk full");
    const config: OnboardConfig = {
      configuration: createValidTenantConfig("new-tenant"),
    };

    const result = await onboardTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.stage).toBe("create");
      expect(result.failure.code).toBe("CREATE_FAILED");
      expect(result.failure.message).toContain("Disk full");
    }
  });

  it("fails at preview stage when spawn fails", async () => {
    const { deps, processExecutor } = createWorkflowDeps();
    processExecutor.shouldThrowOnSpawn = new Error("Port in use");
    const config: OnboardConfig = {
      configuration: createValidTenantConfig("new-tenant"),
      startPreview: true,
      previewOptions: {
        projectPath: "/project",
        command: "node botanarede.mjs serve",
        port: 3000,
        stateDir: "/state",
      },
    };

    const result = await onboardTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.stage).toBe("preview");
      expect(result.failure.code).toBe("PREVIEW_FAILED");
      expect(result.completedStages).toContain("create");
    }
  });

  it("fails with INVALID_WORKFLOW_CONFIGURATION when preview is requested but no previewOptions", async () => {
    const { deps } = createWorkflowDeps();
    const config: OnboardConfig = {
      configuration: createValidTenantConfig("new-tenant"),
      startPreview: true,
      // previewOptions intentionally omitted
    };

    const result = await onboardTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.code).toBe("INVALID_WORKFLOW_CONFIGURATION");
      expect(result.failure.message).toContain("previewOptions");
    }
  });

  it("halts before create when validation fails (no stored state written)", async () => {
    const { deps, tenantRepository } = createWorkflowDeps();
    const invalidConfig: TenantConfiguration = {
      ...createValidTenantConfig("new-tenant"),
      pages: [
        {
          id: "home",
          route: "/",
          title: "Home",
          layoutId: "nonexistent",
          sections: [{ id: "hero", type: "HeroSection" }],
        },
      ],
    };

    const config: OnboardConfig = {
      configuration: invalidConfig,
    };

    await onboardTenant(config, deps);

    // Verify no tenant was stored
    expect(tenantRepository.has("new-tenant")).toBe(false);
  });

  describe("Stage Order", () => {
    it("executes stages in deterministic order", async () => {
      const { deps } = createWorkflowDeps();
      const config: OnboardConfig = {
        configuration: createValidTenantConfig("new-tenant"),
      };

      const result = await onboardTenant(config, deps);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.completedStages).toEqual([
          "validate-identifier",
          "validate-configuration",
          "create",
        ]);
      }
    });
  });
});

// ---------------------------------------------------------------------------
// Tests: Update Workflow
// ---------------------------------------------------------------------------

describe("Update Workflow", () => {
  it("succeeds with valid partial update and no preview", async () => {
    const existing = createValidTenantConfig("existing-tenant");
    const { deps } = createWorkflowDeps([existing]);
    const config: UpdateConfig = {
      tenantId: "existing-tenant",
      partial: { name: "Updated Name" },
    };

    const result = await updateTenant(config, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tenantId).toBe("existing-tenant");
      expect(result.completedStages).toEqual([
        "validate-identifier",
        "read-existing",
        "validate-merged",
        "update",
      ]);
      expect(result.previewStarted).toBe(false);
    }
  });

  it("succeeds with valid update and preview", async () => {
    const existing = createValidTenantConfig("existing-tenant");
    const { deps } = createWorkflowDeps([existing]);
    const config: UpdateConfig = {
      tenantId: "existing-tenant",
      partial: { name: "Updated" },
      startPreview: true,
      previewOptions: {
        projectPath: "/project",
        command: "node botanarede.mjs serve",
        port: 3000,
        stateDir: "/state",
      },
    };

    const result = await updateTenant(config, deps);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.previewStarted).toBe(true);
      expect(result.completedStages).toContain("preview");
    }
  });

  it("fails at validate-identifier for invalid tenant ID", async () => {
    const { deps } = createWorkflowDeps();
    const config: UpdateConfig = {
      tenantId: "BAD ID!!!",
      partial: { name: "Updated" },
    };

    const result = await updateTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.stage).toBe("validate-identifier");
      expect(result.failure.code).toBe("INVALID_IDENTIFIER");
      expect(result.completedStages).toEqual([]);
    }
  });

  it("fails at read-existing when tenant not found", async () => {
    const { deps } = createWorkflowDeps();
    const config: UpdateConfig = {
      tenantId: "nonexistent",
      partial: { name: "Updated" },
    };

    const result = await updateTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.stage).toBe("read-existing");
      expect(result.failure.code).toBe("TENANT_NOT_FOUND");
      expect(result.completedStages).toEqual(["validate-identifier"]);
    }
  });

  it("fails at read-existing with READ_FAILED when repository throws non-lifecycle error", async () => {
    const { deps, tenantRepository } = createWorkflowDeps();
    tenantRepository.shouldThrowOnRead = new Error("Connection lost");
    const config: UpdateConfig = {
      tenantId: "some-tenant",
      partial: { name: "Updated" },
    };

    const result = await updateTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.stage).toBe("read-existing");
      expect(result.failure.code).toBe("READ_FAILED");
      expect(result.failure.message).toContain("Connection lost");
    }
  });

  it("fails at validate-merged when merge produces invalid config", async () => {
    const existing = createValidTenantConfig("existing-tenant");
    const { deps } = createWorkflowDeps([existing]);
    // Partial that makes the config invalid (reference a nonexistent layout)
    const config: UpdateConfig = {
      tenantId: "existing-tenant",
      partial: {
        pages: [
          {
            id: "home",
            route: "/",
            title: "Home",
            layoutId: "nonexistent-layout",
            sections: [{ id: "hero", type: "HeroSection" }],
          },
        ],
      },
    };

    const result = await updateTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.stage).toBe("validate-merged");
      expect(result.failure.code).toBe("INVALID_CONFIGURATION");
      expect(result.completedStages).toEqual([
        "validate-identifier",
        "read-existing",
      ]);
    }
  });

  it("fails at update stage when repository throws", async () => {
    const existing = createValidTenantConfig("existing-tenant");
    const { deps, tenantRepository } = createWorkflowDeps([existing]);
    tenantRepository.shouldThrowOnUpdate = new Error("Write failed");
    const config: UpdateConfig = {
      tenantId: "existing-tenant",
      partial: { name: "Updated" },
    };

    const result = await updateTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.stage).toBe("update");
      expect(result.failure.code).toBe("UPDATE_FAILED");
      expect(result.failure.message).toContain("Write failed");
    }
  });

  it("fails at preview when spawn fails", async () => {
    const existing = createValidTenantConfig("existing-tenant");
    const { deps, processExecutor } = createWorkflowDeps([existing]);
    processExecutor.shouldThrowOnSpawn = new Error("Cannot bind port");
    const config: UpdateConfig = {
      tenantId: "existing-tenant",
      partial: { name: "Updated" },
      startPreview: true,
      previewOptions: {
        projectPath: "/project",
        command: "node botanarede.mjs serve",
        port: 3000,
        stateDir: "/state",
      },
    };

    const result = await updateTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.stage).toBe("preview");
      expect(result.failure.code).toBe("PREVIEW_FAILED");
      expect(result.completedStages).toContain("update");
    }
  });

  it("preserves last valid stored configuration on validation failure", async () => {
    const existing = createValidTenantConfig("existing-tenant");
    const { deps, tenantRepository } = createWorkflowDeps([existing]);
    // Try to update with invalid merge
    const config: UpdateConfig = {
      tenantId: "existing-tenant",
      partial: {
        pages: [
          {
            id: "home",
            route: "/",
            title: "Home",
            layoutId: "bad-layout",
            sections: [{ id: "hero", type: "HeroSection" }],
          },
        ],
      },
    };

    await updateTenant(config, deps);

    // Original config should be preserved
    const stored = tenantRepository.read("existing-tenant");
    expect(stored).not.toBeNull();
    expect(stored!.pages[0].layoutId).toBe("default");
  });

  it("persists the merged result after successful update", async () => {
    const existing = createValidTenantConfig("existing-tenant");
    const { deps, tenantRepository } = createWorkflowDeps([existing]);
    const config: UpdateConfig = {
      tenantId: "existing-tenant",
      partial: { name: "Updated Name" },
    };

    const result = await updateTenant(config, deps);

    expect(result.ok).toBe(true);
    // Verify the stored configuration reflects the merge
    const stored = tenantRepository.read("existing-tenant");
    expect(stored).not.toBeNull();
    expect(stored!.name).toBe("Updated Name");
    // Original fields preserved
    expect(stored!.tenantId).toBe("existing-tenant");
    expect(stored!.pages).toHaveLength(1);
  });

  it("fails with INVALID_WORKFLOW_CONFIGURATION when startPreview is true but previewOptions is missing", async () => {
    const existing = createValidTenantConfig("existing-tenant");
    const { deps } = createWorkflowDeps([existing]);
    const config: UpdateConfig = {
      tenantId: "existing-tenant",
      partial: { name: "Updated" },
      startPreview: true,
      // previewOptions intentionally omitted
    };

    const result = await updateTenant(config, deps);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.failure.code).toBe("INVALID_WORKFLOW_CONFIGURATION");
      expect(result.failure.message).toContain("previewOptions");
    }
  });

  describe("Stage Order", () => {
    it("executes stages in deterministic order", async () => {
      const existing = createValidTenantConfig("existing-tenant");
      const { deps } = createWorkflowDeps([existing]);
      const config: UpdateConfig = {
        tenantId: "existing-tenant",
        partial: { name: "Updated" },
      };

      const result = await updateTenant(config, deps);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.completedStages).toEqual([
          "validate-identifier",
          "read-existing",
          "validate-merged",
          "update",
        ]);
      }
    });
  });
});
