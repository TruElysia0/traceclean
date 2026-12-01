# TraceClean

Describe how to clean a small experimental CSV, inspect each proposed change, apply it, and download the data and its provenance. [Open the public workbench](https://traceclean.yaopenghan01.workers.dev/)

## Try it

Choose **Synthetic experiment log**, **Palmer Penguins**, or a local file. Check the goal, then select **Analyze with AI**. Open the tool trace and recipe review. Inspect the final cell changes, derived values and unresolved issues. Select a record number to see its original fields. **Apply recipe** enables three downloads.

| Download | Contents |
| --- | --- |
| Cleaned CSV | Original columns in order, followed by derived columns. Source record count and order are preserved. |
| Audit JSON | Original file fingerprint, exact recipe, final differences, participating operations, unit evidence for each derived cell, unresolved issues, duplicate groups, model usage and tool receipts. |
| Recipe JSON | Versioned operations, column identifiers, missing-token settings and the SHA-256 of the original file bytes. |

For replay, reopen the original CSV and select **Load recipe JSON…**. Apply and replay both run in the browser. A changed file, even with different line endings, fails the fingerprint check. An additional spreadsheet-safe CSV is available when formula-prefix cells or headers occur. The audit records every escaped position. The standard export preserves the applied strings.

## Inputs and operations

UTF-8 comma-separated CSV with headers, optional BOM, quoted commas, quotes and multiline fields. Maximum 2,000,000 bytes, 5,000 data records and 40 input columns. Empty or duplicate trimmed headers, malformed CSV, blank records and inconsistent widths stop import. Each original field remains a string, including identifiers with leading zeroes.

Recipes can trim selected columns, map exact values to a declared canonical set, or append a derived unit column. Time converts from ms/s/min to s, length between mm/cm/m, and mass between g/kg. Decimal.js uses 40-digit precision. Inputs allow up to 30 significant digits and explicit exponents from −30 through 30. Explicit suffixes take priority. For bare values, name the source explicitly in the goal, e.g. `Bare duration is ms.`, or use a unit-bearing source header. Unknown units, invalid numerics and unmapped values remain visible. Empty strings are missing. Additional missing tokens are column-specific. Duplicate groups compare all raw fields and are retained.

The browser checks the full goal before accepting a proposed default unit. Use an affirmative source declaration such as `Bare duration is ms.` or `Convert body_mass_g from g to kg.` A conflicting header, a negation, or wording outside the supported declaration and instruction forms leaves bare values unconverted. Review the displayed rule before Apply. Replay rejects a saved default whose recorded basis cannot support the named source and unit. Unresolved-item summaries are calculated from the executor's issues for both live runs and replay. The trace retains the original model arguments for inspection.

The synthetic fixture contains 16 deliberately constructed anomaly cases. Palmer Penguins contains 344 curated scientific observations by the Palmer Station LTER team. Its fixed CC0 copy declares NA in four measurement fields and sex. [Sample authors, upstream revision and fingerprints](public/samples/SOURCES.md)

## Architecture and privacy

One browser-driven agent uses four tools: `profile_dataset`, `inspect_rows`, `preview_recipe`, and `finish_plan`. The Cloudflare Worker fixes the model, system prompt and tool definitions. It calls Workers AI once per `POST /api/agent/step`. Assistant tool calls are paired with their local results using the original call IDs. A finish call must reference a validated preview. The browser uses the same deterministic executor for preview, apply and replay.

~~~mermaid
flowchart LR
    goal["CSV + cleaning goal"] --> browser["TraceClean in the browser"]
    browser -->|"Goal, metadata, limited samples and tool results"| worker["Cloudflare Worker"]
    worker <-->|"One inference per request"| glm["GLM-4.7-Flash via Workers AI"]
    worker -->|"Structured tool call"| browser
    browser --> tools["Profile, inspect, preview, finish"]
    tools --> engine["Deterministic preview, apply and replay"]
    engine --> output["Cleaned CSV, audit and recipe"]
    recipe["Original CSV + saved recipe"] --> engine
~~~

Analyze sends the goal, column metadata, statistics and limited sample values. The full file, diff and results stay in browser memory. Refresh clears the workbench. Runs allow up to six requests including one transient network retry, two previews and eight operations per recipe. Cancel ends client processing. Each request has a 60-second timeout. Free Workers AI quotas and an approximate per-IP, per-location rate limit of 12 requests per minute can limit live analysis. An imported recipe works without model quota.

## Development and deployment

Use Node 24 and npm 11. Run `npm ci`, `npm test`, `npm run lint`, `npm run build`, or `npm run dev`. Local dev starts without acquiring a remote AI session. For opt-in real local inference with an authorized free account, set `TRACECLEAN_REMOTE_AI=1` before starting Vite. The deployed Worker uses AI and MODEL_LIMIT bindings and serves the Vite static assets. Workers Builds deploys main from the connected GitHub repository. With an authorized account, `npm run deploy` builds and deploys.

The production model is `@cf/zai-org/glm-4.7-flash`. Only API routes use Worker-first routing. The app uses the Workers Free plan and default domain. Workers AI provides 10,000 free neurons per day, resetting at 00:00 UTC. Provider error 3030 occurred in recorded Penguins runs. A failed live analysis preserves the input and any previously applied result. [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

## Hackathon build and validation

The walkthrough uses deployed revision [`aeba3da`](https://github.com/TruElysia0/traceclean/commit/aeba3da6e2820d846959d8c571cdde8edacbfde6). The synthetic test passed all 16 independently expected rows. Independent validation checked that all original Palmer Penguins fields stayed unchanged, with 342 masses converted to kilograms and two missing masses left empty. A separate upload checked unknown source units, and a controlled browser regression tried an unsupported default against an explicitly negated instruction. Apply and same-file replay matched on the reviewed outputs. [Validation and receipts](docs/validation.md) · [Walkthrough and screenshots](docs/demo-script.md)

## Third-party and AI disclosure

Created during the Zyrelyx sprint with Codex assistance for code, tests, validation, submission copy and walkthrough captions. The foundation uses the official create-vite React TypeScript starter (9.3.4) and Cloudflare React Workers with Assets template (create-cloudflare 2.75.2). React/Vite/TypeScript render and type-check the workbench. Papa Parse handles CSV, Decimal.js performs decimal conversions, Zod validates contracts, and Vitest checks deterministic behavior. Upstream packages retain their licenses and versions in the lockfile. Workers AI selects tools and proposes plans at runtime. Browser code computes and records the results. The original project code is available under the [MIT License](LICENSE).
