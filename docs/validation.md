# TraceClean validation

## Submission walkthrough, December 1 (UTC+8)

The public workbench reported revision `aeba3da6e2820d846959d8c571cdde8edacbfde6` in a fresh Edge context with zero initial cookies. The initial capture attempt stopped when the second synthetic request returned HTTP 502 / provider 3030 (Ray `a630b8354ae4fe19-SIN`). The finished recording captured three successful live synthetic calls, a Penguins provider 3030 (Ray `a630c05e8ce21ecc-SIN`) and a successful Penguins retry with four HTTP 200 responses. The video shows the actual error and retry. Synthetic Apply and same-file Replay made zero additional model requests. The downloaded and replayed CSVs were byte-identical, and their audit details agreed on diffs, issues, derived provenance, duplicate groups, metrics and recipe. The three screenshots are from the same production capture. [Capture receipt and screenshots](media)

## Independent review corrections, December 1 (UTC+8)

The independent reviewer reproduced two errors on `a904008`. A negated statement about milliseconds authorized a bare duration conversion. The final model message also described unmapped and missing cells incorrectly. The corrected application revision is `55c791ebdb8d66e33c1b54b003b8d15ffdf80366`. The earlier observations and downloads remain available in the [pre-review evidence snapshot](https://github.com/TruElysia0/traceclean/tree/a904008/docs/evidence).

The browser now checks whole affirmative declarations, their source-column identity, and agreement between recognized source units. Ambiguous instructions clear the proposed default before computing or identifying the preview. A saved default must also carry compatible evidence when executed. Review and audit summaries come from the deterministic result, including the same issue facts after replay. Original model arguments remain in the tool trace.

**Controlled production regression.** An anonymous Edge context opened the real application and intercepted only the model endpoint. The fixture proposed ms with an empty basis for the reviewer's exact negated goal, then supplied the browser's preview ID alongside deliberately inaccurate model prose. The cleaned CSV contained `1500,` and `2 s,2`. The first result was classified as unspecified_unit, the recipe contained a null default and empty basis, and the audit omitted the fabricated issue from its execution summary. Apply and same-file replay matched. This check used zero provider inference. On the first attempt the automation timed out waiting for the file input before submitting a goal. An independent reload returned HTTP 200 for HTML, CSS and JavaScript, and the subsequent controlled run passed.

**Real GLM observations on the corrected build.**

| Default input | Completed / attempted runs | Observations |
| --- | --- | --- |
| Synthetic log | 3 / 3 | All nine requests returned HTTP 200. Each run produced the same preview ID, 15 modified cells and 11 generated values. Every exported ID, status and duration matched the independent 16-row golden. No provider 3030 occurred in these three runs. |
| Palmer Penguins | 1 / 3 | The first two runs reached profile_dataset, then returned HTTP 502 / provider 3030 on request two. The failing Ray IDs were `a6309e44df1bd8c4-SIN` and `a630a1b05c7b1355-SIN`. The third run completed in four HTTP 200 calls. The 344 source rows and all derived masses matched independent checks, with 342 values generated and two left missing. The first record retained `body_mass_g` as evidence for 3750 g → 3.75 kg. |
| Ordinary unspecified source | 1 / 1 | Three HTTP 200 calls. Bare 1500 remained unresolved and explicit 2 s yielded 2. |

All five completed live runs applied and replayed without another outbound model request. The live downloads and replays agreed on CSV bytes, diffs, issues, derived provenance, duplicate groups, metrics, recipe and execution.unresolved. On the synthetic review screen the issue list matched the downloaded audit verbatim. Unmapped success values were pending at record 8 and ? at record 11. Missing values were note at record 4, duration at record 7 and success at record 12. The prior real Penguins recipe also replayed on the corrected build with 2,752 unchanged source fields, 19 original missing cells and zero model requests.

Four local Vitest tests passed, including the independent golden, CSV boundaries, replay equivalence and the new negated/conditional/conflicting/cross-column unit cases. Lint and the production build passed. The public API can still return provider 3030. See the [round-two receipts and per-turn results](evidence/round2-regression.json) and [downloaded files](evidence).

## Phase 1 and 2 implementation checks

On December 1, the deterministic synthetic golden matched all 16 expected duration and success values, 15 final changed source cells, 11 generated values, five unfilled derived cells, three original missing cells and one raw duplicate group with two members. The large duration converted to `9007199254740.993` seconds. Tests independently cover immutable raw records, identical preview/apply/reimported-recipe results, a mismatched original hash, quoted multiline UTF-8, leading zeros, negative values, safe export positions, malformed headers/widths and input limits. Run `npm test`.

The first anonymous production agent request failed with HTTP 502. Subsequent attempts showed GLM generating unsupported operations, invalid mappings or insufficient source-unit evidence. One provider schema returned error 3030. The browser rejected incomplete runs. The [synthetic evidence folder](evidence/synthetic) preserves the initial failed attempts. The Worker now supplies compact tool signatures and the browser validates the ordered recipe.

At commit `74d1c39` a fresh Edge context loaded the fixed synthetic input from the public site, ran the live model, applied the preview and downloaded all three files. Three model requests returned HTTP 200, with Ray IDs `a6305eb87c3a7373-SIN`, `a6305ec31dba7373-SIN`, and `a6305ee0cbf77373-SIN`. The calls were profile_dataset (1,082 tokens), preview_recipe (1,789), and finish_plan (2,435). The result met the independent golden counts. Apply added zero model requests.

The pinned upstream Penguins file has 344 data records, 333 complete records, and 19 missing fields when the documented NA tokens are counted. The source, license, revision and input SHA-256 for both samples are in [sample provenance](../public/samples/SOURCES.md).

### Public workbench and same-file replay

Fresh Edge contexts with zero initial cookies opened the public Worker on December 1. Each run selected a bundled file or uploaded a small CSV, ran live GLM inference, applied the reviewed recipe and downloaded its cleaned CSV, recipe and audit. After refreshing, the browser selected the original bytes and imported the downloaded recipe. All three replays reproduced the cleaned CSV byte for byte, the complete diffs, issues, per-cell provenance, duplicate groups, metrics and exact recipe. Network listeners counted zero additional model requests during Apply and Replay.

| Input | Verified application commit | Real requests | Prompt / completion tokens | Sum of request times | Observed output |
| --- | --- | ---: | ---: | ---: | --- |
| [Synthetic log](evidence/synthetic) | `913c286` | 3 | 4,709 / 297 | 20.709 s | All 16 exported status values, IDs and converted durations matched the independent golden. |
| [Palmer Penguins](evidence/penguins) | `88ec177` | 4 | 6,966 / 297 | 17.216 s | All 344 original rows and eight fields matched the source. An independent g÷1000 check matched every derived field. 342 values were generated, two were missing, and the first mass was 3.75 kg. |
| [Unspecified source unit](evidence/unspecified) | `913c286` | 3 | 2,845 / 240 | 6.774 s | For the uploaded duration column, bare 1500 produced an empty result with unspecified_unit. The explicit 2 s produced 2. |

Each evidence directory contains the actual three downloads and a browser receipt with revision, served asset, HTTP status and Cloudflare Ray IDs. The per-turn trace records the model's actual tool selection and timing. The Penguins default goal was clarified between these two application revisions. Its earlier runs include a rejected invented operation, a finish request for an unknown preview and a provider 3030 error. The Worker now offers finish only for a current valid preview and restricts the available tools after the preview budget is spent. The browser independently verifies the returned preview ID. Successful examples do not guarantee a valid plan for every instruction.

The [production boundary checks](evidence/browser-boundaries.json) recorded the visible rejection of a duplicate header at column 2, a wrong-width first record, and a recipe applied to a one-byte-altered original. Canceling one dispatched live request preserved the original table and a prior local export and exposed no new Apply action. The test did not deliberately exhaust the account's daily free quota or force a provider timeout. The earlier production 429 and recovery are recorded below.

The optional live check uses Playwright and Edge. From the repository run `node tests/live-check.mjs synthetic docs/evidence --replay`, replacing synthetic with penguins or unspecified as needed. Set PLAYWRIGHT_MODULE to an installed Playwright module path if it is outside this project. This command calls the free production model and replaces the selected output directory's successful evidence files. Pass another output directory to keep a new run separately.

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

## Passing live receipt

Commit `71650a5` requested `response_format: {"type":"json_object"}` for the final turn. The production dashboard showed version `d4b57b4e` as Ready. A new Edge browser context opened the public page with zero cookies and ran **Run model check**. Both API requests returned HTTP 200. The model in use is `@cf/zai-org/glm-4.7-flash`, via the Worker AI binding, with thinking disabled and non-streaming, serial calls. The free alternative was not needed.

| Turn | Observed response | Prompt / completion / total tokens |
| --- | --- | --- |
| Request | `choices[0].message.tool_calls[0]` held function `profile_table`, string arguments `"{}"`, ID `chatcmpl-tool-a1bcd7ca4023c204`. Finish reason `tool_calls`, response ID `chatcmpl-98dbf820078e9951`. | 198 / 15 / 213 |
| Return | Browser counted 8 rows and 3 empty cells. Its linked tool message used that same call ID. The final `choices[0].message.content` parsed to `{"rows":8,"emptyCells":3}`, matching the visible table. Finish reason `stop`, response ID `chatcmpl-b0595a016bfce80b`. | 227 / 18 / 245 |

Cloudflare Ray IDs were `a6302cc4baca5cd7-SIN` and `a6302ccaef815cd7-SIN`. On the public page, **View tool call and usage** shows the safe receipt for each successful run. Refreshing creates a new local sample.

## Live rate-limit binding

`MODEL_LIMIT` uses 12 requests per client IP per 60 seconds per Cloudflare location. Both model turns call the binding before model execution. A bounded probe sent invalid JSON-shaped requests (`{}`) to the production endpoint so the test would count requests without spending inference quota. An initial burst of 18 reached input validation and returned 400. A following same-connection burst saw 13 validation responses, then HTTP 429 with `Retry-After: 60` at 14:50:54, Ray `a63028fecbadf75b-SIN`. At 14:54:27 the same probe reached input validation again (HTTP 400, Ray `a6302e334fb73e5b-SIN`). These observations reflect Cloudflare's approximate per-location limiter.
