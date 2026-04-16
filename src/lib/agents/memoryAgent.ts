import { prisma } from "@/lib/db";
import { getOpenAIClient } from "@/lib/openai";
import type { IntentMode, MemoryAggregation } from "@/lib/agents/types";

const MEMORY_RETRIEVAL_LIMIT = 10;
const EXPLICIT_MEMORY_ONLY_PATTERNS = [
  /\bwhat did i ask before\b/i,
  /\bearlier queries\b/i,
  /\bmy past questions\b/i,
  /\bhistory of my questions\b/i,
  /\bwhat have i asked\b/i,
  /\bmy past queries\b/i,
  /\bshow my query history\b/i,
];
const MEMORY_REFERENCE_PATTERNS = [
  /\bearlier\b/i,
  /\bbefore\b/i,
  /\bpreviously\b/i,
  /\bhistory\b/i,
  /\bpast queries?\b/i,
  /\bprevious stocks\b/i,
  /\bwhat i asked\b/i,
];
const ANALYSIS_INTENT_PATTERNS = [
  /\bshould i\b/i,
  /\binvest\b/i,
  /\bimpact\b/i,
  /\bwhat now\b/i,
  /\boutlook\b/i,
  /\banaly[sz]e\b/i,
  /\bforecast\b/i,
  /\bmarket\b/i,
  /\bstock(s)?\b/i,
  /\bbullish|bearish|volatile\b/i,
];

export const SYSTEM_USER_ID = "system-agent";

export function classifyIntentMode(query: string): IntentMode {
  const hasExplicitMemoryOnly = EXPLICIT_MEMORY_ONLY_PATTERNS.some((pattern) =>
    pattern.test(query),
  );
  const hasMemoryReference = MEMORY_REFERENCE_PATTERNS.some((pattern) =>
    pattern.test(query),
  );
  const hasAnalysisIntent = ANALYSIS_INTENT_PATTERNS.some((pattern) =>
    pattern.test(query),
  );

  if (hasExplicitMemoryOnly || (hasMemoryReference && !hasAnalysisIntent)) {
    return "MEMORY_ONLY";
  }

  if (hasMemoryReference && hasAnalysisIntent) {
    return "HYBRID_MEMORY_ANALYSIS";
  }

  return "ANALYTICAL";
}

function extractStockMentions(input: string): string[] {
  const uppercaseTickerMatches = input.match(/\b[A-Z]{1,5}\b/g) ?? [];
  return [...new Set(uppercaseTickerMatches)];
}

function extractCompanyMentions(input: string): string[] {
  const companyPattern =
    /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3}\s+(?:Inc|Corp|Corporation|Ltd|LLC|Group|Technologies|Motors|Holdings|Company|Bank))\b/g;
  const matches = [...input.matchAll(companyPattern)].map((match) => match[1].trim());
  return [...new Set(matches)];
}

async function summarizeMemoryAggregation(context: {
  query: string;
  stocks_mentioned: string[];
  companies_mentioned: string[];
  recent_queries: string[];
}): Promise<string> {
  try {
    const client = getOpenAIClient();
    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0,
      messages: [
        {
          role: "system",
          content:
            "Summarize prior user interaction patterns in one concise paragraph based only on provided context.",
        },
        { role: "user", content: JSON.stringify(context) },
      ],
    });

    return (
      response.choices[0]?.message?.content?.trim() ||
      "Historical interactions were retrieved, but no clear recurring pattern was identified."
    );
  } catch (error) {
    console.error("memory-agent: Failed to summarize memory aggregation.", error);
    return "Historical interactions were retrieved, but summary generation failed.";
  }
}

export async function buildMemoryAggregation(query: string): Promise<MemoryAggregation> {
  const historyRows = await prisma.queryHistory.findMany({
    where: { userId: SYSTEM_USER_ID },
    orderBy: { createdAt: "desc" },
    take: MEMORY_RETRIEVAL_LIMIT,
  });

  const combinedText = historyRows
    .map((row) => `${row.query} ${row.response}`)
    .join("\n")
    .trim();

  const stocks_mentioned = extractStockMentions(combinedText);
  const companies_mentioned = extractCompanyMentions(combinedText);
  const summary = await summarizeMemoryAggregation({
    query,
    stocks_mentioned,
    companies_mentioned,
    recent_queries: historyRows.map((row) => row.query),
  });

  return {
    stocks_mentioned,
    companies_mentioned,
    summary,
  };
}

export async function ensureSystemUser() {
  return prisma.user.upsert({
    where: { id: SYSTEM_USER_ID },
    update: {},
    create: {
      id: SYSTEM_USER_ID,
      name: "System Agent",
    },
  });
}
