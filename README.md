# TraceClean

TraceClean checks CSV data in the browser. This first deployment verifies a two-turn Workers AI tool call using a small local sample. Open the page and select **Run model check**. Expand the receipt to inspect the requested tool, linked result and token usage.

## Development

Use Node 24 and npm. Run `npm ci`, then `npm run dev`. Run `npm run build` to type-check the app and Worker and produce deployable assets. An authorized Cloudflare Workers Free account with Workers AI is required for the live check. Deploy with `npm run deploy`.

The Worker serves `GET /api/health` and `POST /api/probe`. The first turn asks the model for a table profile. The browser counts rows and empty cells using Papa Parse, then sends the summary with the model's tool-call ID. A successful response requires the model to return the same counts. Both turns share a per-client limit of 12 requests per minute per Cloudflare location.

## Third-party components

The project uses the official Vite React TypeScript starter (create-vite 9.3.4) and the React Workers with Assets template from Cloudflare (create-cloudflare 2.75.2). Dependencies include React, Vite, TypeScript, Cloudflare's Vite plugin and Wrangler, Zod, Papa Parse and Decimal.js. Dependency versions are pinned in the npm lockfile. The application-specific UI and verification logic were developed during the sprint with Codex assistance.
