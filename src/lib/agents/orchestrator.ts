import { planMarketIntelligenceQuery, type PlannerStep } from "@/lib/agents/planner";
import type {
  AgentResponsePayload,
  IntentMode,
  OrchestratorData,
} from "@/lib/agents/types";
import {
  buildMemoryAggregation,
  classifyIntentMode,
  ensureSystemUser,
  SYSTEM_USER_ID,
} from "@/lib/agents/memoryAgent";
import {
  generateAnalysisReasoning,
  generateFinalInsight,
} from "@/lib/agents/insightAgent";
import { prisma } from "@/lib/db";
import { analyzeSentiment, fetchNews, fetchStockQuote } from "@/lib/tools";

function extractPotentialSymbols(entities: string[]): string[] {
  return entities
    .map((entity) => entity.trim())
    .filter((entity) => /^[A-Z]{1,5}$/.test(entity))
    .map((entity) => entity.toUpperCase());
}

type OrchestratorResult =
  | { ok: true; payload: AgentResponsePayload }
  | { ok: false; status: number; error: string };

export async function runAgentOrchestrator(query: string): Promise<OrchestratorResult> {
  await ensureSystemUser();
  const intentMode = classifyIntentMode(query);

  if (intentMode === "MEMORY_ONLY") {
    try {
      const memory = await buildMemoryAggregation(query);
      const payload: AgentResponsePayload = {
        insight: {
          summary: memory.summary,
          impact: "memory_query",
          reasoning:
            "Memory retrieval mode activated; response was generated from QueryHistory without external tools.",
        },
        data: {
          news: [],
          stock: null,
          sentiment: null,
          analysis_reasoning: "",
          entities: [],
          errors: {},
          memory,
          mode: "MEMORY_ONLY",
        },
        steps_used: ["memory_retrieval"],
      };

      await prisma.queryHistory.create({
        data: {
          userId: SYSTEM_USER_ID,
          query,
          response: JSON.stringify(payload),
        },
      });

      return { ok: true, payload };
    } catch (error) {
      console.error("orchestrator: Memory retrieval mode failed.", error);
      return { ok: false, status: 500, error: "Memory retrieval failed. Please try again." };
    }
  }

  const plan = await planMarketIntelligenceQuery(query);
  console.log("orchestrator: planner computed steps:", plan.steps);
  const entities = [...new Set(plan.entities.map((item) => item.trim()).filter(Boolean))];

  const data: OrchestratorData = {
    news: [],
    stock: null,
    sentiment: null,
    analysis_reasoning: "",
    entities,
    mode: intentMode,
    errors: {},
  };

  if (intentMode === "HYBRID_MEMORY_ANALYSIS") {
    try {
      data.memory = await buildMemoryAggregation(query);
    } catch (error) {
      console.error("orchestrator: Failed to load memory context for hybrid mode.", error);
    }
  }

  const stepExecutors: Record<PlannerStep, () => Promise<void>> = {
    fetch_news: async () => {
      data.news = await fetchNews({
        query,
        news_query: plan.news_query,
        entities: data.entities,
      });
    },
    fetch_stocks: async () => {
      const symbols = extractPotentialSymbols(data.entities);
      const symbol = symbols[0];
      if (!symbol) {
        console.log(
          "orchestrator: skipping Alpha Vantage call (fetch_stocks) - no valid ticker extracted from entities:",
          data.entities,
        );
        return;
      }
      console.log("orchestrator: calling Alpha Vantage for ticker:", symbol);
      data.stock = await fetchStockQuote(symbol);
      if (data.stock) {
        console.log("orchestrator: Alpha Vantage quote fetched successfully for:", symbol);
      } else {
        console.log("orchestrator: Alpha Vantage returned no quote for:", symbol);
      }
    },
    analyze: async () => {
      const sentimentInput = [
        query,
        ...data.news.slice(0, 5).map((article) => `${article.title} ${article.source}`),
      ]
        .join("\n")
        .trim();

      data.sentiment = await analyzeSentiment(sentimentInput || query);
      data.analysis_reasoning = await generateAnalysisReasoning({
        query,
        entities: data.entities,
        news: data.news,
        stock: data.stock,
        sentiment: data.sentiment,
      });
    },
  };

  const stepsUsed: PlannerStep[] = [];
  for (const step of plan.steps) {
    const executor = stepExecutors[step];
    if (!executor) {
      continue;
    }

    try {
      await executor();
      stepsUsed.push(step);
    } catch (error) {
      console.error(`orchestrator: step ${step} failed.`, error);
      data.errors[step] =
        error instanceof Error ? error.message : `Step ${step} failed unexpectedly.`;
    }
  }

  const insight = await generateFinalInsight(data);
  const payload: AgentResponsePayload = {
    insight,
    data,
    steps_used: stepsUsed,
  };

  try {
    await prisma.queryHistory.create({
      data: {
        userId: SYSTEM_USER_ID,
        query,
        response: JSON.stringify(payload),
      },
    });
  } catch (error) {
    console.error("orchestrator: Failed to persist query history.", error);
  }

  return { ok: true, payload };
}
