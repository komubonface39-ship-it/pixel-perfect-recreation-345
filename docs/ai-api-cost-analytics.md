# AI API cost analytics

This feature is separate from school-management billing and the existing AI credit ledger.

## What is recorded

- The curriculum planner's shared `aiJson` Responses API stream records provider-reported input, output, cached-input and reasoning token counts from the completed response event.
- Each row stores the model, provider request ID where available, operation/schema name, the rate snapshot and estimated USD request cost.
- Records are stored in `ai_api_usage`; existing `ai_usage` credit rows are not changed.
- Only System Administrators can read the analytics. Inserts use the server-side Supabase service role.
- Costs are estimates from token usage and the saved standard short-context rates for `gpt-6.3-astra`. They are not a substitute for the OpenAI account's Usage and Costs pages or invoice.

## Important coverage limitation

This first isolated implementation instruments the shared structured-generation helper in `src/lib/curriculum-planner.server.ts`. Other direct Responses API integrations (including detailed scheme generation, OCR, learner intake, curriculum import, document extraction and records/remarks generation) still need to be migrated to the same recorder before the dashboard can be treated as a complete account-wide API cost report.

The current helper does not infer a school ID from prompt content. Until each caller passes a verified school ID, its cost is reported as unattributed/platform usage. The dashboard intentionally does not calculate cost per school, KES profit or profit margin from incomplete attribution.

## Deployment

1. Apply `drizzle/migrations/0060_ai_api_usage_analytics.sql`.
2. Deploy the server and admin UI changes.
3. Generate a curriculum planner item and confirm a new row appears in `ai_api_usage` and the System Administrator AI Billing view.
4. Compare the estimated request costs with OpenAI's Usage/Costs dashboard. Differences can arise from pricing tier, context length, tools, image usage, retries and provider billing adjustments.

Historical API costs cannot be reconstructed for calls made before this instrumentation was deployed.
