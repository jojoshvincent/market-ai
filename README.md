# Market AI - Agentic Market Intelligence System

A multi-agent market intelligence pipeline built with Next.js (App Router), Prisma (SQLite), OpenAI, and live external tools.

## Core Capabilities

- Planner-driven orchestration for market queries
- Strict intent routing:
  - `MEMORY_ONLY`
  - `HYBRID_MEMORY_ANALYSIS`
  - `ANALYTICAL`
- Persistent cross-session memory via Prisma `QueryHistory`
- Live tool calling:
  - GNews (news retrieval)
  - Alpha Vantage (stock quotes)
  - OpenAI sentiment tool
- Insight generation with market-impact classification:
  - `bullish | bearish | volatile | neutral | memory_query`
- Dashboard UI for end-to-end interaction and traceability

## Architecture

### API Entry

- `app/api/agent/route.ts`
  - Validates request
  - Delegates orchestration to `runAgentOrchestrator()`

### Agents (with explicit handoffs)

- `lib/agents/planner.ts`
  - Role: planning agent
  - Output: `{ steps, entities, news_query, intent, risk_level }`

- `lib/agents/memoryAgent.ts`
  - Role: memory retrieval and intent classification agent
  - Determines `MEMORY_ONLY | HYBRID_MEMORY_ANALYSIS | ANALYTICAL`
  - Retrieves and summarizes prior interactions

- `lib/agents/insightAgent.ts`
  - Role: insight synthesis agent
  - Converts tool+memory context into structured market insight

- `lib/agents/orchestrator.ts`
  - Role: orchestration agent/service
  - Executes the full T->A->O->A loop and persistence

### Tools

- `lib/tools/newsTool.ts` -> GNews API
- `lib/tools/stockTool.ts` -> Alpha Vantage API
- `lib/tools/sentimentTool.ts` -> OpenAI sentiment API

### Persistence

- Prisma schema in `prisma/schema.prisma`
- Query/response persistence in `QueryHistory`
- Additional memory table in `Memory`

### UI

- `app/dashboard/page.tsx`
  - Query input
  - Insight card
  - News, stock, sentiment panels
  - Agent step execution trace

## Full Pipeline (T->A->O->A)

1. **Task**: User submits query from dashboard
2. **Analyze**:
   - intent classification (`memoryAgent`)
   - planning (`planner`)
3. **Operate**:
   - tool calls (`newsTool`, `stockTool`, `sentimentTool`)
   - memory fetch/summarization for memory or hybrid modes
4. **Assess**:
   - final insight generation (`insightAgent`)
   - persistence to `QueryHistory`
   - structured response to UI

## Environment Variables

Create `.env`:

```bash
DATABASE_URL="file:./dev.db"
OPENAI_API_KEY=""
GNEWS_API_KEY=""
ALPHA_VANTAGE_API_KEY=""
```

## Local Development

```bash
npm install
npm run dev
```

Open:

- Home: `http://localhost:3000`
- Dashboard: `http://localhost:3000/dashboard`

## Useful Endpoints

- `POST /api/agent` - main orchestrator endpoint
- `GET /api/test-agent` - quick end-to-end test query
- `POST /api/test-agent` - custom test query
- `GET /api/test-tools` - direct tool sanity checks
- `GET /api/health` - DB health check

## Build & Verify

```bash
npm run build
npm run lint
```
