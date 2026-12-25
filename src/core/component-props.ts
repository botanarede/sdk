/**
 * CmsComponentProps — the universal props contract for CMS components.
 *
 * Defined at root level so that both /react and /react/components can import it
 * without boundary violations (components import from root only).
 */
import type { BehaviorPayload, BehaviorDispatchResult } from "../behaviors/dispatch.js";
import type { ImageLoader } from "./image.js";

/**
 * Props passed to every rendered CMS component instance.
 *
 * Components receive:
 * - `sectionId`: unique section identifier from the resolution plan
 * - `dispatch`: behavior dispatch callback (typed result, never throws)
 * - All other resolved configuration props spread from the resolution plan
 */
export interface CmsComponentProps {
  /** The section identifier */
  readonly sectionId: string;
  /** Behavior dispatch callback (typed result, never throws) */
  readonly dispatch: (payload: BehaviorPayload) => Promise<BehaviorDispatchResult>;
  /** Image optimizer supplied by the host app; absent = original URLs */
  readonly imageLoader?: ImageLoader;
  /** Path prefix the site is served under (`/preview/`); absent at the root. */
  readonly basePath?: string;
  /** All other resolved props from the resolution plan */
  readonly [key: string]: unknown;
}
