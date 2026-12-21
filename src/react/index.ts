/**
 * React entry point — @botanarede/sdk/react
 *
 * Provider, hooks, renderer, and Markdown component for the CMS SDK.
 * This entry imports root only.
 */

// Provider
export { CmsProvider } from "./cms-provider.js";
export type { CmsProviderProps } from "./cms-provider.js";

// Context (type only — consumers use hooks)
export type { CmsContextValue } from "./cms-context.js";

// Static behaviour environment (the React adapter over /behaviors)
export { useStaticBehaviorEnvironment } from "./use-static-behavior-environment.js";

// Hooks
export { useTenant, useServices, useBehavior, useBehaviorEnvironment, useBinding, useWriteDocument } from "./hooks.js";
export type { BindingState, MutationState, UseWriteDocumentResult } from "./hooks.js";

// Renderer
export { PlanRenderer } from "./plan-renderer.js";
export type { CmsComponentProps, ComponentMap, PlanRendererProps } from "./plan-renderer.js";

// Markdown
export { CmsMarkdown } from "./cms-markdown.js";
export type { CmsMarkdownProps } from "./cms-markdown.js";

// Form renderer
export { FormRenderer } from "./form-renderer.js";
export type { FormRendererProps, FieldExtras, FieldChoice } from "./form-renderer.js";
export { DeclaredForm } from "./declared-form.js";
export type { DeclaredFormProps } from "./declared-form.js";
