import type { DockTrace as DockTraceModel } from "../../dock/contracts.js";
import type { DockSlots } from "./slots.js";

export interface DockTraceProps {
  trace?: DockTraceModel | null;
  slots?: DockSlots;
  ariaLabel?: string;
}

/** Trace path, typed tool outcomes and structured log. Raw reply text stays in the session. */
export function DockTrace({ trace, ariaLabel = "Trace" }: DockTraceProps) {
  return (
    <section data-dock-part="trace" aria-label={ariaLabel} aria-live="polite" aria-relevant="additions text">
      {!trace ? (
        <p data-dock-part="trace-empty">No trace yet</p>
      ) : (
        <>
          <div data-dock-part="trace-summary">
            <span data-dock-part="trace-intent">{trace.intent?.name ?? "unknown"}</span>
            {trace.intent ? (
              <span data-dock-part="trace-confidence" data-confidence={trace.intent.confidence}>
                {trace.intent.confidence}
              </span>
            ) : null}
            <span data-dock-part="trace-latency-total" data-ms={trace.latencyMs.total}>
              {trace.latencyMs.total} ms
            </span>
            {trace.latencyMs.model !== undefined ? (
              <span data-dock-part="trace-latency-model" data-ms={trace.latencyMs.model}>
                {trace.latencyMs.model} ms
              </span>
            ) : null}
            <span data-dock-part="trace-fallback" data-fallback={trace.fallback}>
              {trace.fallback ? "Fallback used" : "No fallback"}
            </span>
          </div>
          <ol data-dock-part="trace-path" aria-label="State path">
            {trace.steps.map((step, index) => (
              <li
                key={`${step.state}-${index}`}
                data-dock-part="trace-step"
                data-state={step.state}
                data-outcome={step.outcome}
              >
                {step.state}
              </li>
            ))}
          </ol>
          <ol data-dock-part="trace-log" aria-label="Trace log">
            {trace.steps.map((step, index) => (
              <li
                key={`${step.state}-${index}`}
                data-dock-part="trace-log-entry"
                data-state={step.state}
                data-capability={step.capability}
                data-outcome={step.outcome}
                data-ms={step.ms}
              >
                <span data-dock-part="log-state">{step.state}</span>
                {step.capability ? <span data-dock-part="log-capability">{step.capability}</span> : null}
                <span data-dock-part="log-outcome">{step.outcome}</span>
                <span data-dock-part="log-duration">{step.ms} ms</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
