/**
 * Form submit controller — framework-free state machine for form submission.
 *
 * States: idle, pending, submitted, invalid, failed, unavailable.
 * Provides double-submit guard and field-level error handling.
 *
 * Architecture: ports inject the API transport; this module holds no fetch, no DOM, no framework.
 */

/** Result of a form submission (mirrors CmsApiClient.SubmitResult without importing it). */
export type SubmitResult =
  | { readonly kind: "submitted"; readonly id: string }
  | { readonly kind: "invalid"; readonly errors: readonly { field: string; message: string }[] }
  | { readonly kind: "failed"; readonly status: number; readonly message: string };

/** The API transport a submit controller needs: just the form submission method. */
export type FormSubmitPort = {
  submitForm(name: string, input: Record<string, unknown>): Promise<SubmitResult>;
};

/** What a drawn form reports after a submit, for a host that shows its own feedback. */
export type FormOutcome = { readonly kind: "sent" | "failed" | "invalid"; readonly message: string };

/** Submit state: idle before any submit, pending during, then submitted/invalid/failed on outcome. */
export type SubmitState =
  | { readonly kind: "idle" }
  | { readonly kind: "pending" }
  | { readonly kind: "submitted"; readonly id: string }
  | { readonly kind: "invalid"; readonly errors: ReadonlyMap<string, string> }
  | { readonly kind: "failed"; readonly message: string }
  | { readonly kind: "unavailable" };

/** Events the controller emits on state transitions. */
export type SubmitEvent = { readonly kind: "state"; readonly state: SubmitState } | { readonly kind: "reset" };

/** A controller for one form: submit, track state, reset. */
export interface SubmitController {
  /** Current state; starts as `idle`, then `pending`, then one of submitted/invalid/failed. */
  readonly state: SubmitState;
  /** Whether submission is in progress; convenience for `state.kind === 'pending'`. */
  readonly isPending: boolean;
  /** Subscribe to state changes; returns an unsubscribe function. */
  subscribe(listener: (event: SubmitEvent) => void): () => void;
  /** Submit form data; no-op if already pending (double-submit guard). */
  submit(data: Record<string, unknown>): Promise<void>;
  /** Reset to idle state (for example after showing success). */
  reset(): void;
}

export interface CreateSubmitControllerOptions {
  /** Form name used for the API call. */
  readonly formName: string;
  /** API port for submission; if undefined the controller starts in `unavailable` state. */
  readonly port: FormSubmitPort | undefined;
}

/**
 * Create a submit controller for a form.
 *
 * If `port` is undefined, the controller starts in `unavailable` state and submit() is a no-op.
 * This supports the "not connected" case where no API is available.
 */
export function createSubmitController(options: CreateSubmitControllerOptions): SubmitController {
  const { formName, port } = options;
  const listeners = new Set<(event: SubmitEvent) => void>();

  let currentState: SubmitState = port ? { kind: "idle" } : { kind: "unavailable" };

  function emit(event: SubmitEvent): void {
    for (const listener of listeners) {
      try {
        listener(event);
      } catch {
        // Listener errors do not propagate.
      }
    }
  }

  function setState(state: SubmitState): void {
    currentState = state;
    emit({ kind: "state", state });
  }

  return {
    get state() {
      return currentState;
    },
    get isPending() {
      return currentState.kind === "pending";
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async submit(data) {
      // Double-submit guard: ignore while pending.
      if (currentState.kind === "pending") return;
      // Unavailable: no-op.
      if (currentState.kind === "unavailable" || !port) return;

      setState({ kind: "pending" });

      try {
        const result = await port.submitForm(formName, data);
        switch (result.kind) {
          case "submitted":
            setState({ kind: "submitted", id: result.id });
            break;
          case "invalid":
            setState({
              kind: "invalid",
              errors: new Map(result.errors.map((e) => [e.field, e.message])),
            });
            break;
          case "failed":
            setState({ kind: "failed", message: result.message });
            break;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "The form could not be sent";
        setState({ kind: "failed", message });
      }
    },
    reset() {
      if (port) {
        setState({ kind: "idle" });
      }
      emit({ kind: "reset" });
    },
  };
}
