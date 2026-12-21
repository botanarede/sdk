import {
  DockRunInputSchema,
  type DockDataSourcePort,
  type DockRunResult,
  type DockTrace,
  type DockTraceStep,
  type DockUnit,
} from "./contracts.js";

/** Closed intent list of the pre-flight orchestrator. */
export const DOCK_INTENTS = [
  "schedule",
  "vacancy",
  "plans",
  "contract",
  "balance",
  "due_dates",
  "book_class",
  "cancel_class",
  "human",
  "greeting",
  "out_of_scope",
] as const;

export type DockIntentName = (typeof DOCK_INTENTS)[number];

/** Permanent label for the no-network demo source. */
export const DOCK_DEMO_BADGE = "Demo: no model, channel or backend";

export interface DockDemoDataSource extends DockDataSourcePort {
  readonly badge: typeof DOCK_DEMO_BADGE;
}

type DemoUnit = DockUnit;

const DEMO_UNITS: readonly DemoUnit[] = [
  { id: "demo-agent", label: "Demo agent", kind: "agent", status: "ready" },
  { id: "demo-chatbot", label: "Demo chatbot", kind: "chatbot", status: "ready" },
  { id: "demo-model", label: "Demo model", kind: "model", status: "ready" },
  { id: "demo-unavailable", label: "Demo unavailable", kind: "agent", status: "unavailable" },
  {
    id: "demo-not-configured",
    label: "Demo not configured",
    kind: "chatbot",
    status: "not_configured",
  },
];

interface IntentRule {
  name: Exclude<DockIntentName, "out_of_scope">;
  keywords: readonly string[];
  confidence: number;
}

const INTENT_RULES: readonly IntentRule[] = [
  { name: "cancel_class", keywords: ["cancelar", "desmarcar", "cancel"], confidence: 0.94 },
  {
    name: "book_class",
    keywords: ["agendar", "agendamento", "marcar", "reservar", "book"],
    confidence: 0.93,
  },
  {
    name: "vacancy",
    keywords: ["vaga", "vagas", "disponibilidade", "vacancy", "availability"],
    confidence: 0.91,
  },
  {
    name: "schedule",
    keywords: ["horario", "horarios", "agenda", "aula", "aulas", "schedule", "class"],
    confidence: 0.9,
  },
  {
    name: "plans",
    keywords: ["plano", "planos", "mensalidade", "plan", "plans"],
    confidence: 0.9,
  },
  { name: "contract", keywords: ["contrato", "contract"], confidence: 0.9 },
  { name: "balance", keywords: ["saldo", "balance"], confidence: 0.9 },
  {
    name: "due_dates",
    keywords: ["vencimento", "vencimentos", "boleto", "due"],
    confidence: 0.89,
  },
  {
    name: "human",
    keywords: ["atendente", "humano", "humana", "pessoa", "human"],
    confidence: 0.88,
  },
  {
    name: "greeting",
    keywords: ["oi", "ola", "bom dia", "boa tarde", "boa noite", "hello", "hi"],
    confidence: 0.97,
  },
];

const OUT_OF_SCOPE_CONFIDENCE = 0.2;

const INTENT_REPLIES: Record<DockIntentName, string> = {
  schedule: "Demo reply: no schedule was read.",
  vacancy: "Demo reply: no vacancy was read.",
  plans: "Demo reply: no plan was read.",
  contract: "Demo reply: no contract was read.",
  balance: "Demo reply: no balance was read.",
  due_dates: "Demo reply: no due date was read.",
  book_class: "Demo reply: no class was booked.",
  cancel_class: "Demo reply: no class was cancelled.",
  human: "Demo reply: no handoff was opened.",
  greeting: "Hello. This demo has no model, channel or backend.",
  out_of_scope: "Choose an option:\n1. Schedule\n2. Plans\n3. Talk to a person",
};

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function matchesKeyword(normalizedText: string, keyword: string): boolean {
  const padded = ` ${normalizedText} `;
  return padded.includes(` ${keyword} `);
}

function classifyIntent(text: string): { name: DockIntentName; confidence: number } {
  const normalized = normalize(text);
  for (const rule of INTENT_RULES) {
    if (rule.keywords.some((keyword) => matchesKeyword(normalized, keyword))) {
      return { name: rule.name, confidence: rule.confidence };
    }
  }
  return { name: "out_of_scope", confidence: OUT_OF_SCOPE_CONFIDENCE };
}

function branchSteps(intent: DockIntentName, textLength: number): DockTraceStep[] {
  switch (intent) {
    case "schedule":
      return [{ state: "public_read", capability: "schedule.read", outcome: "ok", ms: 20 + (textLength % 13) }];
    case "vacancy":
      return [{ state: "public_read", capability: "vacancy.read", outcome: "ok", ms: 20 + (textLength % 13) }];
    case "plans":
      return [{ state: "public_read", capability: "plans.read", outcome: "ok", ms: 20 + (textLength % 13) }];
    case "contract":
    case "balance":
    case "due_dates":
      return [
        { state: "identity_check", capability: "member.lookup", outcome: "ok", ms: 12 + (textLength % 7) },
        { state: "personal_read", outcome: "ok", ms: 18 + (textLength % 11) },
      ];
    case "book_class":
    case "cancel_class":
      return [{ state: "assisted_request", capability: "request.create", outcome: "ok", ms: 16 + (textLength % 9) }];
    case "human":
      return [{ state: "handoff", capability: "handoff.open", outcome: "ok", ms: 10 + (textLength % 5) }];
    case "greeting":
    case "out_of_scope":
      return [];
  }
}

function buildTrace(text: string): DockTrace {
  const { name, confidence } = classifyIntent(text);
  const extractMs = 10 + (text.length % 11);
  const steps: DockTraceStep[] = [
    { state: "received", outcome: "ok", ms: 1 },
    { state: "extract", outcome: "ok", ms: extractMs },
    { state: "route", outcome: "ok", ms: 2 },
    ...branchSteps(name, text.length),
  ];
  const replyMs = 5 + (steps.length % 7);
  steps.push({ state: "reply", outcome: "ok", ms: replyMs });

  const modelMs = 60 + (text.length % 31);
  const total = steps.reduce((sum, step) => sum + step.ms, 0) + modelMs;

  return {
    steps,
    intent: { name, confidence },
    latencyMs: { total, model: modelMs },
    fallback: name === "out_of_scope",
    reply: { text: INTENT_REPLIES[name] },
  };
}

function copyUnits(): DockUnit[] {
  return DEMO_UNITS.map((unit) => ({ ...unit }));
}

/**
 * Deterministic, no-network data source. It uses only synthetic units and fixed traces built
 * from the closed intent list, so the same input always produces the same result.
 */
export function createDemoDockDataSource(): DockDemoDataSource {
  return {
    badge: DOCK_DEMO_BADGE,
    async listUnits(): Promise<{ kind: "ok"; units: DockUnit[] }> {
      return { kind: "ok", units: copyUnits() };
    },
    async run(input): Promise<DockRunResult> {
      const parsed = DockRunInputSchema.safeParse(input);
      if (!parsed.success) return { kind: "error", code: "invalid_input" };

      const unit = DEMO_UNITS.find((candidate) => candidate.id === parsed.data.unitId);
      if (!unit) return { kind: "error", code: "invalid_input" };
      if (unit.status === "not_configured") return { kind: "error", code: "not_configured" };
      if (unit.status === "unavailable") return { kind: "error", code: "unavailable" };

      return { kind: "ok", trace: buildTrace(parsed.data.text) };
    },
  };
}
