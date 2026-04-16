import { NextResponse } from "next/server";

import { runAgentOrchestrator } from "@/lib/agents/orchestrator";

type RequestBody = {
  query?: string;
};

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as RequestBody | null;
  const query = body?.query?.trim();

  if (!query) {
    return NextResponse.json(
      { error: "Request body must include a non-empty `query`." },
      { status: 400 },
    );
  }

  if (process.env.NODE_ENV !== "production") {
    console.log("agent: incoming query:", query);
  }

  const result = await runAgentOrchestrator(query);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(result.payload);
}
