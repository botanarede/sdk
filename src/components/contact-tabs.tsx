/**
 * ContactTabs — section component with tab navigation.
 *
 * Renders a tabbed interface with keyboard navigation (arrow keys).
 * Accessible: uses ARIA tablist, tab, and tabpanel roles.
 */
import { createElement, useState, useCallback, useEffect } from "react";
import type { KeyboardEvent } from "react";
import type { CmsComponentProps } from "./helpers.js";
import {
  isLoading,
  isError,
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
  content?: unknown;
  /** Nested sections rendered through the host's component map. */
  sections?: unknown[];
}

/** Tab id named by the URL hash (`#guest-list`), or null. */
function tabFromHash(tabs: readonly TabDefinition[]): string | null {
  if (typeof window === "undefined") return null;
  const id = decodeURIComponent(window.location.hash.replace(/^#/, ""));
  return tabs.some((t) => t.id === id) ? id : null;
}

export function ContactTabs(props: CmsComponentProps) {
  const { sectionId } = props;

  const tabs = (props.tabs as TabDefinition[] | undefined) ?? [];
  const defaultTab = props.defaultTab as string | undefined;
  const initialTab = defaultTab && tabs.some((t) => t.id === defaultTab) ? defaultTab : (tabs[0]?.id ?? "");
  const [activeTab, setActiveTabState] = useState(initialTab);
  const renderSections = props.renderSections as ((sections: unknown) => import("react").ReactNode) | undefined;
  const leaveMessage = (props.leaveMessage as string | undefined) ?? "Discard the information you entered?";

  // The URL hash selects a tab on load and on every hash change.
  useEffect(() => {
    const sync = () => {
      const fromHash = tabFromHash(tabs);
      if (fromHash) setActiveTabState(fromHash);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [tabs.map((t) => t.id).join("|")]);

  /** Switch tabs; a panel holding a form with unsaved input asks first. */
  const setActiveTab = useCallback(
    (id: string) => {
      if (id === activeTab) return;
      const panel = typeof document === "undefined" ? null : document.getElementById(`${sectionId}-panel-${activeTab}`);
      if (panel?.querySelector('form[data-dirty="true"]') && !window.confirm(leaveMessage)) return;
      setActiveTabState(id);
      if (typeof window !== "undefined") window.history.replaceState(null, "", `#${encodeURIComponent(id)}`);
    },
    [activeTab, sectionId, leaveMessage],
  );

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
        setActiveTab(tabs[newIndex].id);
        // Focus the new tab button
        const tabButton = document.getElementById(`${sectionId}-tab-${tabs[newIndex].id}`);
        tabButton?.focus();
      }
    },
    [activeTab, tabs, sectionId],
  );

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      "Loading tabs…",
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
    return createElement("section", { "data-section-id": sectionId, style: emptyStyle }, "No tabs configured.");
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
    { "data-section-id": sectionId, style: sectionStyle },
    // Tab list
    createElement(
      "div",
      { role: "tablist", "aria-label": "Contact tabs", style: tabListStyle },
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
            onClick: () => setActiveTab(tab.id),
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
          activePanel.sections && renderSections
            ? renderSections(activePanel.sections)
            : (activePanel.content as import("react").ReactNode),
        )
      : null,
  );
}
