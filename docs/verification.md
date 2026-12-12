# How to check the result

Use **November 30, 2026** for both examples. The bundled demo selects that date automatically. When switching from the demo to a real file, the app resets the date to today. Set the date again to reproduce the second example.

| File | Follow-up | Office review | Below threshold | Closed | Duplicate | Source rows |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| samples/discovered.csv | 16 | 18 | 8 | 4 | 1 | 47 |
| samples/messy.csv | 3 | 5 | 1 | 1 | 1 | 11 |

**Independent check.** The [reference CSV](expected-sample.csv) was written from the supplied data before implementation. Each record has an expected outcome, recipient when shared, age and applicable warnings or linked record. The sample test compares each ID and checks that the 16 entries reach the right manager.

- Row 34 is due at three days. Row 14 is two days old and waits.
- Row 45 is missing two fields and counts once. Rows 6 and 48 plus rows 24 and 25 are two conflicting pairs. Row 47 duplicates row 5.
- Ivan Santos appears under two managers. Only the Office Assistant application is due. Checking names alone would miss a cross-job disclosure.
- In the messy file, Sam Fox has two email identities. One is at seven days and one is at eight. Rows 8 and 9 disagree about a rejection. Both stay private.

**Independent safety check.** The engine checks that each parsed record ID occurs once, and every eligible record maps to one report under its correct manager with only the expected fields. Tests deliberately swap recipients, repeat IDs and change details under a valid ID. The count concerns the supplied file. It cannot detect applications left out of the export.

## Reproduce the checks

From the extracted app directory, run `node --test tests/weekly.test.js` with Node 22 or newer. This suite has no install step. It runs the handwritten comparison, edge cases, privacy checks and a generated 12,000-record file. See [captured output](../evidence/tests.txt).

The optional [browser check](../tests/browser.cjs) requires a developer environment with Playwright and Chrome. Run `node tests/browser.cjs` where the Playwright package is available. It opens the local file in a fresh offline profile, uses an in-memory clipboard for repeatability, forces manual copy fallback, checks downloaded attachments and measures a large input through to the visible table. It prints the temporary screenshot and download directory. See [browser output](../evidence/browser.txt). Timings depend on the machine. This measures software speed. The five-minute office workflow still needs a customer trial.

## Findings addressed during review

- The first implementation selected the first manager after recalculating a date. The page now keeps the current manager or private view selected. The browser check exercises both.
- Distinct managers can have the same sanitized attachment filename. The app appends an ordinal for collisions in a single export. Always check the name in the report.
- A new CSV clears old results before processing. The browser check replaces a valid list with an empty file to verify no previous list can be sent.
- Blank scores are allowed. A row with fewer fields than its header is held for review since a missing delimiter could have shifted the manager column.
- Code for stages and column names lives in src/policy.js. The interface reads the same settings. The test suite changes a manager header, a stage and its follow-up day without changing the engine.
