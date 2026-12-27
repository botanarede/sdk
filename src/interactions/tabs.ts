/** Keyboard and focus behaviour shared by tabbed collection components. */

/** The tab index an ARIA tab key selects, or `undefined` when the key is not a tab navigation key. */
export function tabIndexForKey(key: string, current: number, count: number): number | undefined {
  if (count <= 0) return undefined;
  if (key === "ArrowRight" || key === "ArrowDown") return (current + 1) % count;
  if (key === "ArrowLeft" || key === "ArrowUp") return (current - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return undefined;
}

/** Focus a tab after its selection changed with the keyboard. */
export function focusTab(sectionId: string, index: number): void {
  document.getElementById(`${sectionId}-tab-${index}`)?.focus();
}
