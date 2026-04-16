import { openai } from "@/lib/openai";

type RiskLevel = "low" | "medium" | "high";

const ALLOWED_STEPS = ["fetch_news", "fetch_stocks", "analyze"] as const;

export type PlannerStep = (typeof ALLOWED_STEPS)[number];

export type PlannerOutput = {
  intent: string;
  steps: PlannerStep[];
  entities: string[];
  news_query: string;
  risk_level: RiskLevel;
};

const DEFAULT_PLAN: PlannerOutput = {
  intent: "market_intelligence_request",
  steps: ["fetch_news", "fetch_stocks", "analyze"],
  entities: [],
  news_query: "",
  risk_level: "medium",
};

const SYSTEM_PROMPT = `
You are a reasoning planner for a financial/news intelligence system.
You do NOT answer the user's question.
You ONLY output structured plan JSON.

Output must be valid JSON with this exact shape:
{
  "intent": string,
  "steps": ["fetch_news", "fetch_stocks", "analyze"],
  "entities": string[],
  "news_query": string,
  "risk_level": "low" | "medium" | "high"
}

Rules:
- Return JSON only. No markdown, no prose, no code fences.
- "steps" may only contain: "fetch_news", "fetch_stocks", "analyze".
- "entities" must contain normalized symbols, company names, sectors, or macro topics inferred from the user query.
- "news_query" must be a short keyword query optimized for news search (6-10 words max).
- Choose "risk_level" based on uncertainty and potential market impact in the user request context.
`.trim();

function isRiskLevel(value: unknown): value is RiskLevel {
  return value === "low" || value === "medium" || value === "high";
}

function isPlannerStep(value: unknown): value is PlannerStep {
  return typeof value === "string" && ALLOWED_STEPS.includes(value as PlannerStep);
}

function normalizeEntities(query: string): string[] {
  const tickerRegex = /\b[A-Z]{1,5}\b/g;
  const tickers = query.match(tickerRegex) ?? [];
  return [...new Set(tickers)];
}

function sanitizePlan(input: unknown, query: string): PlannerOutput {
  if (!input || typeof input !== "object") {
    return { ...DEFAULT_PLAN, entities: normalizeEntities(query) };
  }

  const raw = input as Record<string, unknown>;

  const intent =
    typeof raw.intent === "string" && raw.intent.trim().length > 0
      ? raw.intent.trim()
      : DEFAULT_PLAN.intent;

  const steps = Array.isArray(raw.steps)
    ? raw.steps.filter(isPlannerStep)
    : DEFAULT_PLAN.steps;

  const entities = Array.isArray(raw.entities)
    ? raw.entities
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    : normalizeEntities(query);

  const risk_level = isRiskLevel(raw.risk_level)
    ? raw.risk_level
    : DEFAULT_PLAN.risk_level;
  const news_query =
    typeof raw.news_query === "string" ? raw.news_query.trim() : "";

  return {
    intent,
    steps: steps.length > 0 ? [...new Set(steps)] : DEFAULT_PLAN.steps,
    entities: [...new Set(entities)],
    news_query,
    risk_level,
  };
}

function safeParsePlan(content: string | null | undefined): unknown {
  if (!content) {
    return null;
  }

  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}

export async function planMarketIntelligenceQuery(
  query: string,
): Promise<PlannerOutput> {
  if (!query || query.trim().length === 0) {
    throw new Error("Planner requires a non-empty query string.");
  }

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "planner_output",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              intent: { type: "string" },
              steps: {
                type: "array",
                items: {
                  type: "string",
                  enum: [...ALLOWED_STEPS],
                },
                minItems: 1,
              },
              entities: {
                type: "array",
                items: { type: "string" },
              },
              news_query: {
                type: "string",
              },
              risk_level: {
                type: "string",
                enum: ["low", "medium", "high"],
              },
            },
            required: ["intent", "steps", "entities", "news_query", "risk_level"],
          },
        },
      },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: query.trim() },
      ],
    });

    const rawPlan = safeParsePlan(response.choices[0]?.message?.content);
    return sanitizePlan(rawPlan, query);
  } catch (error) {
    console.error("Planner agent failed to generate plan:", error);
    return {
      ...DEFAULT_PLAN,
      entities: normalizeEntities(query),
    };
  }
}
