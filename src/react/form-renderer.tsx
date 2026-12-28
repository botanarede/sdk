/**
 * FormRenderer — renders a {@link Declaration}'s `input` JSON Schema as a
 * form. Reads the SAME declaration the API
 * executor validates against (single declaration source)
 * — a schema-only change (add a field, change a label) updates the UI
 * with zero API code change, and vice versa.
 *
 * Field order follows `Object.entries(declaration.input.properties)` —
 * i.e. the declaration's own insertion order — never re-sorted.
 * Every field renders its label, a `required` mark when listed in
 * `input.required`, and a validation message placeholder (populated once
 * a submission attempt fails).
 *
 * Architecture: the React entry imports root only (this module reads
 * only `../schema`); declarative forms; single declaration source.
 */
import { createElement, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import type { Declaration, FieldSchema } from "../schema/declarations.js";
import { uiText } from "../text/index.js";

export interface FormRendererProps {
  readonly declaration: Declaration;
  /** Called with the collected field values on submit; the caller owns the actual API call. */
  readonly onSubmit: (input: Record<string, unknown>) => Promise<void>;
  /** Field-level errors from the last submit attempt (API executor's `FieldError[]`), keyed by field name. */
  readonly fieldErrors?: Readonly<Record<string, string>>;
  /** Whether a submit is in flight — disables the submit button. */
  readonly isSubmitting?: boolean;
  /** Rendering extras per field name (choices, disabled choices, suggestion tags). */
  readonly fieldExtras?: Readonly<Record<string, FieldExtras>>;
  /** Called after every change with all current values (e.g. to load slot availability). */
  readonly onValuesChange?: (values: Record<string, unknown>) => void;
  /** Submit button text. */
  readonly submitLabel?: string;
  /** Changing this value clears the form (e.g. after a successful submit). */
  readonly resetKey?: string | number;
  /** Values to start from (editing an existing item); missing fields use the field default. */
  readonly initialValues?: Readonly<Record<string, unknown>>;
  /** Render every control disabled and no submit button (a viewer's read-only view). */
  readonly readOnly?: boolean;
  /** Prefix of the field ids (default `field`), for more than one form on a page. */
  readonly idPrefix?: string;
}

function defaultValueFor(field: FieldSchema): string | number | boolean {
  if (field.fieldType === "switch") return false;
  if (field.fieldType === "number") return "";
  return "";
}

/** A labelled choice for a select-like field. */
export interface FieldChoice {
  readonly value: string;
  readonly label: string;
}

/** Per-field rendering extras supplied by the caller (never validation). */
export interface FieldExtras {
  /** Replaces the declared options (reference fields, booking days and slots). */
  readonly options?: readonly FieldChoice[];
  /** Option values shown but not selectable (e.g. a full slot). */
  readonly disabledOptions?: readonly string[];
  /** Tags that append themselves to a text/textarea value. */
  readonly suggestions?: readonly string[];
  /** First, empty option of a select. */
  readonly placeholder?: string;
  /** `image` fields: uploads the chosen file and resolves to the stored path; callers report failures through fieldErrors. */
  readonly onFile?: (file: File) => Promise<string>;
  /**
   * `image` fields: resolves a private media reference (`/api/uploads/...`) to
   * a URL the browser can show, or `null` when it cannot. A `blob:` result is
   * revoked when the value changes and on unmount. Without it, a private
   * reference renders no `<img>`.
   */
  readonly previewSrc?: (value: string) => Promise<string | null>;
}

const PRIVATE_MEDIA_PREFIX = "/api/uploads/";

/** The `<img>` of an image field: private references go through `previewSrc`, `https:`, `data:` and `blob:` values render directly, anything else renders nothing. */
function ImagePreview(props: {
  readonly value: string;
  readonly previewSrc?: (value: string) => Promise<string | null>;
}): ReactNode {
  const { value, previewSrc } = props;
  const direct = /^(https:|data:|blob:)/i.test(value);
  const [resolved, setResolved] = useState<string | null>(null);
  // Callers pass a fresh closure on every render; only its presence and the value decide a fetch.
  const previewRef = useRef(previewSrc);
  previewRef.current = previewSrc;
  const canPreview = previewSrc !== undefined;
  useEffect(() => {
    const preview = previewRef.current;
    if (direct || !value.startsWith(PRIVATE_MEDIA_PREFIX) || !preview) {
      setResolved(null);
      return undefined;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    void preview(value)
      .then((url) => {
        objectUrl = url;
        if (cancelled) {
          if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
          return;
        }
        setResolved(url);
      })
      .catch(() => {
        if (!cancelled) setResolved(null);
      });
    return () => {
      cancelled = true;
      setResolved(null);
      if (objectUrl?.startsWith("blob:")) URL.revokeObjectURL(objectUrl);
    };
  }, [value, direct, canPreview]);
  const src = direct ? value : resolved;
  return src ? createElement("img", { src, alt: "", style: { maxWidth: "12rem", display: "block" } }) : null;
}

/** Theme-token styles of the default form look (the UI layer stays replaceable). */
const controlStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "0.55rem 0.75rem",
  border: "1px solid var(--cms-color-border)",
  borderRadius: "0.375rem",
  background: "var(--cms-color-bg)",
  color: "var(--cms-color-text)",
  font: "inherit",
};
const fieldStyle: CSSProperties = { display: "grid", gap: "0.35rem", marginBottom: "1rem" };
const labelStyle: CSSProperties = { fontWeight: 500, fontSize: "0.9rem" };
const tagStyle: CSSProperties = {
  padding: "0.25rem 0.75rem",
  borderRadius: "999px",
  border: "1px solid var(--cms-color-border)",
  background: "transparent",
  color: "inherit",
  cursor: "pointer",
  fontSize: "0.8rem",
};
const errorStyle: CSSProperties = { color: "var(--cms-color-danger, #b91c1c)", fontSize: "0.85rem", margin: 0 };
export const submitStyle: CSSProperties = {
  padding: "0.6rem 1.5rem",
  borderRadius: "0.375rem",
  border: "none",
  background: "var(--cms-color-accent)",
  color: "var(--cms-color-accent-contrast)",
  fontWeight: 600,
  cursor: "pointer",
};

/** Renders one field's input control based on `field.fieldType` — exactly the supported field-type set. */
function renderFieldControl(
  name: string,
  field: FieldSchema,
  value: unknown,
  onChange: (value: unknown) => void,
  extras: FieldExtras = {},
  onFileSelected?: (file: File) => void,
  attributes: Readonly<Record<string, unknown>> = {},
): ReactNode {
  const commonProps: Record<string, unknown> & { id: string; name: string } = {
    id: `field-${name}`,
    name,
    ...attributes,
  };
  const styled = { ...commonProps, style: controlStyle };

  switch (field.fieldType) {
    case "text":
      return createElement("input", {
        ...styled,
        type: field.format === "email" ? "email" : field.format === "phone" ? "tel" : "text",
        value: (value as string) ?? "",
        minLength: field.minLength,
        maxLength: field.maxLength,
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value),
      });
    case "textarea":
      return createElement("textarea", {
        ...styled,
        style: { ...controlStyle, minHeight: "6rem", resize: "vertical" as const },
        value: (value as string) ?? "",
        minLength: field.minLength,
        maxLength: field.maxLength,
        onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => onChange(e.target.value),
      });
    case "number":
      return createElement("input", {
        ...styled,
        type: "number",
        value: value === "" || value === undefined ? "" : String(value),
        min: field.minimum,
        max: field.maximum,
        onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
          onChange(e.target.value === "" ? "" : Number(e.target.value)),
      });
    case "date":
      // A closed list of days (booking rule) replaces the free date picker,
      // so a day that cannot be booked is never selectable.
      if (extras.options) {
        return renderFieldControl(
          name,
          { ...field, fieldType: "select" },
          value,
          onChange,
          extras,
          undefined,
          attributes,
        );
      }
      return createElement("input", {
        ...styled,
        type: "date",
        // Stored values may be full ISO timestamps; the picker shows the day.
        value: typeof value === "string" ? value.slice(0, 10) : "",
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value),
      });
    case "time":
      return createElement("input", {
        ...styled,
        type: "time",
        value: (value as string) ?? "",
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value),
      });
    case "select": {
      const choices = extras.options ?? (field.options ?? []).map((option) => ({ value: option, label: option }));
      const disabled = new Set(extras.disabledOptions ?? []);
      return createElement(
        "select",
        {
          ...styled,
          value: (value as string) ?? "",
          onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value),
        },
        createElement("option", { value: "", disabled: true }, extras.placeholder ?? uiText("ui.form.select")),
        ...choices.map((choice) =>
          createElement(
            "option",
            { key: choice.value, value: choice.value, disabled: disabled.has(choice.value) },
            choice.label,
          ),
        ),
      );
    }
    case "switch":
      return createElement("input", {
        ...commonProps,
        type: "checkbox",
        checked: Boolean(value),
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.checked),
      });
    case "image": {
      const current = typeof value === "string" && value.length > 0 ? value : null;
      return createElement(
        "div",
        { "data-image-field": name },
        current ? createElement(ImagePreview, { value: current, previewSrc: extras.previewSrc }) : null,
        createElement("input", {
          ...commonProps,
          type: "file",
          accept: "image/*",
          disabled: extras.onFile === undefined,
          onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
            const file = e.target.files?.[0];
            if (file && onFileSelected) onFileSelected(file);
          },
        }),
      );
    }
  }
}

/**
 * Renders `declaration` as a form. Field order and required marks follow
 * the declaration exactly; validation messages surface per field
 * from `fieldErrors` (populated by the caller from the executor's 400
 * response) rather than being re-derived client-side, so the API remains
 * the single source of validation truth.
 */
export function FormRenderer({
  declaration,
  onSubmit,
  fieldErrors = {},
  isSubmitting = false,
  fieldExtras = {},
  onValuesChange,
  submitLabel = uiText("ui.form.submit"),
  resetKey,
  initialValues: startValues,
  readOnly = false,
  idPrefix = "field",
}: FormRendererProps): ReactNode {
  const initialValues = (): Record<string, unknown> => {
    const initial: Record<string, unknown> = {};
    for (const [name, field] of Object.entries(declaration.input.properties)) {
      initial[name] = startValues?.[name] ?? defaultValueFor(field);
    }
    return initial;
  };
  const [values, setValues] = useState<Record<string, unknown>>(initialValues);
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const uploadAttempts = useRef<Record<string, number>>({});
  const [pristine, setPristine] = useState(true);
  const [lastResetKey, setLastResetKey] = useState(resetKey);

  // A new resetKey (e.g. after a successful submit) clears the form.
  if (resetKey !== lastResetKey) {
    setLastResetKey(resetKey);
    const reset = initialValues();
    valuesRef.current = reset;
    setValues(reset);
    setPristine(true);
  }

  function update(name: string, value: unknown): void {
    setPristine(false);
    const next = { ...valuesRef.current, [name]: value };
    valuesRef.current = next;
    setValues(next);
    onValuesChange?.(next);
  }

  function upload(name: string, file: File, onFile: (file: File) => Promise<string>): void {
    const attempt = (uploadAttempts.current[name] ?? 0) + 1;
    uploadAttempts.current[name] = attempt;
    try {
      void Promise.resolve(onFile(file)).then(
        (value) => {
          if (uploadAttempts.current[name] === attempt) update(name, value);
        },
        () => undefined,
      );
    } catch {
      /* caller owns the error; do not change the field */
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void onSubmit(values);
  }

  const fields = Object.entries(declaration.input.properties).map(([name, field]) => {
    const isRequired = declaration.input.required.includes(name);
    const error = fieldErrors[name];
    const extras = fieldExtras[name] ?? {};
    const tags = extras.suggestions ?? [];
    return createElement(
      "div",
      { key: name, "data-field": name, "data-field-type": field.fieldType, style: fieldStyle },
      createElement(
        "label",
        { htmlFor: `${idPrefix}-${name}`, style: labelStyle },
        field.label,
        isRequired ? createElement("span", { "aria-hidden": true }, " *") : null,
      ),
      renderFieldControl(
        name,
        field,
        values[name],
        (value) => update(name, value),
        extras,
        extras.onFile ? (file) => upload(name, file, extras.onFile!) : undefined,
        {
          id: `${idPrefix}-${name}`,
          ...(isRequired ? { "aria-required": true } : {}),
          ...(error ? { "aria-invalid": true, "aria-describedby": `${idPrefix}-${name}-error` } : {}),
        },
      ),
      tags.length > 0
        ? createElement(
            "div",
            { "data-suggestions": name, style: { display: "flex", gap: "0.4rem", flexWrap: "wrap" as const } },
            ...tags.map((tag) =>
              createElement(
                "button",
                {
                  key: tag,
                  type: "button",
                  style: tagStyle,
                  onClick: () => {
                    const current = typeof values[name] === "string" ? (values[name] as string) : "";
                    update(name, current.trim() === "" ? tag : `${current.trimEnd()} ${tag}`);
                  },
                },
                tag,
              ),
            ),
          )
        : null,
      error
        ? createElement(
            "p",
            { id: `${idPrefix}-${name}-error`, role: "alert", "data-field-error": name, style: errorStyle },
            error,
          )
        : null,
    );
  });

  return createElement(
    "form",
    {
      onSubmit: handleSubmit,
      "aria-label": declaration.description,
      "data-dirty": pristine ? "false" : "true",
      noValidate: true,
    },
    createElement("fieldset", { disabled: readOnly, style: { border: 0, padding: 0, margin: 0 } }, ...fields),
    readOnly
      ? null
      : createElement("button", { type: "submit", disabled: isSubmitting, style: submitStyle }, submitLabel),
  );
}
