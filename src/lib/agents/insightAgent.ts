import { getOpenAIClient } from "@/lib/openai";
import type { Insight, OrchestratorData } from "@/lib/agents/types";

const DEFAULT_INSIGHT: Insight = {
  summary: "Unable to produce a complete insight from available data.",
  impact: "neutral",
  reasoning: "One or more upstream services failed or returned insufficient data.",
};

function safeJsonParse(value: string | null | undefined): unknown {
  if (!value) {
    return null;
  }

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function sanitizeInsight(input: unknown): Insight {
  if (!input || typeof input !== "object") {
    return DEFAULT_INSIGHT;
  }

  const raw = input as Record<string, unknown>;
  const impact =
    raw.impact === "bullish" ||
    raw.impact === "bearish" ||
    raw.impact === "volatile" ||
    raw.impact === "neutral" ||
    raw.impact === "memory_query"
      ? raw.impact
      : DEFAULT_INSIGHT.impact;

  return {
    summary:
      typeof raw.summary === "string" && raw.summary.trim()
        ? raw.summary.trim()
        : DEFAULT_INSIGHT.summary,
    impact,
    reasoning:
      typeof raw.reasoning === "string" && raw.reasoning.trim()
        ? raw.reasoning.trim()
        : DEFAULT_INSIGHT.reasoning,
  };
}

export async function generateAnalysisReasoning(context: {
  query: string;
  entities: string[];
  news: OrchestratorData["news"];
  stock: OrchestratorData["stock"];
  sentiment: OrchestratorData["sentiment"];
}): Promise<string> {
  try {
    const client = getOpenAIClient();
    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.1,
      messages: [
        {
          role: "system",
          content:
            "You are a market intelligence analyst. Provide concise analytical reasoning grounded in the provided context.",
        },
        {
          role: "user",
          content: JSON.stringify(context),
        },
      ],
    });

    return (
      response.choices[0]?.message?.content?.trim() ||
      "Analysis reasoning unavailable."
    );
  } catch (error) {
    console.error("insight-agent: Failed to generate analysis reasoning.", error);
    return "Analysis reasoning unavailable.";
  }
}

export async function generateFinalInsight(
  context: OrchestratorData,
): Promise<Insight> {
  try {
    const client = getOpenAIClient();
    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "market_insight",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              summary: { type: "string" },
              impact: {
                type: "string",
                enum: [
                  "bullish",
                  "bearish",
                  "volatile",
                  "neutral",
                  "memory_query",
                ],
              },
              reasoning: { type: "string" },
            },
            required: ["summary", "impact", "reasoning"],
          },
        },
      },
      messages: [
        {
          role: "system",
          content: [
            "You are a MARKET INTELLIGENCE INSIGHT ENGINE.",
            "Reason like a financial analyst, not a sentiment classifier.",
            "You must use market context from: news output, stock output, and memory context if present.",
            "Classify impact as one of: bullish, bearish, volatile, neutral, memory_query.",
            "Return impact=memory_query ONLY when mode is MEMORY_ONLY.",
            "When mode is HYBRID_MEMORY_ANALYSIS, never return memory_query; return market impact (bullish/bearish/volatile/neutral).",
            "For geopolitical + stocks or uncertainty-heavy setups, prefer impact=volatile unless strong directional evidence exists.",
            'Never explain results using linguistic tone or phrases like "no sentiment expressed".',
            "Output JSON only with fields: summary, impact, reasoning.",
          ].join(" "),
        },
        {
          role: "user",
          content: JSON.stringify(context),
        },
      ],
    });

    return sanitizeInsight(safeJsonParse(response.choices[0]?.message?.content));
  } catch (error) {
    console.error("insight-agent: Failed to generate final insight.", error);
    return DEFAULT_INSIGHT;
  }
}
