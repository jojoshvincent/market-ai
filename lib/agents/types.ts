import type { PlannerStep } from "@/lib/agents/planner";
import type { NewsArticle, SentimentResult, StockQuote } from "@/lib/tools";

export type InsightImpact =
  | "bullish"
  | "bearish"
  | "volatile"
  | "neutral"
  | "memory_query";

export type Insight = {
  summary: string;
  impact: InsightImpact;
  reasoning: string;
};

export type MemoryAggregation = {
  stocks_mentioned: string[];
  companies_mentioned: string[];
  summary: string;
};

export type IntentMode = "MEMORY_ONLY" | "HYBRID_MEMORY_ANALYSIS" | "ANALYTICAL";

export type OrchestratorData = {
  news: NewsArticle[];
  stock: StockQuote | null;
  sentiment: SentimentResult | null;
  analysis_reasoning: string;
  entities: string[];
  mode?: IntentMode;
  memory?: MemoryAggregation;
  errors: Partial<Record<PlannerStep, string>>;
};

export type AgentResponsePayload = {
  insight: Insight;
  data: OrchestratorData & {
    memory?: MemoryAggregation;
    mode?: IntentMode;
  };
  steps_used: string[];
};
