# Phase 0 verification

All dates below use Beijing time (UTC+8).

## Sprint and accounts

Devpost lists the submission window as December 1–7, 2026, with both endpoints at 10:30 India Standard Time. That gives December 1 at 13:00 through December 7 at 13:00 in Beijing. The first project creation command ran after the December 1 13:00 time check. The participant reported successful Devpost registration. Personal eligibility and acceptance of the terms remain the participant's responsibility. [Schedule](https://zyrelyx-global-ai-hackathon.devpost.com/details/dates) · [Rules](https://zyrelyx-global-ai-hackathon.devpost.com/rules)

On November 30, the signed-in Cloudflare dashboard showed Workers Free as the current plan at $0. The displayed Workers AI allocation was 10,000 Neurons per day. The project uses the provider's default domain. [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

## Repository and local build

The public repository is [TruElysia0/traceclean](https://github.com/TruElysia0/traceclean). Its first commit is `446063c`. It has its own Git history. Cloudflare's initializer failed while dispatching create-vite on Windows. The project used the same official create-vite React TypeScript starter directly and applied Cloudflare's React Workers with Assets template from the C3 package.

`npm run build` produced a Worker bundle and static client assets. A fresh Edge context with zero cookies opened the local page (HTTP 200) and rendered four sample rows with two empty cells. Local Wrangler rejected malformed input (HTTP 400) and an oversized body (HTTP 413). Local binding presence is only a configuration check. A separate unauthenticated request fetched the public repository README (HTTP 200).

## Live deployment and first model attempt

Cloudflare Workers Builds deployed commit `a06dfb9` from the connected GitHub repository. Build `288beb89` ran `npm run build` and `npx wrangler deploy`. The participant authorized the Cloudflare GitHub App for this repository only. Local Wrangler OAuth had timed out. The [public Worker](https://traceclean.yaopenghan01.workers.dev/) served the app in a fresh Edge context with zero cookies. Its `/api/health` returned HTTP 200 with AI and rate-limit bindings present.

In the first live run the browser counted 5 rows and 2 empty cells. GLM requested `profile_table` with arguments `"{}"` and call ID `chatcmpl-tool-97b403e3fb5e3ad7`. The next request linked the browser result to that ID. GLM stopped after the second response, but the Worker rejected the content as invalid JSON (HTTP 502). Input/output token usage was 198/15 and 227/22. This attempt did not pass the model receipt check.
