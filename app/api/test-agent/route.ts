import { POST as runAgent } from "@/app/api/agent/route";

const DEFAULT_TEST_QUERY =
  "Assess near-term impact of AI regulation on AAPL and broader tech sentiment.";

type TestAgentBody = {
  query?: string;
};

export async function GET() {
  const request = new Request("http://localhost/api/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: DEFAULT_TEST_QUERY }),
  });

  return runAgent(request);
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as TestAgentBody | null;
  const query = body?.query?.trim() || DEFAULT_TEST_QUERY;

  const agentRequest = new Request("http://localhost/api/agent", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });

  return runAgent(agentRequest);
}
