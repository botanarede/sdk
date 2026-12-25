import type { DockSlots } from "./slots.js";

export interface DockConfigField {
  label: string;
  value: string;
}

export const DOCK_CONFIG_SECTION_IDS = ["identity", "model", "context", "tools", "behaviour"] as const;
export type DockConfigSectionId = (typeof DOCK_CONFIG_SECTION_IDS)[number];

export const DOCK_CONFIG_SECTION_LABELS: Record<DockConfigSectionId, string> = {
  identity: "Identity",
  model: "Model",
  context: "Context",
  tools: "Tools",
  behaviour: "Behaviour",
};

export interface DockConfigViewProps {
  identity?: readonly DockConfigField[];
  model?: readonly DockConfigField[];
  context?: readonly DockConfigField[];
  tools?: readonly DockConfigField[];
  behaviour?: readonly DockConfigField[];
  slots?: DockSlots;
  ariaLabel?: string;
}

/** Read-only configuration sections. No form control is rendered. */
export function DockConfigView({
  identity,
  model,
  context,
  tools,
  behaviour,
  ariaLabel = "Configuration",
}: DockConfigViewProps) {
  const sections: ReadonlyArray<{
    id: DockConfigSectionId;
    fields: readonly DockConfigField[] | undefined;
  }> = [
    { id: "identity", fields: identity },
    { id: "model", fields: model },
    { id: "context", fields: context },
    { id: "tools", fields: tools },
    { id: "behaviour", fields: behaviour },
  ];

  return (
    <div data-dock-part="config" aria-label={ariaLabel} data-readonly="true">
      {sections.map((section) => {
        const label = DOCK_CONFIG_SECTION_LABELS[section.id];
        return (
          <section
            key={section.id}
            data-dock-part="config-section"
            data-section={section.id}
            data-readonly="true"
            aria-label={label}
          >
            <h3 data-dock-part="config-section-title">{label}</h3>
            {section.fields && section.fields.length > 0 ? (
              <dl data-dock-part="config-fields">
                {section.fields.map((field, index) => (
                  <div key={`${field.label}-${index}`} data-dock-part="config-field">
                    <dt data-dock-part="config-label">{field.label}</dt>
                    <dd data-dock-part="config-value">{field.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p data-dock-part="config-empty">Not configured</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
