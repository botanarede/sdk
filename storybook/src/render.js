/**
 * Render one registry component from the current args: validate with the component's own contract, then draw it with
 * the SDK's provider and plan renderer, as the engine does. Forms talk to an in-memory fake; nothing leaves the page.
 */
import { createElement, useState } from "react";
import { V1_COMPONENT_CONTRACTS } from "@botanarede/sdk";
import * as Components from "@botanarede/sdk/react/components";
import { CmsProvider, DeclaredForm, PlanRenderer } from "@botanarede/sdk/react";
import { structuredTreeDesignSourceAdapter } from "@botanarede/sdk/design";
import { kebabKey } from "../scripts/preview-sources.mjs";

const fakeApi = {
  formDefinition: async (name) => ({
    name,
    description: "Synthetic form",
    input: {
      type: "object",
      properties: {
        name: { type: "string", fieldType: "text", label: "Name" },
        email: { type: "string", fieldType: "email", label: "Email" },
        message: { type: "string", fieldType: "textarea", label: "Message" },
      },
      required: ["name", "email"],
    },
    requiresConfirmation: false,
    options: {},
  }),
  availability: async (_name, date) => ({ date, slots: [] }),
  submitForm: async () => ({ kind: "submitted", id: "workshop" }),
};

const renderForm = (request) => createElement(DeclaredForm, { locale: "en", ...request, api: fakeApi });

const componentMap = {
  ...Object.fromEntries(
    Object.keys(V1_COMPONENT_CONTRACTS)
      .filter((key) => Components[key])
      .map((key) => [key, Components[key]]),
  ),
  DeclaredForm: (props) => createElement(DeclaredForm, { locale: "en", ...props, api: fakeApi }),
  ContactSection: (props) => createElement(Components.ContactSection, { ...props, renderForm }),
  ContactSectionConnected: (props) => createElement(Components.ContactSectionConnected, { ...props, renderForm }),
};

const tenant = {
  tenantId: "workshop",
  name: "Component workshop",
  features: {},
  layouts: [],
  pages: [],
  metadata: { version: "1.0.0", createdAt: "2026-01-01T00:00:00.000Z" },
};

/** Turn the args into a DesignPatch with the neutral structured-tree adapter, or the problems it reports. */
function CopyDesignPatch({ componentKey, args }) {
  const [output, setOutput] = useState("");
  const copy = () => {
    const result = structuredTreeDesignSourceAdapter.translate(
      // A JSON round trip drops unset controls (`undefined`), which the adapter refuses.
      { type: componentKey, props: JSON.parse(JSON.stringify(args)) },
      { target: { pageId: "workshop", sectionId: kebabKey(componentKey) } },
    );
    const text = JSON.stringify(result.patch ?? { problems: result.problems }, null, 2);
    setOutput(text);
    // The text stays on screen when the browser refuses clipboard access.
    if (result.patch) navigator.clipboard?.writeText(text).catch(() => {});
  };
  return createElement(
    "div",
    { style: { padding: "1rem", borderTop: "1px dashed var(--cms-color-border)" } },
    createElement("button", { type: "button", onClick: copy }, "Copy as DesignPatch"),
    output
      ? createElement(
          "pre",
          { role: "status", tabIndex: 0, style: { maxHeight: "16rem", overflow: "auto", fontSize: "0.75rem" } },
          output,
        )
      : null,
  );
}

function Preview({ componentKey, args }) {
  const contract = V1_COMPONENT_CONTRACTS[componentKey];
  const parsed = contract.configSchema.safeParse(args);
  const sectionId = kebabKey(componentKey);
  const plan = parsed.success
    ? {
        empty: false,
        slots: [{ slotId: "main", instances: [{ sectionId, componentType: componentKey, props: parsed.data }] }],
      }
    : null;
  return createElement(
    CmsProvider,
    { tenant, services: {} },
    plan
      ? // The key remounts the component when the controls change, so initial state follows the args.
        createElement(PlanRenderer, { key: JSON.stringify(args), plan, components: componentMap })
      : createElement(
          "pre",
          { role: "alert", style: { padding: "1rem", whiteSpace: "pre-wrap" } },
          parsed.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`).join("\n"),
        ),
    createElement(CopyDesignPatch, { componentKey, args }),
  );
}

export function componentPreview(componentKey) {
  return (args) => createElement(Preview, { componentKey, args });
}
