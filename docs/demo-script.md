# TraceClean technical walkthrough

The video uses the public workbench at revision [`aeba3da`](https://github.com/TruElysia0/traceclean/commit/aeba3da6e2820d846959d8c571cdde8edacbfde6), with English captions. The two longer Penguins waits are shortened and marked on screen. The recording shows the provider error and the subsequent successful retry.

| Segment | Screen and caption focus |
| --- | --- |
| Opening | Open the public workbench and load the synthetic fixture. Show the 16-record overview and the goal defining the mappings and units. |
| Live agent | Run Analyze with AI. Open the live agent trace and inspect the preview tool arguments. Point out the validated preview ID. |
| Review | Show source-cell edits, unit evidence, unresolved status values, and a derived duration. |
| Apply and export | Apply the recipe and download all three outputs. Show where the audit and recipe are available. |
| Replay | Reload the original bytes, import the exported recipe, and show the locally replayed result. The recording check compares the CSV bytes and audited result and counts model requests. |
| Scientific sample | Run Analyze with AI on Palmer Penguins. Show 344 records, 342 derived masses, and the first record's original grams and derived kilograms. |
| Architecture and links | Explain the four tools, the Worker and the shared browser executor. Display the site and public source repository. |

The capture receipt records the actual public revision, model and HTTP responses. [Capture receipt](media/capture-receipt.json) · [Independent validation](validation.md)
