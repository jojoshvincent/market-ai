"use client";

import { FormEvent, useMemo, useState } from "react";

type Insight = {
  summary: string;
  impact: "bullish" | "bearish" | "volatile" | "neutral" | "memory_query";
  reasoning: string;
};

type NewsItem = {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
};

type StockData = {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
};

type SentimentData = {
  sentiment: "positive" | "negative" | "neutral";
  reasoning: string;
};

type AgentData = {
  news: NewsItem[];
  stock: StockData | null;
  sentiment: SentimentData | null;
  entities: string[];
  analysis_reasoning?: string;
  errors?: Record<string, string>;
  mode?: string;
  memory?: {
    stocks_mentioned?: string[];
    companies_mentioned?: string[];
    summary?: string;
  };
};

type AgentResponse = {
  insight: Insight;
  data: AgentData;
  steps_used: string[];
};

function mapStepToLabel(step: string): string {
  switch (step) {
    case "fetch_news":
      return "Fetch market news via GNews";
    case "fetch_stocks":
      return "Fetch stock quote via Alpha Vantage";
    case "analyze":
      return "Run analysis & sentiment via OpenAI";
    case "memory_retrieval":
      return "Retrieve historical queries from memory";
    default:
      return step;
  }
}

function renderObservationForStep(step: string, data: AgentData): string {
  if (step === "fetch_news") {
    const count = data.news?.length ?? 0;
    return count > 0
      ? `Retrieved ${count} news article${count === 1 ? "" : "s"}.`
      : "No news articles returned.";
  }

  if (step === "fetch_stocks") {
    if (!data.stock) {
      return "No ticker resolved or no quote available.";
    }
    return `Quote for ${data.stock.symbol}: ${data.stock.price.toFixed(2)} (${data.stock.change.toFixed(
      2,
    )}, ${data.stock.changePercent.toFixed(2)}%).`;
  }

  if (step === "analyze") {
    if (!data.sentiment) {
      return "No sentiment result generated.";
    }
    return `Sentiment: ${data.sentiment.sentiment}. Analysis reasoning captured.`;
  }

  if (step === "memory_retrieval") {
    if (!data.memory) {
      return "No historical interactions found in memory.";
    }
    const stocks = data.memory.stocks_mentioned?.length ?? 0;
    const companies = data.memory.companies_mentioned?.length ?? 0;
    return `Memory summary with ${stocks} stock tickers and ${companies} companies mentioned.`;
  }

  return "Step completed.";
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

export default function DashboardPage() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AgentResponse | null>(null);

  const impactClasses = useMemo(() => {
    const impact = result?.insight.impact;
    if (impact === "bullish") return "text-emerald-600 dark:text-emerald-400";
    if (impact === "bearish") return "text-rose-600 dark:text-rose-400";
    if (impact === "volatile") return "text-amber-600 dark:text-amber-400";
    if (impact === "memory_query") return "text-sky-600 dark:text-sky-400";
    return "text-zinc-700 dark:text-zinc-300";
  }, [result?.insight.impact]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setError("Please enter a query.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: trimmedQuery }),
      });

      const payload = (await response.json()) as AgentResponse | { error?: string };
      if (!response.ok) {
        const message =
          "error" in payload && typeof payload.error === "string"
            ? payload.error
            : "Request failed. Please try again.";
        throw new Error(message);
      }

      setResult(payload as AgentResponse);
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Unexpected error while calling the agent.";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 px-6 py-10 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <header className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">
            Multi-agent market intelligence
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">
            Dashboard
          </h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
            Submit a market query to run the planner, tools, and insight layer.
          </p>
        </header>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <form className="flex flex-col gap-4" onSubmit={onSubmit}>
            <label className="text-sm font-medium" htmlFor="query">
              Query
            </label>
            <textarea
              id="query"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Example: How does AI regulation impact AAPL and NVDA this quarter?"
              rows={4}
              className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200 dark:border-zinc-700 dark:bg-zinc-950 dark:focus:border-zinc-400 dark:focus:ring-zinc-800"
            />
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
              >
                {loading ? "Running Agent..." : "Submit"}
              </button>
              {loading && (
                <p className="text-sm text-zinc-600 dark:text-zinc-300">
                  Fetching data and generating insight...
                </p>
              )}
            </div>
            {error && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300">
                {error}
              </p>
            )}
          </form>
        </section>

        <section className="grid gap-6 lg:grid-cols-3">
          <article className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm lg:col-span-2 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-lg font-semibold">Insight</h2>
            {result ? (
              <div className="mt-4 space-y-3 text-sm">
                <p className="text-base leading-relaxed">
                  {result.insight.summary}
                </p>
                <p>
                  <span className="font-medium">Impact: </span>
                  <span className={`font-semibold capitalize ${impactClasses}`}>
                    {result.insight.impact}
                  </span>
                </p>
                <p className="leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {result.insight.reasoning}
                </p>
              </div>
            ) : (
              <p className="mt-4 text-sm text-zinc-500">
                Run a query to see insight output.
              </p>
            )}
          </article>

          <article className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-lg font-semibold">Agent Execution Log</h2>
            {result ? (
              <div className="mt-4 space-y-4 text-sm">
                <div>
                  <p className="font-medium">Intent Mode</p>
                  <p className="mt-1 text-zinc-700 dark:text-zinc-300">
                    {result.data.mode ?? "ANALYTICAL"}
                  </p>
                </div>

                <div>
                  <p className="font-medium">Entities</p>
                  <p className="mt-1 text-zinc-700 dark:text-zinc-300">
                    {result.data.entities.length > 0
                      ? result.data.entities.join(", ")
                      : "None detected"}
                  </p>
                </div>

                <div>
                  <p className="font-medium">Thought → Action → Observation</p>
                  <ul className="mt-2 space-y-2">
                    {result.steps_used.map((step) => (
                      <li
                        key={step}
                        className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-900/40"
                      >
                        <p>
                          <span className="font-semibold">Action:</span>{" "}
                          {mapStepToLabel(step)}
                        </p>
                        <p className="mt-1 text-zinc-700 dark:text-zinc-300">
                          <span className="font-semibold">Observation:</span>{" "}
                          {renderObservationForStep(step, result.data)}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-zinc-500">
                Execution trace appears after running the agent.
              </p>
            )}
          </article>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <article className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-lg font-semibold">News Feed</h2>
            {result && result.data.news.length > 0 ? (
              <ul className="mt-4 space-y-4">
                {result.data.news.map((item) => (
                  <li
                    key={`${item.url}-${item.publishedAt}`}
                    className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
                  >
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-zinc-900 hover:underline dark:text-zinc-100"
                    >
                      {item.title}
                    </a>
                    <p className="mt-2 text-xs text-zinc-500">
                      {item.source} · {new Date(item.publishedAt).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-zinc-500">
                No news items returned yet.
              </p>
            )}
          </article>

          <article className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-lg font-semibold">Stock Data</h2>
            {result?.data.stock ? (
              <div className="mt-4 space-y-2 text-sm">
                <p>
                  <span className="font-medium">Symbol: </span>
                  {result.data.stock.symbol}
                </p>
                <p>
                  <span className="font-medium">Price: </span>
                  {formatCurrency(result.data.stock.price)}
                </p>
                <p>
                  <span className="font-medium">Change: </span>
                  {result.data.stock.change.toFixed(2)} (
                  {result.data.stock.changePercent.toFixed(2)}%)
                </p>
              </div>
            ) : (
              <p className="mt-4 text-sm text-zinc-500">
                No stock quote available for this run.
              </p>
            )}

            <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide text-zinc-500">
              Sentiment
            </h3>
            {result?.data.sentiment ? (
              <div className="mt-3 space-y-2 text-sm">
                <p>
                  <span className="font-medium">Label: </span>
                  <span className="capitalize">
                    {result.data.sentiment.sentiment}
                  </span>
                </p>
                <p className="text-zinc-700 dark:text-zinc-300">
                  {result.data.sentiment.reasoning}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-zinc-500">
                No sentiment result returned.
              </p>
            )}
          </article>
        </section>
      </main>
    </div>
  );
}
