/**
 * ContactSection — contact info and the tenant's declared contact form.
 *
 * The form (`form` prop, default `contact`) is drawn by the host's `renderForm`, so its fields, validation and
 * submission come from the tenant declaration. Without `renderForm` (a page with no API client) the section shows the
 * contact links and no form. The `fields` prop of stored documents is ignored.
 *
 * Toast: uses toast prop if provided, else falls back to shared lazy createDomToastRegion singleton.
 */
import { createElement } from "react";
import type { CmsComponentProps } from "./helpers.js";
import { uiText } from "../../text/index.js";
import {
  isLoading,
  isError,
  getErrorMessage,
  css,
  sectionStyle,
  headingStyle,
  loadingStyle,
  errorStyle,
  emptyStyle,
  contactFormName,
  contactToast,
  type ContactFormRenderer,
} from "./helpers.js";
import { createDomToastRegion, type ToastPort } from "../../behaviors/toast-region.js";

/** Shared lazy singleton for toast region (.cms-toast). */
let sharedToastRegion: ToastPort | null = null;
function getSharedToastRegion(): ToastPort | null {
  if (typeof document === "undefined") return null;
  if (!sharedToastRegion) {
    sharedToastRegion = createDomToastRegion(document);
  }
  return sharedToastRegion;
}

export function ContactSection(props: CmsComponentProps) {
  const { sectionId } = props;

  // Props extraction
  const toastProp = props.toast as ToastPort | undefined;
  const renderForm = props.renderForm as ContactFormRenderer | undefined;
  const successMessage =
    typeof props.successMessage === "string" && props.successMessage
      ? props.successMessage
      : "Message sent successfully!";
  // When set, replaces the failure text (the API message or the default).
  const failureMessage =
    typeof props.failureMessage === "string" && props.failureMessage ? props.failureMessage : undefined;

  const heading = props.heading as string | undefined;
  const email = props.email as string | undefined;
  const whatsapp = props.whatsapp as string | undefined;
  const whatsappDisplay = props.whatsappDisplay as string | undefined;
  const location = props.location as string | undefined;
  const submitLabel = (props.submitLabel as string) ?? uiText("ui.form.send");
  const submittingLabel = (props.submittingLabel as string) ?? uiText("ui.form.sending");

  if (isLoading(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: loadingStyle, "aria-busy": true },
      uiText("ui.contact.loading"),
    );
  }

  if (isError(props)) {
    return createElement(
      "section",
      { "data-section-id": sectionId, style: errorStyle, role: "alert" },
      getErrorMessage(props),
    );
  }

  if (!renderForm && !email && !whatsapp && !location) {
    return createElement("section", { "data-section-id": sectionId, style: emptyStyle }, uiText("ui.contact.empty"));
  }

  return createElement(
    "section",
    { "data-section-id": sectionId, style: sectionStyle, "aria-label": heading ?? uiText("ui.contact.label") },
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
                uiText("ui.contact.email"),
                createElement("a", { href: `mailto:${email}`, style: { color: css.accent } }, email),
              )
            : null,
          whatsapp
            ? createElement(
                "p",
                { style: { marginBottom: "0.5rem" } },
                uiText("ui.contact.whatsapp"),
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
    renderForm
      ? createElement(
          "div",
          { style: { maxWidth: "32rem" } },
          renderForm({
            name: contactFormName(props.form),
            idPrefix: sectionId,
            submitLabel,
            submittingLabel,
            successMessage,
            failureMessage,
            onOutcome: (outcome) => (toastProp ?? getSharedToastRegion())?.show(contactToast(outcome)),
          }),
        )
      : null,
  );
}
