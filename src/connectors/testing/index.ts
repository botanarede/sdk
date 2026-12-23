/**
 * Conformance kit for connector adapters: a runner-agnostic report, a scripted studio fake and a fake list function.
 * No test framework, no network, synthetic data only. Imports only `zod`.
 */
export { runConformance } from "./conformance.js";
export type { ConformanceCheck, ConformanceListSubject, ConformanceOptions, ConformanceReport } from "./conformance.js";
export { STUDIO_FAKE_SCENARIOS, createStudioFake, createStudioFakeList } from "./studio-fake.js";
export type {
  StudioFake,
  StudioFakeCall,
  StudioFakeOptions,
  StudioFakeScenario,
  StudioFakeVariant,
} from "./studio-fake.js";
