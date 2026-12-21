/**
 * ContactSectionConnected — promoted app-local connected component.
 *
 * Similar to ContactSection but dispatches toast behaviors for
 * submission feedback rather than using a plain onSubmit callback.
 */
import { createElement, useState, useCallback } from "react";
import type { FormEvent } from "react";
import type { CmsComponentProps } from "./helpers.js";
import {
  isLoading,
  isError,
  dispatchWithWarning,
  getErrorMessage,
  css,
  sectionStyle,
  headingStyle,
  loadingStyle,
  errorStyle,
  emptyStyle,
  buttonStyle,
} from "./helpers.js";

interface FormField {
  name: string;
  label: string;
  type: "text" | "email" | "tel" | "textarea";
  required?: boolean;
  placeholder?: string;
}

export function ContactSectionConnected(props: CmsComponentProps) {
  const { sectionId, dispatch } = props;
  const [submitting, setSubmitting] = useState(false);

  const heading = props.heading as string | undefined;
  const email = props.email as string | undefined;
  const whatsapp = props.whatsapp as string | undefined;
  const whatsappDisplay = props.whatsappDisplay as string | undefined;
  const location = props.location as string | undefined;
  const fields = (props.fields as FormField[] | undefined) ?? [];
  const submitLabel = (props.submitLabel as string) ?? "Send";
  const submittingLabel = (props.submittingLabel as string) ?? "Sending…";

  const handleSubmit = useCallback(
    async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (submitting) return;
      setSubmitting(true);
      try {
        await dispatchWithWarning(sectionId, dispatch, {
          kind: "toast",
          message: "Message sent successfully!",
          severity: "success",
        });
      } catch {
        await dispatchWithWarning(sectionId, dispatch, {
          kind: "toast",
          message: "Failed to send message. Please try again.",
          severity: "error",
        });
      } finally {
        setSubmitting(false);
      }
    },
    [dispatch, sectionId, submitting],
  );

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      "Loading contact form…",
    );
  }

  if (isError(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: errorStyle, role: "alert" },
      getErrorMessage(props),
    );
  }

  if (!fields.length && !email && !whatsapp && !location) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: emptyStyle },
      "No contact information configured.",
    );
  }

  const inputStyle = {
    display: "block",
    width: "100%",
    padding: "0.5rem 0.75rem",
    border: `1px solid ${css.border}`,
    borderRadius: "0.375rem",
    fontSize: "1rem",
    backgroundColor: css.bg,
    color: css.text,
    boxSizing: "border-box" as const,
  };

  const labelStyle = {
    display: "block",
    marginBottom: "0.25rem",
    fontWeight: 500,
    fontSize: "0.875rem",
    color: css.text,
  };

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": heading ?? "Contact" },
    heading ? createElement("h2", { style: headingStyle }, heading) : null,
    // Contact info
    email || whatsapp || location
      ? createElement(
          "div",
          { style: { marginBottom: "1.5rem", color: css.textMuted, fontSize: "0.875rem" } },
          email
            ? createElement(
                "p",
                { style: { marginBottom: "0.5rem" } },
                "Email: ",
                createElement("a", { href: `mailto:${email}`, style: { color: css.accent } }, email),
              )
            : null,
          whatsapp
            ? createElement(
                "p",
                { style: { marginBottom: "0.5rem" } },
                "WhatsApp: ",
                createElement(
                  "a",
                  {
                    href: `https://wa.me/${whatsapp.replace(/\D/g, "")}`,
                    style: { color: css.accent },
                    target: "_blank",
                    rel: "noopener noreferrer",
                  },
                  whatsappDisplay ?? whatsapp,
                ),
              )
            : null,
          location ? createElement("p", { style: { marginBottom: "0.5rem" } }, "📍 ", location) : null,
        )
      : null,
    // Form
    fields.length > 0
      ? createElement(
          "form",
          { onSubmit: handleSubmit, noValidate: true, style: { maxWidth: "32rem" } },
          ...fields.map((field) =>
            createElement(
              "div",
              { key: field.name, style: { marginBottom: "1rem" } },
              createElement(
                "label",
                { htmlFor: `${sectionId}-${field.name}`, style: labelStyle },
                field.label,
                field.required
                  ? createElement("span", { "aria-hidden": "true", style: { color: css.accent } }, " *")
                  : null,
              ),
              field.type === "textarea"
                ? createElement("textarea", {
                    id: `${sectionId}-${field.name}`,
                    name: field.name,
                    required: field.required,
                    placeholder: field.placeholder,
                    rows: 4,
                    style: { ...inputStyle, resize: "vertical" as const },
                    "aria-required": field.required ?? false,
                  })
                : createElement("input", {
                    id: `${sectionId}-${field.name}`,
                    name: field.name,
                    type: field.type,
                    required: field.required,
                    placeholder: field.placeholder,
                    style: inputStyle,
                    "aria-required": field.required ?? false,
                  }),
            ),
          ),
          createElement(
            "button",
            {
              type: "submit",
              disabled: submitting,
              style: { ...buttonStyle, opacity: submitting ? 0.7 : 1 },
              "aria-disabled": submitting,
            },
            submitting ? submittingLabel : submitLabel,
          ),
        )
      : null,
  );
}
