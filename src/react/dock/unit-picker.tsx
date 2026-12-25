import { useRef } from "react";
import type { DockUnit } from "../../dock/contracts.js";
import { resolveDockSlots, type DockSlotKeyboardEvent, type DockSlots } from "./slots.js";

export interface DockUnitPickerProps {
  units: readonly DockUnit[];
  selectedUnitId?: string | null;
  onSelect?: (unitId: string) => void;
  slots?: DockSlots;
  disabled?: boolean;
  ariaLabel?: string;
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Unit strip for agents, chatbots and models. Selection uses native buttons and arrow keys. */
export function DockUnitPicker({
  units,
  selectedUnitId,
  onSelect,
  slots,
  disabled = false,
  ariaLabel = "Units",
}: DockUnitPickerProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const { Button } = resolveDockSlots(slots);

  function focusUnit(index: number): void {
    const root = rootRef.current;
    if (!root) return;
    const rendered = root.querySelectorAll<HTMLElement>('[data-dock-part="unit"]');
    if (rendered.length === 0) return;
    const wrapped = ((index % rendered.length) + rendered.length) % rendered.length;
    rendered[wrapped]?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
  }

  function onUnitKeyDown(event: DockSlotKeyboardEvent, index: number): void {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowRight":
        event.preventDefault();
        focusUnit(index + 1);
        break;
      case "ArrowUp":
      case "ArrowLeft":
        event.preventDefault();
        focusUnit(index - 1);
        break;
      case "Home":
        event.preventDefault();
        focusUnit(0);
        break;
      case "End":
        event.preventDefault();
        focusUnit(units.length - 1);
        break;
      default:
        break;
    }
  }

  return (
    <div ref={rootRef} data-dock-part="unit-picker" role="group" aria-label={ariaLabel}>
      {units.map((unit, index) => {
        const selected = unit.id === selectedUnitId;
        return (
          <div
            key={unit.id}
            data-dock-part="unit"
            data-unit-id={unit.id}
            data-kind={unit.kind}
            data-status={unit.status}
            data-selected={selected}
            onKeyDown={(event) => onUnitKeyDown(event, index)}
          >
            <Button
              aria-label={unit.label}
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onSelect?.(unit.id)}
            >
              <span data-dock-part="unit-label">{unit.label}</span>
              <span data-dock-part="unit-kind">{unit.kind}</span>
              <span data-dock-part="unit-status" data-status={unit.status}>
                {unit.status}
              </span>
            </Button>
          </div>
        );
      })}
    </div>
  );
}
