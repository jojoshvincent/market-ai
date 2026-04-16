export type StockQuote = {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
};

type AlphaVantageQuote = {
  "01. symbol"?: string;
  "05. price"?: string;
  "09. change"?: string;
  "10. change percent"?: string;
};

const ALPHA_VANTAGE_URL = "https://www.alphavantage.co/query";
const DEFAULT_TIMEOUT_MS = 10000;

function parseNumber(value: string | undefined): number | null {
  if (!value) {
    return null;
  }

  const cleaned = value.replace("%", "").trim();
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function fetchStockQuote(symbol: string): Promise<StockQuote | null> {
  const normalizedSymbol = symbol.trim().toUpperCase();
  if (!normalizedSymbol) {
    return null;
  }

  const apiKey = process.env.ALPHA_VANTAGE_API_KEY;
  if (!apiKey) {
    console.error("fetchStockQuote: Missing ALPHA_VANTAGE_API_KEY.");
    return null;
  }

  console.log("fetchStockQuote: requesting Alpha Vantage GLOBAL_QUOTE for:", normalizedSymbol);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const url = new URL(ALPHA_VANTAGE_URL);
    url.searchParams.set("function", "GLOBAL_QUOTE");
    url.searchParams.set("symbol", normalizedSymbol);
    url.searchParams.set("apikey", apiKey);

    if (process.env.NODE_ENV !== "production") {
      const debugUrl = new URL(url.toString());
      debugUrl.searchParams.set("apikey", "***");
      console.log("fetchStockQuote: Alpha Vantage request URL:", debugUrl.toString());
    }

    const response = await fetch(url.toString(), {
      method: "GET",
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      console.error(
        `fetchStockQuote: API request failed with ${response.status}.`,
      );
      return null;
    }

    const payload = (await response.json()) as {
      "Global Quote"?: AlphaVantageQuote;
      Note?: string;
      Information?: string;
      ErrorMessage?: string;
    };

    if (payload.Note || payload.Information || payload.ErrorMessage) {
      console.error(
        "fetchStockQuote: API returned metadata error.",
        payload.Note ?? payload.Information ?? payload.ErrorMessage,
      );
      return null;
    }

    const quote = payload["Global Quote"];
    if (!quote) {
      return null;
    }

    const parsedPrice = parseNumber(quote["05. price"]);
    const parsedChange = parseNumber(quote["09. change"]);
    const parsedChangePercent = parseNumber(quote["10. change percent"]);

    if (
      parsedPrice === null ||
      parsedChange === null ||
      parsedChangePercent === null
    ) {
      return null;
    }

    return {
      symbol: quote["01. symbol"]?.trim() || normalizedSymbol,
      price: parsedPrice,
      change: parsedChange,
      changePercent: parsedChangePercent,
    };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      console.error(
        "fetchStockQuote: Alpha Vantage request aborted due to timeout.",
      );
    }
    console.error("fetchStockQuote: Failed to fetch stock quote.", error);
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}
