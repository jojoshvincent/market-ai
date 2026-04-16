import { NextResponse } from "next/server";

import {
  analyzeSentiment,
  fetchNews,
  fetchStockQuote,
  type NewsArticle,
  type SentimentResult,
  type StockQuote,
} from "@/lib/tools";

const SENTIMENT_SAMPLE_TEXT =
  "AI regulation is negatively impacting tech stocks due to uncertainty";

type TestToolsResponse = {
  news: NewsArticle[];
  stock: StockQuote | null;
  sentiment: SentimentResult | null;
  errors?: {
    news?: string;
    stock?: string;
    sentiment?: string;
  };
};

export async function GET() {
  const response: TestToolsResponse = {
    news: [],
    stock: null,
    sentiment: null,
    errors: {},
  };

  try {
    response.news = await fetchNews({ query: "AI", news_query: "AI market news" });
  } catch (error) {
    response.errors!.news =
      error instanceof Error ? error.message : "Failed to fetch news.";
  }

  try {
    response.stock = await fetchStockQuote("AAPL");
  } catch (error) {
    response.errors!.stock =
      error instanceof Error ? error.message : "Failed to fetch stock quote.";
  }

  try {
    response.sentiment = await analyzeSentiment(SENTIMENT_SAMPLE_TEXT);
  } catch (error) {
    response.errors!.sentiment =
      error instanceof Error ? error.message : "Failed to analyze sentiment.";
  }

  if (response.errors && Object.keys(response.errors).length === 0) {
    delete response.errors;
  }

  return NextResponse.json(response);
}
