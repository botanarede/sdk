import { z } from "zod";
import type { CapabilityEntry, CapabilityId } from "./catalogue.js";
import type { ConnectorErrorCode } from "./errors.js";
import type { ConnectorContext } from "./fetch.js";
import { ListInputSchema } from "./list.js";
import type { ListInput, ListPage } from "./list.js";

/**
 * Capability catalogue of the studio-management port. Append-only. Only operations a provider can serve are
 * listed; an id is added together with the port method that serves it.
 */
export const STUDIO_CAPABILITIES = [
  { id: "studio.sessions.list", effect: "read" },
  { id: "studio.plans.list", effect: "read" },
  { id: "studio.members.search", effect: "read" },
  { id: "studio.contracts.list", effect: "read" },
  { id: "studio.leads.create", effect: "write" },
  { id: "studio.trialBookings.create", effect: "write" },
] as const satisfies readonly CapabilityEntry[];

export type StudioCapabilityId = (typeof STUDIO_CAPABILITIES)[number]["id"];

/** A test read answers a count, or one of the closed provider-answer codes. It never carries provider text. */
export type StudioTestReadResult =
  { readonly kind: "ok"; readonly count: number } | { readonly kind: ConnectorErrorCode };

/** The longest span of one provider request for sessions; a longer range is split into windows of at most this many days. */
export const STUDIO_SESSIONS_MAX_WINDOW_DAYS = 7;

/** The billing periods a plan can have. Closed; a provider period that fits none makes the row unusable. */
export const STUDIO_PLAN_PERIODS = ["one_time", "week", "month", "quarter", "year"] as const;
export type StudioPlanPeriod = (typeof STUDIO_PLAN_PERIODS)[number];

/** The longest label a studio read returns. */
export const STUDIO_LABEL_MAX_LENGTH = 80;

const OPAQUE_ID = z
  .string()
  .min(1)
  .max(128)
  // eslint-disable-next-line no-control-regex
  .regex(/^[^\u0000-\u0020\u007f-\u009f]+$/u);
/** The one free-text field of a read: bounded, with no control character. It is provider text, so a host treats it as untrusted. */
const LABEL = z
  .string()
  .min(1)
  .max(STUDIO_LABEL_MAX_LENGTH)
  // eslint-disable-next-line no-control-regex
  .regex(/^[^\u0000-\u001f\u007f-\u009f]+$/u);
const COUNT = z.number().int().min(0);

/** One bookable session. Times are ISO 8601 instants; counts are whole numbers. */
export const StudioSessionSchema = z
  .object({
    id: OPAQUE_ID,
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    name: LABEL,
    capacity: COUNT,
    occupied: COUNT,
    available: COUNT,
  })
  .strict();
export type StudioSession = z.infer<typeof StudioSessionSchema>;

/** One plan on sale. `amount` is an integer in the currency's minor units. */
export const StudioPlanSchema = z
  .object({
    id: OPAQUE_ID,
    name: LABEL,
    amount: COUNT,
    currency: z.string().regex(/^[A-Z]{3}$/),
    period: z.enum(STUDIO_PLAN_PERIODS),
  })
  .strict();
export type StudioPlan = z.infer<typeof StudioPlanSchema>;

/** Input of `listSessions`: a range of ISO instants (`from` before `to`) next to the shared list fields. */
export const StudioListSessionsInputSchema = ListInputSchema.extend({
  from: z.iso.datetime({ offset: true }),
  to: z.iso.datetime({ offset: true }),
})
  .strict()
  .refine((input) => Date.parse(input.from) < Date.parse(input.to), { message: "from must be before to" });
export type StudioListSessionsInput = z.infer<typeof StudioListSessionsInputSchema>;

/** A list read answers a page, or one of the closed provider-answer codes. It never carries provider text beyond the labels. */
export type StudioListResult<T> = ({ readonly kind: "ok" } & ListPage<T>) | { readonly kind: ConnectorErrorCode };

/**
 * Splits `from`..`to` into consecutive windows of at most `STUDIO_SESSIONS_MAX_WINDOW_DAYS` days, as ISO instants.
 * An empty or reversed range gives no window.
 */
export function splitSessionWindows(
  from: string,
  to: string,
): readonly { readonly from: string; readonly to: string }[] {
  const end = Date.parse(to);
  const windows: { from: string; to: string }[] = [];
  const step = STUDIO_SESSIONS_MAX_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  for (let start = Date.parse(from); start < end; start += step) {
    windows.push({ from: new Date(start).toISOString(), to: new Date(Math.min(start + step, end)).toISOString() });
  }
  return windows;
}

/**
 * The studio-management port an adapter implements. `testRead` never throws for a provider answer.
 * `listSessions` and `listPlans` are optional: an adapter implements the ones whose capability it declares.
 * They never throw for a provider answer, answer `permission_denied` when the provider refuses the credential's
 * permission, and `provider_error` for a row that does not fit the typed shape.
 */
export interface StudioSystemPort<
  S extends object = Record<string, unknown>,
  C extends object = Record<string, unknown>,
> {
  capabilities(): readonly CapabilityId[];
  testRead(context: ConnectorContext<S, C>): Promise<StudioTestReadResult>;
  listSessions?(
    context: ConnectorContext<S, C>,
    input: StudioListSessionsInput,
  ): Promise<StudioListResult<StudioSession>>;
  listPlans?(context: ConnectorContext<S, C>, input: ListInput): Promise<StudioListResult<StudioPlan>>;
}
