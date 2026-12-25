/**
 * ContactSectionConnected — promoted app-local connected component.
 *
 * Uses createSubmitController for form submission and dispatches toast behaviors
 * for submission feedback. Prefers ToastPort over dispatch when both are available.
 *
 * API availability: when `apiConfigured` is true (from thread payload.apiHeaders presence),
 * the form connects via the api prop. Without apiHeaders (standalone fallback), availability
 * is determined by !!api. No API config = unavailable, disabled form with notice.
 *
 * Toast: uses toast prop if provided, else falls back to shared lazy createDomToastRegion singleton.
 *
 * Form behavior:
 * - Reset on success
 * - Keep input on failed/500, show error toast on 500
 * - onSubmit callback called when no form+real client available
 * - Focus first invalid field on validation error
 */
import { createElement, useEffect, useRef, useState } from "react";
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
import { createSubmitController, type SubmitController, type SubmitState } from "../../forms/submit-controller.js";
import type { CmsApiClient } from "../../client/cms-api-client.js";
import { createDomToastRegion, type ToastPort } from "../../behaviors/toast-region.js";

interface FormField {
  name: string;
  label: string;
  type: "text" | "email" | "tel" | "textarea";
  required?: boolean;
  placeholder?: string;
}

/** Shared lazy singleton for toast region (.cms-toast). */
let sharedToastRegion: ToastPort | null = null;
function getSharedToastRegion(): ToastPort | null {
  if (typeof document === "undefined") return null;
  if (!sharedToastRegion) {
    sharedToastRegion = createDomToastRegion(document);
  }
  return sharedToastRegion;
}

/** Default message when form is unavailable. */
const DEFAULT_UNAVAILABLE_MESSAGE = "This form is not available yet.";

export function ContactSectionConnected(props: CmsComponentProps) {
  const { sectionId, dispatch } = props;
  const [submitState, setSubmitState] = useState<SubmitState>({ kind: "idle" });
  const controllerRef = useRef<SubmitController | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  // Props extraction
  const toastProp = props.toast as ToastPort | undefined;
  const api = props.api as CmsApiClient | undefined;
  const formName = props.form as string | undefined;
  const onSubmit = props.onSubmit as ((data: Record<string, string>) => Promise<void>) | undefined;
  const fallbackEmail = props.fallbackEmail as string | undefined;
  const apiConfigured = props.apiConfigured as boolean | undefined;
  const unavailableMessage = (props.unavailableMessage as string | undefined) ?? DEFAULT_UNAVAILABLE_MESSAGE;
  const successMessage =
    typeof props.successMessage === "string" && props.successMessage
      ? props.successMessage
      : "Message sent successfully!";
  // When set, replaces the failure toast text (the API message or the default).
  const failureMessage =
    typeof props.failureMessage === "string" && props.failureMessage ? props.failureMessage : undefined;

  // Toast: use prop, then shared singleton, then dispatch as final fallback
  const getToast = (): ToastPort | null => toastProp ?? getSharedToastRegion();

  // Helper to show toast via ToastPort or dispatch
  const showToast = async (message: string, severity: "success" | "error" | "warning" | "info") => {
    const toast = getToast();
    if (toast) {
      toast.show({ message, severity });
    } else {
      await dispatchWithWarning(sectionId, dispatch, { kind: "toast", message, severity });
    }
  };

  // Determine API availability:
  // - If apiConfigured is explicitly provided (from thread payload.apiHeaders presence), use it
  // - Otherwise, standalone fallback: check if api is truthy (not INERT_API pattern)
  const hasRealApi = apiConfigured !== undefined ? apiConfigured : !!api;

  /** Focus the first invalid field by name. */
  const focusFirstInvalidField = (errors: ReadonlyMap<string, string>) => {
    if (!formRef.current || errors.size === 0) return;
    const firstErrorField = errors.keys().next().value as string | undefined;
    if (firstErrorField) {
      const input = formRef.current.querySelector<HTMLInputElement | HTMLTextAreaElement>(
        `[name="${firstErrorField}"]`,
      );
      input?.focus();
    }
  };

  // Create controller when form and real api are available
  useEffect(() => {
    if (formName && api && hasRealApi) {
      const controller = createSubmitController({ formName, port: api });
      controllerRef.current = controller;
      const unsubscribe = controller.subscribe(async (event) => {
        if (event.kind === "state") {
          setSubmitState(event.state);
          // Handle toast notifications
          if (event.state.kind === "submitted") {
            await showToast(successMessage, "success");
            // Reset form and controller immediately after success
            formRef.current?.reset();
            controller.reset();
          } else if (event.state.kind === "failed") {
            // Error toast on 500/failed
            await showToast(failureMessage ?? (event.state.message || "Failed to send message."), "error");
            // Keep input on failed — do NOT reset form
          } else if (event.state.kind === "invalid") {
            const errors = Array.from(event.state.errors.values()).join(", ");
            await showToast(`Please fix: ${errors}`, "warning");
            // Focus first invalid field
            focusFirstInvalidField(event.state.errors);
          }
        }
      });
      return () => unsubscribe();
    }
    controllerRef.current = null;
    // Set state based on availability for onSubmit-only or unavailable
    if (onSubmit) {
      setSubmitState({ kind: "idle" });
    } else if (!formName || !hasRealApi) {
      setSubmitState({ kind: "unavailable" });
    }
  }, [formName, api, hasRealApi, onSubmit, dispatch, sectionId, successMessage, failureMessage]);

  const heading = props.heading as string | undefined;
  const email = props.email as string | undefined;
  const whatsapp = props.whatsapp as string | undefined;
  const whatsappDisplay = props.whatsappDisplay as string | undefined;
  const location = props.location as string | undefined;
  const fields = (props.fields as FormField[] | undefined) ?? [];
  const submitLabel = (props.submitLabel as string) ?? "Send";
  const submittingLabel = (props.submittingLabel as string) ?? "Sending…";

  // Determine if form is available (connected):
  // - form + real api = connected via API
  // - onSubmit callback = connected via callback
  const isAvailable = (!!formName && hasRealApi) || !!onSubmit;
  const isPending = submitState.kind === "pending";
  const fieldErrors = submitState.kind === "invalid" ? submitState.errors : undefined;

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

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending) return;

    const formData = new FormData(e.currentTarget);
    const data: Record<string, unknown> = {};
    for (const [key, value] of formData.entries()) {
      data[key] = value as string;
    }

    if (controllerRef.current) {
      await controllerRef.current.submit(data);
    } else if (onSubmit) {
      // onSubmit-only: call callback when no form+real client available
      setSubmitState({ kind: "pending" });
      try {
        await onSubmit(data as Record<string, string>);
        setSubmitState({ kind: "submitted", id: "" });
        await showToast(successMessage, "success");
        // Reset form on success
        formRef.current?.reset();
        // Return to idle state
        setTimeout(() => setSubmitState({ kind: "idle" }), 100);
      } catch {
        setSubmitState({ kind: "failed", message: "Failed to send message." });
        await showToast(failureMessage ?? "Failed to send message.", "error");
        // Keep input on failed — do NOT reset form
      }
    }
  };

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

  const errorTextStyle = {
    marginTop: "0.25rem",
    fontSize: "0.875rem",
    color: "var(--cms-color-error, #ef4444)",
  };

  const unavailableNoticeId = `${sectionId}-unavailable-notice`;

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": heading ?? "Contact" },
    heading ? createElement("h2", { style: headingStyle }, heading) : null,
    // Unavailable notice when not connected
    !isAvailable
      ? createElement(
          "div",
          { id: unavailableNoticeId, role: "status", style: { marginBottom: "1rem", color: css.textMuted } },
          unavailableMessage,
          fallbackEmail
            ? createElement(
                "span",
                null,
                " You can email us at ",
                createElement(
                  "a",
                  {
                    href: `mailto:${encodeURIComponent(fallbackEmail)}`,
                    style: { color: css.accent },
                  },
                  fallbackEmail,
                ),
                ".",
              )
            : null,
        )
      : null,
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
          {
            ref: formRef,
            onSubmit: handleSubmit,
            noValidate: true,
            style: { maxWidth: "32rem" },
            "aria-describedby": !isAvailable ? unavailableNoticeId : undefined,
          },
          ...fields.map((field) => {
            const fieldError = fieldErrors?.get(field.name);
            const errorId = fieldError ? `${sectionId}-${field.name}-error` : undefined;
            const inputProps: Record<string, unknown> = {
              id: `${sectionId}-${field.name}`,
              name: field.name,
              required: field.required,
              placeholder: field.placeholder,
              style: inputStyle,
              "aria-required": field.required ?? false,
              disabled: !isAvailable,
            };
            if (fieldError) {
              inputProps["aria-invalid"] = "true";
              inputProps["aria-describedby"] = errorId;
            }
            return createElement(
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
                    ...inputProps,
                    rows: 4,
                    style: { ...inputStyle, resize: "vertical" as const },
                  })
                : createElement("input", {
                    ...inputProps,
                    type: field.type,
                  }),
              fieldError
                ? createElement("div", { id: errorId, style: errorTextStyle, role: "alert" }, fieldError)
                : null,
            );
          }),
          createElement(
            "button",
            {
              type: "submit",
              disabled: isPending || !isAvailable,
              style: { ...buttonStyle, opacity: isPending || !isAvailable ? 0.7 : 1 },
              "aria-disabled": isPending || !isAvailable,
            },
            isPending ? submittingLabel : submitLabel,
          ),
        )
      : null,
  );
}
