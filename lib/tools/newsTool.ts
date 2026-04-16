export type NewsArticle = {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
};

type NewsToolInput = {
  query: string;
  news_query?: string;
  entities?: string[];
};

type GNewsArticle = {
  title?: string;
  url?: string;
  publishedAt?: string;
  source?: { name?: string };
};

const GNEWS_API_URL = "https://gnews.io/api/v4/search";
const DEFAULT_TIMEOUT_MS = 10000;
const STOP_WORDS = new Set([
  "how",
  "what",
  "will",
  "does",
  "affect",
  "affected",
  "impact",
  "impacted",
  "is",
  "are",
  "the",
  "a",
  "an",
  "of",
  "to",
  "by",
  "for",
  "in",
  "on",
  "with",
  "be",
  "this",
  "that",
]);

function normalizeArticle(article: GNewsArticle): NewsArticle | null {
  const title = article.title?.trim();
  const url = article.url?.trim();

  if (!title || !url) {
    return null;
  }

  return {
    title,
    source: article.source?.name?.trim() || "Unknown",
    url,
    publishedAt: article.publishedAt?.trim() || new Date(0).toISOString(),
  };
}

function getArticlesFromPayload(payload: unknown): GNewsArticle[] {
  if (!payload || typeof payload !== "object") {
    return [];
  }

  const maybeArticles = (payload as { articles?: unknown }).articles;
  return Array.isArray(maybeArticles) ? (maybeArticles as GNewsArticle[]) : [];
}

function rewritePlusToAmpersand(url: string): string {
  return url.replace(/\+/g, "&");
}

function shortenToWordLimit(value: string, maxWords: number): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, maxWords)
    .join(" ");
}

function cleanNewsQuery(input: NewsToolInput): string {
  const plannerQuery = input.news_query?.trim() ?? "";
  if (plannerQuery) {
    return shortenToWordLimit(plannerQuery, 10);
  }

  const entities = (input.entities ?? [])
    .map((entity) => entity.trim())
    .filter(Boolean);

  const queryTokens = input.query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));

  const keywords = [...entities, ...queryTokens].filter(Boolean);
  const deduped = [...new Set(keywords)];
  return shortenToWordLimit(deduped.join(" "), 10);
}

export async function fetchNews(
  input: NewsToolInput,
  options?: { pageSize?: number },
): Promise<NewsArticle[]> {
  const originalQuery = input.query.trim();
  const cleanedQuery = cleanNewsQuery(input);

  if (!originalQuery) {
    return [];
  }
  if (!cleanedQuery) {
    return [];
  }

  if (process.env.NODE_ENV !== "production") {
    console.log("fetchNews: Original query:", originalQuery);
    console.log("fetchNews: Cleaned query:", cleanedQuery);
    console.log("fetchNews: Final GNews query:", cleanedQuery);
  }

  const apiKey = process.env.GNEWS_API_KEY;
  if (!apiKey) {
    console.error("fetchNews: Missing GNEWS_API_KEY.");
    return [];
  }

  const pageSize = Math.max(1, Math.min(options?.pageSize ?? 10, 50));
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const url = new URL(GNEWS_API_URL);
    url.searchParams.set("q", cleanedQuery);
    url.searchParams.set("lang", "en");
    url.searchParams.set("sortby", "publishedAt");
    url.searchParams.set("max", String(pageSize));
    url.searchParams.set("token", apiKey);

    if (process.env.NODE_ENV !== "production") {
      const debugUrl = new URL(url.toString());
      debugUrl.searchParams.set("token", "***");
      console.log("fetchNews: GNews request URL:", debugUrl.toString());
    }

    const finalUrl = rewritePlusToAmpersand(url.toString());

    const response = await fetch(finalUrl, {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      console.error(`fetchNews: API request failed with ${response.status}.`);
      return [];
    }

    const payload = (await response.json()) as {
      status?: string;
      message?: string;
      errors?: unknown;
      articles?: GNewsArticle[];
    };
    if (process.env.NODE_ENV !== "production") {
      console.log("fetchNews: GNews response payload:", payload);
    }

    if (payload.status === "error") {
      console.error(
        "fetchNews: GNews returned an error payload.",
        payload.message ?? payload.errors ?? "Unknown API error",
      );
      return [];
    }

    const rawArticles = getArticlesFromPayload(payload);
    if (rawArticles.length === 0) {
      return [];
    }

    const normalizedArticles = rawArticles
      .map(normalizeArticle)
      .filter((article): article is NewsArticle => Boolean(article));

    if (process.env.NODE_ENV !== "production") {
      console.log("fetchNews: Normalized article count:", {
        input: rawArticles.length,
        output: normalizedArticles.length,
      });
    }

    return normalizedArticles;
  } catch (error) {
    console.error("fetchNews: Failed to fetch news.", error);
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}
