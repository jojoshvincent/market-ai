/**
 * Market intelligence agent orchestration — add agent classes and workflows here.
 */

export type AgentContext = {
  sessionId?: string;
};

export type { PlannerOutput, PlannerStep } from "@/lib/agents/planner";
export { planMarketIntelligenceQuery } from "@/lib/agents/planner";
export type {
  AgentResponsePayload,
  Insight,
  IntentMode,
  MemoryAggregation,
  OrchestratorData,
} from "@/lib/agents/types";
export {
  buildMemoryAggregation,
  classifyIntentMode,
  ensureSystemUser,
} from "@/lib/agents/memoryAgent";
export {
  generateAnalysisReasoning,
  generateFinalInsight,
} from "@/lib/agents/insightAgent";
export { runAgentOrchestrator } from "@/lib/agents/orchestrator";
