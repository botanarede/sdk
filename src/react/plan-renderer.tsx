/**
 * PlanRenderer — renders a ResolutionPlan using a runtime component map.
 *
 * Architecture: registry-driven rendering, deterministic resolution.
 * Missing runtime registrations produce a predictable error state, not a throw.
 */
import { createElement, Fragment } from "react";
import type { ComponentType, ReactNode } from "react";
import type { ResolutionPlan, ResolvedInstance } from "../resolution/index.js";
import type { CmsComponentProps } from "../core/component-props.js";
import { useCmsContext } from "./cms-context.js";
import { SectionErrorBoundary } from "./section-error-boundary.js";
import { uiText } from "../text/index.js";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

// Re-export CmsComponentProps from root for backward compatibility
export type { CmsComponentProps } from "../core/component-props.js";

/**
 * A runtime component map: PascalCase type key → React component.
 */
export type ComponentMap = Readonly<Record<string, ComponentType<CmsComponentProps>>>;

/**
 * Props for the PlanRenderer component.
 */
export interface PlanRendererProps {
  /** The resolution plan to render */
  readonly plan: ResolutionPlan;
  /** Runtime component map (PascalCase keys → React components) */
  readonly components: ComponentMap;
  /** Optional fallback for missing component registrations */
  readonly renderError?: (instance: ResolvedInstance, error: string) => ReactNode;
}

// ---------------------------------------------------------------------------
// Default Error Render
// ---------------------------------------------------------------------------

/**
 * Default error state renderer for missing runtime registrations.
 * Produces a predictable, visible error element.
 */
function defaultRenderError(instance: ResolvedInstance, error: string): ReactNode {
  return createElement(
    "div",
    {
      "data-cms-error": true,
      "data-section-id": instance.sectionId,
      "data-component-type": instance.componentType,
      style: {
        padding: "1rem",
        border: "1px solid #dc2626",
        borderRadius: "4px",
        backgroundColor: "#fef2f2",
        color: "#991b1b",
        fontFamily: "monospace",
        fontSize: "0.875rem",
      },
    },
    uiText("ui.section.error", undefined, { message: error }),
  );
}

// ---------------------------------------------------------------------------
// PlanRenderer Component
// ---------------------------------------------------------------------------

/**
 * Renders a ResolutionPlan by mapping resolved instances to React components.
 *
 * - Iterates slots in order, then instances within each slot.
 * - Looks up each instance's componentType in the runtime component map.
 * - Missing registrations produce a predictable error state.
 * - Resolved props and a behavior dispatch callback are passed to each component.
 * - Empty plans (plan.empty === true) render nothing.
 */
export function PlanRenderer({ plan, components, renderError = defaultRenderError }: PlanRendererProps): ReactNode {
  const { dispatch } = useCmsContext();

  // Empty plans render nothing
  if (plan.empty) {
    return null;
  }

  /**
   * Render nested sections (e.g. the panels of a tabbed section) with the
   * same component map. Nested sections are plain config: no feature gate
   * and no binding — a nested component that needs data fetches it itself.
   */
  const renderSections = (sections: unknown): ReactNode => {
    if (!Array.isArray(sections)) return null;
    return createElement(
      Fragment,
      null,
      ...sections.map((raw, index) => {
        const section = (raw ?? {}) as { id?: unknown; type?: unknown; props?: unknown };
        const sectionId = typeof section.id === "string" ? section.id : `nested-${index}`;
        const componentType = typeof section.type === "string" ? section.type : "";
        const Component = components[componentType];
        const nestedProps =
          section.props !== null && typeof section.props === "object" ? (section.props as Record<string, unknown>) : {};
        if (!Component) {
          return createElement(
            Fragment,
            { key: sectionId },
            renderError(
              { sectionId, componentType, props: nestedProps } as unknown as ResolvedInstance,
              `Component "${componentType}" is not registered in the runtime component map.`,
            ),
          );
        }
        return createElement(
          SectionErrorBoundary,
          { key: sectionId, sectionId, componentType },
          createElement(Component, { ...nestedProps, sectionId, dispatch, renderSections }),
        );
      }),
    );
  };

  const elements: ReactNode[] = [];

  for (const slot of plan.slots) {
    for (const instance of slot.instances) {
      const Component = components[instance.componentType];

      if (!Component) {
        elements.push(
          createElement(
            Fragment,
            { key: instance.sectionId },
            renderError(
              instance,
              `Component "${instance.componentType}" is not registered in the runtime component map.`,
            ),
          ),
        );
        continue;
      }

      const element = createElement(
        SectionErrorBoundary,
        { key: instance.sectionId, sectionId: instance.sectionId, componentType: instance.componentType },
        createElement(Component, {
          ...instance.props,
          sectionId: instance.sectionId,
          dispatch,
          renderSections,
        }),
      );
      // A section with a surface or a reveal sits in a wrapper (the theme defines the surface's variables, the motion
      // CSS the reveal); without either the tree is unchanged.
      const wrapperProps = {
        ...(instance.surface ? { "data-cms-surface": instance.surface } : {}),
        ...(instance.reveal ? { "data-cms-reveal": instance.reveal } : {}),
      };
      elements.push(
        Object.keys(wrapperProps).length > 0
          ? createElement("div", { key: instance.sectionId, ...wrapperProps }, element)
          : element,
      );
    }
  }

  return createElement(Fragment, null, ...elements);
}
