export function query(container: HTMLElement, selector: string): HTMLElement {
  const element = container.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

export function queryAll(container: HTMLElement, selector: string): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(selector)];
}

export function associatedLabel(container: HTMLElement, field: HTMLElement): string {
  if (!field.id) return "";
  return query(container, `label[for="${field.id}"]`).textContent ?? "";
}
