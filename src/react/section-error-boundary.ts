/**
 * Per-section error boundary (React adapter only): a section whose component throws during render
 * or in an effect is replaced by an empty placeholder, so the chrome and the other sections stay
 * interactive. On the server it renders its children unchanged, adding no markup.
 */
import { Component, createElement, type ReactNode } from "react";

export interface SectionErrorBoundaryProps {
  readonly sectionId: string;
  readonly componentType: string;
  readonly children?: ReactNode;
}

interface SectionErrorBoundaryState {
  readonly failed: boolean;
}

export class SectionErrorBoundary extends Component<SectionErrorBoundaryProps, SectionErrorBoundaryState> {
  override state: SectionErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): SectionErrorBoundaryState {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    console.error(`CMS_SECTION_ERROR section=${this.props.sectionId} component=${this.props.componentType}`, error);
  }

  override render(): ReactNode {
    if (this.state.failed) {
      return createElement("div", { "data-section-error": this.props.sectionId });
    }
    return this.props.children;
  }
}
