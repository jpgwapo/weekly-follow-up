# Architecture and implementation plan

Written before coding. See the [business rules](definition-of-done.md) and [independent expected results](expected-sample.csv).

## Decision

Ship an offline HTML app in a folder with relative, classic scripts. Open index.html after extracting the ZIP. JavaScript runs locally without a server, install, account, API keys or database. A bundled CSV library handles quoting and embedded newlines. Node's built-in test runner is for contributors only. A Python GUI would add a runtime or packaging step. A hosted service would transfer applicant records and add access controls the weekly workflow can avoid.

The office manager chooses a CSV and report date, checks the totals and review queue, then downloads a static HTML attachment or copies a manager's list into email. Keep exceptions private. No automatic sending or retained history. A single manager name must refer to one person in this export. Where that assumption fails, require a unique owner field before using these lists.

## Division of work

1. The lead fixes a manual sample baseline, builds the local interface, bundles the parser and integrates all parts.
2. In parallel, one developer builds the rules, import and reconciliation, another builds isolated manager reports, and an independent tester derives fixtures and tests from this document and the business rules.
3. The lead checks the full source, runs fresh browser tests, inspects downloaded files, investigates failures and reruns tests after corrections.
4. Write the README, short reuse note and evidence. Verify the extracted ZIP offline. Keep raw agent logs separate from distributed software. Check for actual export support and flag anything unavailable.

## Interfaces

Each script exposes a browser global and the same object via CommonJS for Node. No build. All methods are synchronous.

- src/engine.js exposes FollowUp with config, analyze(csvText, 'YYYY-MM-DD', configOverride = config) and reconcile(rows, reports, sourceCount). Papa Parse is window.Papa or require('../vendor/papaparse.min.js'). Throw a readable Error for structural input errors and failed reconciliation. Empty input gets a helpful error. Header-only is valid. Accept a UTF-8 BOM. Require Candidate Name, Email, Job Title, Hiring Manager, Status, Status Date. Score and other extra columns cannot influence follow-up. Return {rows, reports, warnings} where warnings is an array of strings.
- rows is the private ledger in source order. Each row has {id, name, job, manager, status, date, days, disposition, issues, related, reason, action}. id counts CSV records starting at 2 for the first data record, including quoted multiline records as one. date is the original date text. days is an integer or null. issues is an array of codes including missing_manager, missing_date, conflict. related is an array of linked source IDs. Dispositions are follow_up, below_threshold, review, duplicate, closed.
- reports is an array of {manager, entries}, including known managers with zero entries. Each entry has {id, name, job, status, days, reason, action} only. Sort by age descending then name. Reconcile requires a complete unique set of source IDs and an exact one-to-one match between follow_up rows and report entries under the right manager. Reject any mismatch before sharing.
- src/reports.js exposes ReportWriter with html(report, reportDate), text(report, reportDate) and filename(report, reportDate), each returning a string. Only one prefiltered report is passed. Include source row references to distinguish identical names. No scripts or remote resources in attachments. Render plain text safely.
- src/app.js owns file selection, date, state, manager preview, downloads, copying and a private review view. Clear old output immediately when input changes. Keep processing in memory. Show warnings and limit large on-screen lists through paging.

## Acceptance and release checks

- Run the supplied sample for 2026-11-30. Match all 47 source IDs against the handwritten reference including age, disposition and recipient. The source digest is 2979749304a2b496d97b8d29f465f7c60d8818a4cd82e7e2b51e553189914151 (SHA-256). Expected counts are 12 Dana, 4 Mike, 18 review, 8 below threshold, 4 rejected and 1 duplicate. The 18 review rows include two conflicting pairs. Row 45 has two warnings and counts once.
- Check ages 2/3 and 7/8, month-first slash dates, English abbreviated months, ISO, invalid dates, leap years and future dates. Count calendar days across daylight saving changes.
- Test empty and header-only files, missing or ambiguous headers, reordered and additional columns, malformed CSV, Unicode, quotes, embedded newlines, incomplete rows, unknown stages, identical names, multi-role applicants, conflicts including Rejected and shuffled rows.
- Corrupt the ledger and report routing deliberately. Reject missing, repeated or misassigned IDs. Inspect entire HTML and text exports for unrelated applications, private fields and active markup. Test a switch to an invalid input after a good one.
- Time 10,000+ synthetic records against the ten-second target. Check the weekly workflow from a fresh unzip with the network disabled. Capture actual results and any limitations. A fixture is an expectation, never evidence that a test passed.
