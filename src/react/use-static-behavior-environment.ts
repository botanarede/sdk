/**
 * The React adapter over the framework-free behaviours core: one stable static
 * environment per mount, built from the handler registry. A host that wants its
 * own handlers passes `environment` to `CmsProvider` instead; a future framework
 * adapter exposes the same one-liner over `@botanarede/sdk/behaviors`.
 */
import { useMemo } from "react";
import type { BehaviorEnvironment } from "../behaviors/dispatch.js";
import { createStaticBehaviorEnvironment } from "../behaviors/static-handlers.js";

export function useStaticBehaviorEnvironment(): BehaviorEnvironment {
  return useMemo(() => createStaticBehaviorEnvironment(), []);
}
