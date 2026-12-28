import type { ComponentType, ReactNode } from "react";

/** Structural keyboard event shared with slot implementations that are not DOM-specific. */
export interface DockSlotKeyboardEvent {
  key: string;
  altKey?: boolean;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  target?: unknown;
  currentTarget?: unknown;
  preventDefault(): void;
}

export interface DockButtonProps {
  children?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
  "aria-label"?: string;
  "aria-pressed"?: boolean;
  "aria-expanded"?: boolean;
  "data-variant"?: string;
}

export interface DockIconButtonProps {
  label: string;
  children?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  "aria-pressed"?: boolean;
  "aria-expanded"?: boolean;
}

interface DockTextFieldSlotProps {
  value: string;
  onValueChange: (value: string) => void;
  onKeyDown?: (event: DockSlotKeyboardEvent) => void;
  id?: string;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  maxLength?: number;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

export type DockTextInputProps = DockTextFieldSlotProps;

export type DockTextAreaProps = DockTextFieldSlotProps & {
  rows?: number;
};

export interface DockSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface DockSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly DockSelectOption[];
  id?: string;
  name?: string;
  disabled?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

/**
 * Swap points for the host design system. Each part falls back to a native element.
 * The dock ships no style, font or icon of its own.
 */
export interface DockSlots {
  Button?: ComponentType<DockButtonProps>;
  IconButton?: ComponentType<DockIconButtonProps>;
  TextInput?: ComponentType<DockTextInputProps>;
  TextArea?: ComponentType<DockTextAreaProps>;
  Select?: ComponentType<DockSelectProps>;
}

export interface ResolvedDockSlots {
  Button: ComponentType<DockButtonProps>;
  IconButton: ComponentType<DockIconButtonProps>;
  TextInput: ComponentType<DockTextInputProps>;
  TextArea: ComponentType<DockTextAreaProps>;
  Select: ComponentType<DockSelectProps>;
}

function DefaultButton({
  children,
  onClick,
  disabled,
  type = "button",
  "aria-label": ariaLabel,
  "aria-pressed": ariaPressed,
  "aria-expanded": ariaExpanded,
  "data-variant": dataVariant,
}: DockButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-pressed={ariaPressed}
      aria-expanded={ariaExpanded}
      data-variant={dataVariant}
    >
      {children}
    </button>
  );
}

function DefaultIconButton({
  label,
  children,
  onClick,
  disabled,
  "aria-pressed": ariaPressed,
  "aria-expanded": ariaExpanded,
}: DockIconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={ariaPressed}
      aria-expanded={ariaExpanded}
    >
      {children ?? label}
    </button>
  );
}

function DefaultTextInput({
  value,
  onValueChange,
  onKeyDown,
  id,
  name,
  placeholder,
  disabled,
  maxLength,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: DockTextInputProps) {
  return (
    <input
      type="text"
      id={id}
      name={name}
      value={value}
      placeholder={placeholder}
      disabled={disabled}
      maxLength={maxLength}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
      onChange={(event) => onValueChange(event.target.value)}
      onKeyDown={onKeyDown}
    />
  );
}

function DefaultTextArea({
  value,
  onValueChange,
  onKeyDown,
  id,
  name,
  placeholder,
  disabled,
  maxLength,
  rows,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: DockTextAreaProps) {
  return (
    <textarea
      id={id}
      name={name}
      value={value}
      placeholder={placeholder}
      disabled={disabled}
      maxLength={maxLength}
      rows={rows}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
      onChange={(event) => onValueChange(event.target.value)}
      onKeyDown={onKeyDown}
    />
  );
}

function DefaultSelect({
  value,
  onValueChange,
  options,
  id,
  name,
  disabled,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: DockSelectProps) {
  return (
    <select
      id={id}
      name={name}
      value={value}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-invalid={ariaInvalid}
      aria-describedby={ariaDescribedBy}
      onChange={(event) => onValueChange(event.target.value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value} disabled={option.disabled}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export const DOCK_DEFAULT_SLOTS: ResolvedDockSlots = {
  Button: DefaultButton,
  IconButton: DefaultIconButton,
  TextInput: DefaultTextInput,
  TextArea: DefaultTextArea,
  Select: DefaultSelect,
};

export function resolveDockSlots(slots: DockSlots = {}): ResolvedDockSlots {
  return {
    Button: slots.Button ?? DOCK_DEFAULT_SLOTS.Button,
    IconButton: slots.IconButton ?? DOCK_DEFAULT_SLOTS.IconButton,
    TextInput: slots.TextInput ?? DOCK_DEFAULT_SLOTS.TextInput,
    TextArea: slots.TextArea ?? DOCK_DEFAULT_SLOTS.TextArea,
    Select: slots.Select ?? DOCK_DEFAULT_SLOTS.Select,
  };
}
