// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it } from "vitest";
import {
  DOCK_DEFAULT_SLOTS,
  resolveDockSlots,
  type DockButtonProps,
  type DockIconButtonProps,
  type DockSelectProps,
  type DockSlots,
  type DockTextAreaProps,
  type DockTextInputProps,
} from "../../src/react/dock/index.js";

afterEach(cleanup);

describe("dock slots", () => {
  it("defaults to native elements", () => {
    const slots = resolveDockSlots();
    render(
      <div>
        <slots.Button>Run</slots.Button>
        <slots.IconButton label="Close" />
        <slots.TextInput aria-label="Text" value="" onValueChange={() => {}} />
        <slots.TextArea aria-label="Area" value="" onValueChange={() => {}} />
        <slots.Select aria-label="Choice" value="a" onValueChange={() => {}} options={[{ value: "a", label: "A" }]} />
      </div>,
    );

    expect(screen.getByRole("button", { name: "Run" }).tagName).toBe("BUTTON");
    expect(screen.getByRole("button", { name: "Close" }).tagName).toBe("BUTTON");
    expect(screen.getByLabelText("Text").tagName).toBe("INPUT");
    expect(screen.getByLabelText("Area").tagName).toBe("TEXTAREA");
    expect(screen.getByLabelText("Choice").tagName).toBe("SELECT");
  });

  it("uses every custom slot when supplied", () => {
    const Button: ComponentType<DockButtonProps> = () => null;
    const IconButton: ComponentType<DockIconButtonProps> = () => null;
    const TextInput: ComponentType<DockTextInputProps> = () => null;
    const TextArea: ComponentType<DockTextAreaProps> = () => null;
    const Select: ComponentType<DockSelectProps> = () => null;
    const custom: DockSlots = { Button, IconButton, TextInput, TextArea, Select };

    const resolved = resolveDockSlots(custom);
    expect(resolved.Button).toBe(Button);
    expect(resolved.IconButton).toBe(IconButton);
    expect(resolved.TextInput).toBe(TextInput);
    expect(resolved.TextArea).toBe(TextArea);
    expect(resolved.Select).toBe(Select);
  });

  it("fills missing custom slots from the defaults", () => {
    const Button: ComponentType<DockButtonProps> = () => null;
    const resolved = resolveDockSlots({ Button });
    expect(resolved.Button).toBe(Button);
    expect(resolved.IconButton).toBe(DOCK_DEFAULT_SLOTS.IconButton);
    expect(resolved.TextInput).toBe(DOCK_DEFAULT_SLOTS.TextInput);
    expect(resolved.TextArea).toBe(DOCK_DEFAULT_SLOTS.TextArea);
    expect(resolved.Select).toBe(DOCK_DEFAULT_SLOTS.Select);
  });
});
