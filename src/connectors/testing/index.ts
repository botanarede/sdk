/**
 * Conformance kit for connector adapters: a runner-agnostic report, a scripted studio fake and a fake list function,
 * and a messaging and a model fake, each with its own runner. No test framework, no network, synthetic data only.
 * Imports only `zod`.
 */
export { runConformance } from "./conformance.js";
export type { ConformanceCheck, ConformanceListSubject, ConformanceOptions, ConformanceReport } from "./conformance.js";
export {
  STUDIO_FAKE_SCENARIOS,
  STUDIO_READ_FAKE_SCENARIOS,
  createStudioFake,
  createStudioFakeList,
} from "./studio-fake.js";
export type {
  StudioFake,
  StudioFakeCall,
  StudioFakeOptions,
  StudioFakeScenario,
  StudioReadFakeScenario,
  StudioFakeVariant,
} from "./studio-fake.js";
export { runMessagingConformance } from "./messaging-conformance.js";
export type { MessagingConformanceOptions } from "./messaging-conformance.js";
export { MESSAGING_FAKE_SCENARIOS, createMessagingFake } from "./messaging-fake.js";
export type {
  MessagingFake,
  MessagingFakeCall,
  MessagingFakeInbound,
  MessagingFakeOptions,
  MessagingFakeScenario,
  MessagingFakeVariant,
} from "./messaging-fake.js";
export { runModelConformance } from "./model-conformance.js";
export type { ModelConformanceOptions } from "./model-conformance.js";
export { MODEL_FAKE_SCENARIOS, createModelFake } from "./model-fake.js";
export type { ModelFake, ModelFakeCall, ModelFakeOptions, ModelFakeScenario, ModelFakeVariant } from "./model-fake.js";
