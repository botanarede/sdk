/**
 * ContactTabsAdvanced — promoted app-local component with tab-sync behavior.
 *
 * Similar to ContactTabs but dispatches tab-sync behaviors for
 * cross-component synchronization.
 */
import { createElement, useState, useCallback, useEffect } from "react";
import type { KeyboardEvent } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import { TAB_SYNC_EVENT } from "../../behaviors/dispatch.js";
import {
  isLoading,
  isError,
  dispatchWithWarning,
  getErrorMessage,
  css,
  sectionStyle,
  loadingStyle,
  errorStyle,
  emptyStyle,
} from "./helpers.js";

interface TabDefinition {
  id: string;
  label: string;
  /** Nested sections rendered through the host's component map. */
  sections?: unknown[];
}

export function ContactTabsAdvanced(props: CmsComponentProps) {
  const { sectionId, dispatch } = props;
  const renderSections = props.renderSections as ((sections: unknown) => import("react").ReactNode) | undefined;

  const tabs = (props.tabs as TabDefinition[] | undefined) ?? [];
  const defaultTab = props.defaultTab as string | undefined;
  const tabGroupId = (props.tabGroupId as string) ?? sectionId;
  const initialTab = defaultTab && tabs.some((t) => t.id === defaultTab) ? defaultTab : (tabs[0]?.id ?? "");
  const [activeTab, setActiveTab] = useState(initialTab);

  const selectTab = useCallback(
    (tabId: string) => {
      setActiveTab(tabId);
      // Dispatch tab-sync behavior for cross-component synchronization
      void dispatchWithWarning(sectionId, dispatch, {
        kind: "tab-sync",
        tabGroupId,
        tabId,
      });
    },
    [dispatch, sectionId, tabGroupId],
  );

  // Another instance in the same group selected a tab: follow it without dispatching again.
  useEffect(() => {
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ tabGroupId?: unknown; tabId?: unknown }>).detail;
      if (detail?.tabGroupId !== tabGroupId || typeof detail.tabId !== "string") return;
      if (tabs.some((tab) => tab.id === detail.tabId)) setActiveTab(detail.tabId);
    };
    document.addEventListener(TAB_SYNC_EVENT, listener);
    return () => document.removeEventListener(TAB_SYNC_EVENT, listener);
  }, [tabGroupId, tabs]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>) => {
      const currentIndex = tabs.findIndex((t) => t.id === activeTab);
      let newIndex = currentIndex;

      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        newIndex = (currentIndex + 1) % tabs.length;
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        newIndex = (currentIndex - 1 + tabs.length) % tabs.length;
      } else if (e.key === "Home") {
        e.preventDefault();
        newIndex = 0;
      } else if (e.key === "End") {
        e.preventDefault();
        newIndex = tabs.length - 1;
      }

      if (newIndex !== currentIndex) {
        selectTab(tabs[newIndex].id);
        const tabButton = document.getElementById(`${sectionId}-tab-${tabs[newIndex].id}`);
        tabButton?.focus();
      }
    },
    [activeTab, tabs, sectionId, selectTab],
  );

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.tabs.loading"),
    );
  }

  if (isError(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: errorStyle, role: "alert" },
      getErrorMessage(props),
    );
  }

  if (tabs.length === 0) {
    return createElement("section", { "data-section-id": sectionId, style: emptyStyle }, uiText("ui.tabs.empty"));
  }

  const tabListStyle = {
    display: "flex",
    borderBottom: `1px solid ${css.border}`,
    gap: "0",
    marginBottom: "1rem",
    overflowX: "auto" as const,
  };

  const tabButtonBase = {
    padding: "0.75rem 1rem",
    border: "none",
    borderBottom: "2px solid transparent",
    background: "none",
    cursor: "pointer",
    fontSize: "0.875rem",
    fontWeight: 500,
    color: css.textMuted,
    whiteSpace: "nowrap" as const,
  };

  const activeTabButton = {
    ...tabButtonBase,
    color: css.accent,
    borderBottomColor: css.accent,
  };

  const activePanel = tabs.find((t) => t.id === activeTab);

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "data-tab-group": tabGroupId },
    // Tab list
    createElement(
      "div",
      { role: "tablist", "aria-label": uiText("ui.tabs.label"), style: tabListStyle },
      ...tabs.map((tab) =>
        createElement(
          "button",
          {
            key: tab.id,
            id: `${sectionId}-tab-${tab.id}`,
            role: "tab",
            "aria-selected": tab.id === activeTab,
            "aria-controls": `${sectionId}-panel-${tab.id}`,
            tabIndex: tab.id === activeTab ? 0 : -1,
            onClick: () => selectTab(tab.id),
            onKeyDown: handleKeyDown,
            style: tab.id === activeTab ? activeTabButton : tabButtonBase,
          },
          tab.label,
        ),
      ),
    ),
    // Tab panel
    activePanel
      ? createElement(
          "div",
          {
            // The key makes a new tab a new element, so the motion CSS can fade it in; it adds no markup.
            key: activePanel.id,
            id: `${sectionId}-panel-${activePanel.id}`,
            role: "tabpanel",
            "aria-labelledby": `${sectionId}-tab-${activePanel.id}`,
            tabIndex: 0,
          },
          activePanel.sections && renderSections ? renderSections(activePanel.sections) : null,
        )
      : null,
  );
}
