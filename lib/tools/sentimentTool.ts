import { getOpenAIClient } from "@/lib/openai";

export type SentimentResult = {
  sentiment: "positive" | "negative" | "neutral";
  reasoning: string;
};

const DEFAULT_SENTIMENT_RESULT: SentimentResult = {
  sentiment: "neutral",
  reasoning: "Sentiment analysis unavailable due to an internal processing error.",
};

const SENTIMENT_SYSTEM_PROMPT = `
You are a financial text sentiment classifier.
Classify the sentiment of the provided text.
Return only JSON with:
{
  "sentiment": "positive" | "negative" | "neutral",
  "reasoning": string
}
Do not include markdown or additional keys.
`.trim();

function sanitizeSentiment(input: unknown): SentimentResult {
  if (!input || typeof input !== "object") {
    return DEFAULT_SENTIMENT_RESULT;
  }

  const raw = input as Record<string, unknown>;
  const sentiment =
    raw.sentiment === "positive" ||
    raw.sentiment === "negative" ||
    raw.sentiment === "neutral"
      ? raw.sentiment
      : DEFAULT_SENTIMENT_RESULT.sentiment;

  const reasoning =
    typeof raw.reasoning === "string" && raw.reasoning.trim().length > 0
      ? raw.reasoning.trim()
      : DEFAULT_SENTIMENT_RESULT.reasoning;

  return { sentiment, reasoning };
}

function parseJsonSafely(content: string | null | undefined): unknown {
  if (!content) {
    return null;
  }

  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}

export async function analyzeSentiment(text: string): Promise<SentimentResult> {
  const trimmedText = text.trim();
  if (!trimmedText) {
    return {
      sentiment: "neutral",
      reasoning: "No text provided for sentiment analysis.",
    };
  }

  try {
    const client = getOpenAIClient();

    const response = await client.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "sentiment_result",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              sentiment: {
                type: "string",
                enum: ["positive", "negative", "neutral"],
              },
              reasoning: { type: "string" },
            },
            required: ["sentiment", "reasoning"],
          },
        },
      },
      messages: [
        { role: "system", content: SENTIMENT_SYSTEM_PROMPT },
        { role: "user", content: trimmedText },
      ],
    });

    const parsed = parseJsonSafely(response.choices[0]?.message?.content);
    return sanitizeSentiment(parsed);
  } catch (error) {
    console.error("analyzeSentiment: Failed to analyze sentiment.", error);
    return DEFAULT_SENTIMENT_RESULT;
  }
}
