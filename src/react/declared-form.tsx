/**
 * DeclaredForm — a tenant's declared form, drawn from the API's form
 * definition and submitted to the API.
 *
 * Fields, labels, order and required marks come from the tenant schema; a
 * booking rule turns the day into a closed list of bookable days and marks
 * full slots unavailable; reference fields list only the items the API
 * accepts. The API stays the single source of validation: its field errors
 * are shown as returned. While the form holds unsaved input, leaving the
 * page asks for confirmation (the enclosing tabs do the same).
 *
 * Architecture: declarative forms; transport injected via `api`.
 */
import { createElement, useEffect, useRef, useState, type ReactNode } from "react";
import type { CmsApiClient, FormDefinition } from "../client/cms-api-client.js";
import { bookableDays } from "../client/bookable-days.js";
import type { FormOutcome } from "../forms/submit-controller.js";
import type { Declaration } from "../schema/declarations.js";
import { FormRenderer, submitStyle, type FieldExtras } from "./form-renderer.js";
import { uiText } from "../text/index.js";

export interface DeclaredFormProps {
  readonly sectionId?: string;
  /** Declaration name in the tenant schema. */
  readonly name: string;
  readonly api: Pick<CmsApiClient, "formDefinition" | "availability" | "submitForm">;
  readonly heading?: string;
  readonly submitLabel?: string;
  readonly successMessage?: string;
  readonly failureMessage?: string;
  /** Suggestion tags per field name (appended to that field's text). */
  readonly suggestions?: Readonly<Record<string, readonly string[]>>;
  /** Suffix for a slot at capacity. */
  readonly fullLabel?: string;
  /** Locale used to label bookable days. */
  readonly locale?: string;
  /** How many days ahead a booking form offers (default 60). */
  readonly bookingWindowDays?: number;
  /** Clock override (tests). */
  readonly today?: Date;
  readonly leaveMessage?: string;
  /** First, empty option of every select (default `Select…`). */
  readonly selectPlaceholder?: string;
  /** Text while the form definition loads (default `Loading form…`). */
  readonly loadingMessage?: string;
  /** Submit button text while a submit is in flight (default: unchanged). */
  readonly submittingLabel?: string;
  /** Prefix of the field ids (default `field`), for more than one form on a page. */
  readonly idPrefix?: string;
  /** Called after each submit with what the form showed (field errors are joined). */
  readonly onOutcome?: (outcome: FormOutcome) => void;
}

function dayLabel(day: string, locale?: string): string {
  if (!locale) return day;
  const [y, m, d] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }).format(
    new Date(y, m - 1, d),
  );
}

export function DeclaredForm(props: DeclaredFormProps): ReactNode {
  const { name, api } = props;
  const [definition, setDefinition] = useState<FormDefinition | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [slotState, setSlotState] = useState<{
    day: string;
    options: { value: string; label: string }[];
    disabled: string[];
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ kind: "sent" | "failed"; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const wrapper = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    api.formDefinition(name).then(
      (loaded) => active && setDefinition(loaded),
      (error: unknown) =>
        active && setLoadError(error instanceof Error ? error.message : "The form could not be loaded"),
    );
    return () => {
      active = false;
    };
  }, [api, name, loadAttempt]);

  // Unsaved input asks before the page is left.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (wrapper.current?.querySelector('form[data-dirty="true"]')) {
        event.preventDefault();
        event.returnValue = props.leaveMessage ?? "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [props.leaveMessage]);

  const sectionAttrs = { "data-section-id": props.sectionId, "data-form": name };
  const retryLoad = () => {
    setLoadError(null);
    setLoadAttempt((attempt) => attempt + 1);
  };
  if (loadError)
    return createElement(
      "section",
      sectionAttrs,
      createElement("p", { role: "alert" }, loadError),
      createElement(
        "button",
        { type: "button", style: submitStyle, onClick: retryLoad },
        props.submitLabel ?? uiText("ui.form.submit"),
      ),
    );
  if (!definition)
    return createElement(
      "section",
      { ...sectionAttrs, "aria-busy": true },
      props.loadingMessage ?? uiText("ui.form.loading"),
    );

  const booking = definition.booking;
  const extras: Record<string, FieldExtras> = {};
  if (props.selectPlaceholder) {
    for (const field of Object.keys(definition.input.properties))
      extras[field] = { placeholder: props.selectPlaceholder };
  }
  for (const [field, options] of Object.entries(definition.options)) extras[field] = { ...extras[field], options };
  for (const [field, tags] of Object.entries(props.suggestions ?? {}))
    extras[field] = { ...extras[field], suggestions: tags };
  if (booking) {
    const days = bookableDays(booking, props.today ?? new Date(), props.bookingWindowDays);
    extras[booking.dateField] = {
      ...extras[booking.dateField],
      options: days.map((day) => ({ value: day, label: dayLabel(day, props.locale) })),
    };
    extras[booking.slotField] = {
      ...extras[booking.slotField],
      options: slotState?.options ?? booking.slots.map((slot) => ({ value: slot, label: slot })),
      disabledOptions: slotState?.disabled ?? [],
    };
  }

  const onValuesChange = (values: Record<string, unknown>) => {
    if (!booking) return;
    const day = values[booking.dateField];
    if (typeof day !== "string" || day === "" || day === slotState?.day) return;
    api.availability(name, day).then(
      (availability) => {
        const full = props.fullLabel ?? uiText("ui.form.full");
        setSlotState({
          day,
          options: availability.slots.map((s) => ({
            value: s.slot,
            label: s.remaining > 0 ? s.slot : `${s.slot} (${full})`,
          })),
          disabled: availability.slots.filter((s) => s.remaining <= 0).map((s) => s.slot),
        });
      },
      () => setSlotState(null),
    );
  };

  const onSubmit = async (values: Record<string, unknown>) => {
    setSubmitting(true);
    setStatus(null);
    // Unset optional fields are omitted, never sent as empty strings.
    const input = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ""));
    const finish = (kind: "sent" | "failed", message: string) => {
      setStatus({ kind, message });
      props.onOutcome?.({ kind, message });
    };
    try {
      const result = await api.submitForm(name, input);
      if (result.kind === "submitted") {
        setFieldErrors({});
        setSlotState(null);
        setResetKey((k) => k + 1);
        finish("sent", props.successMessage ?? uiText("ui.form.sent"));
      } else if (result.kind === "invalid") {
        setFieldErrors(Object.fromEntries(result.errors.map((e) => [e.field, e.message])));
        const first = result.errors[0]?.field;
        Array.from(wrapper.current?.querySelectorAll<HTMLElement>("[name]") ?? [])
          .find((control) => control.getAttribute("name") === first)
          ?.focus();
        props.onOutcome?.({ kind: "invalid", message: result.errors.map((e) => e.message).join(", ") });
      } else {
        finish("failed", props.failureMessage ?? result.message);
      }
    } catch {
      finish("failed", props.failureMessage ?? uiText("ui.form.failed"));
    } finally {
      setSubmitting(false);
    }
  };

  return createElement(
    "section",
    { ...sectionAttrs, ref: wrapper },
    props.heading ? createElement("h2", null, props.heading) : null,
    createElement(FormRenderer, {
      declaration: definition as unknown as Declaration,
      onSubmit,
      fieldErrors,
      isSubmitting: submitting,
      fieldExtras: extras,
      onValuesChange,
      submitLabel: submitting ? (props.submittingLabel ?? props.submitLabel) : props.submitLabel,
      idPrefix: props.idPrefix,
      resetKey,
    }),
    status
      ? createElement(
          "p",
          { role: status.kind === "sent" ? "status" : "alert", "data-form-status": status.kind },
          status.message,
        )
      : null,
  );
}
