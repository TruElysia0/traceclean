# TraceClean · Zyrelyx Devpost submission

## Project fields

| Field | Value |
| --- | --- |
| Project name | TraceClean |
| Tagline | Clean experimental CSVs with natural language, review every change, and replay the same recipe without AI. |
| Try it out | https://traceclean.yaopenghan01.workers.dev/ |
| Repository | https://github.com/TruElysia0/traceclean |
| Demonstrated revision | https://github.com/TruElysia0/traceclean/commit/aeba3da6e2820d846959d8c571cdde8edacbfde6 |
| Built with | React, Vite, TypeScript, Papa Parse, Decimal.js, Zod, Cloudflare Workers, Cloudflare Static Assets, Workers AI, GLM-4.7-Flash |
| Thumbnail and gallery | [Synthetic preview](media/01-synthetic-preview.png), [change evidence](media/02-change-evidence.png), [Palmer Penguins conversion](media/03-penguins-conversion.png) |

## Project story

### Inspiration

Small experimental spreadsheets accumulate mixed units, irregular status labels, and missing values. A collaborator receiving a cleaned file needs to know which values changed, where they came from, and which cases still need judgment.

### What it does

TraceClean turns a natural-language goal into a reviewable recipe for UTF-8 CSV files. Load the synthetic experiment log, the credited Palmer Penguins dataset, or your own small file. Inspect the proposed operations, before-and-after cells, unit evidence, and unresolved records. Apply the recipe only once you have reviewed it. Download the cleaned CSV, a structured audit, and a versioned recipe. Reopen the same source file and import that recipe to reproduce the result without another model call.

### How we built it

One GLM-4.7-Flash agent selects from four tools. `profile_dataset` summarizes the data, `inspect_rows` returns a limited sample, `preview_recipe` runs the proposed operations locally, and `finish_plan` confirms a validated preview. A Cloudflare Worker fixes the prompt, model and tool contract. The React workbench parses with Papa Parse, checks the recipe with Zod, and converts units with Decimal.js. One browser executor powers Preview, Apply and same-file Replay. The recipe carries the SHA-256 of the original bytes. The raw file stays in the browser, while the goal, metadata, and limited tool results go to the model.

### Challenges we ran into

Millisecond conversion must preserve decimal precision and respect the named source field. An unknown value remains unresolved. A bare number gets a default unit only when the browser can verify its evidence. Independent review caught a negated instruction that authorized a conversion and a model summary that misstated issues. The corrected executor checks the full declaration and computes its own issue summary.

### What we verified

The synthetic fixture matched independent expectations for all 16 rows, with 15 source-cell edits and 11 generated durations. Palmer Penguins retained every original field across 344 records and generated 342 kilogram values. An ordinary upload left a bare `1500` unresolved and converted `2 s` to `2`. A separate controlled browser case exercised a deliberately incorrect default-unit proposal. In the completed live checks, Apply and Replay issued zero additional model requests. Replayed CSVs matched byte for byte. Earlier live runs exposed intermittent provider error 3030. The free deployment remains subject to provider quota and per-IP rate limits.

### What we learned

Natural-language planning and deterministic execution have different failure modes. Keeping each tool receipt, pinning the chosen preview, and exporting the unresolved cases makes the final CSV easier to check and reproduce.

### What's next

More format-aware ingestion and richer review of candidate mappings would extend the workbench beyond its current small CSV scope.

### AI and third-party disclosure

TraceClean was created during the Zyrelyx sprint. Codex assisted with implementation, testing, documentation, submission copy, and the English walkthrough captions. The demo records the actual workbench and live tool calls. At runtime, Workers AI serves GLM-4.7-Flash for tool choice and recipe planning. The project credits the official Vite React/TypeScript starter and Cloudflare Workers with Assets template. The synthetic log is an authored test fixture. Palmer Penguins is a pinned CC0 copy credited to its original scientific contributors. [Implementation and dependency credits](../README.md) · [Dataset provenance](../public/samples/SOURCES.md)

## Event form and final confirmation

Use the [event dashboard](https://zyrelyx-global-ai-hackathon.devpost.com/) to open the event-specific submission form after signing in. Devpost documents YouTube and Vimeo embeds for hackathon submissions. Upload the captioned MP4 to a supported host with public or unlisted visibility, then open the watch link while signed out. [Devpost video guidance](https://help.devpost.com/article/85-uploading-a-demo-video)

The participant reviews eligibility, team details, declarations and final submission. The event deadline is **December 7, 2026 at 13:00 Beijing time**. After the participant confirms, capture the event-specific status, visible submission time or a timestamped observation, project URL, video URL, and deployed revision. Check the site, video, source and gallery from a fresh browser context. [Event schedule](https://zyrelyx-global-ai-hackathon.devpost.com/details/dates)
