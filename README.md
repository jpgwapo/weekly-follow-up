# Weekly follow-up

Turn a Discovered export into a separate email list for each hiring manager. Nothing is uploaded or sent automatically.

## Try it in a minute

1. Extract the ZIP. Keep the folders together.
2. Open **index.html** in Chrome. You can disconnect from the internet. No installation or account is needed.
3. Click **Try sample**. The example uses Monday, November 30, 2026. Dana Wu should have 12 follow-ups and Mike Torres should have 4. Choose either name to see the list.
4. Click **Clear** to leave the sample and reset the date to today.

If the page has no styling or the buttons do nothing, extract the entire ZIP again. Opening just the HTML file inside the archive can leave required files behind.

## On Monday

1. From Discovered, export a CSV covering **all active applications**, including earlier weeks. An export limited to new applicants last week can miss the longest waits.
2. Check **Report date** and click **Choose CSV**. Select your export. Changing the date recalculates all lists.
3. Check **Office review** first. Use the row numbers to find missing dates, unassigned jobs or conflicting records. Correct them in Discovered where possible, then export again and click **Change CSV**. In the supplied sample, all ten Electrician rows need an owner.
4. Under **Manager lists**, select one manager. Check the name and the list. Click **Copy list** and paste into a new email to that manager. If the browser blocks copying, use the manual copy box. Alternatively, click **Download HTML** to attach a readable file that opens in a browser. Both options include all pages of that manager’s list.
5. Verify the recipient before sending. Repeat for each manager. **Clear** removes the current results from the page. Copies in email, the clipboard and downloaded files remain under your control.

Only share a manager’s copied list or downloaded attachment. Keep the app screen, original CSV, Office review and All records private. Two managers with the same name cannot be separated by this export. Give them distinct labels before loading it.

## What counts as stuck?

- **Day 3** of Assessment Completed or Interview Requested. Check whether someone already called or an interview was booked.
- **Day 8** of New candidate, Send Assessment, Interview Scheduled or Offer Sent. Check the next step, including scheduled dates or offer deadlines.
- **Rejected** applications never appear on a follow-up list.

The day the status changed is day zero. Weekends count. “In status” shows total elapsed days. These are reminders to check activity. The export does not show calls, actual appointments or contact history. A score never determines who appears.

## Check your file

Use a UTF-8, comma-separated CSV. Include **Candidate Name, Email, Job Title, Hiring Manager, Status, Status Date** in any order. Assessment Score is optional. Extra columns are ignored and identified. Use 2026-11-12, 12 Nov 2026 or 11/12/2026 for November 12. Slash dates are month-first.

| What you see | What to do |
| --- | --- |
| Empty file or headings only | Choose an export with application rows. |
| Missing or repeated column, broken quotes or too many fields | Re-export as CSV. Check the indicated column or record. The app clears old lists if it cannot read a replacement file. |
| Office review | Fix missing fields, short rows, unknown statuses, invalid dates or conflicting versions. Unknown ages are never counted as zero. |
| Duplicate | Check All records to find the retained row. Matching name, email, job, manager, status and date count once after formatting differences are removed. |
| No follow-ups due | Check Office review for applications that could not be classified. |

The same email on two jobs stays separate. Different emails under the same name stay separate and have distinct row references. Conflicting versions for one email and job are held for review, even when one says Rejected. With no application ID, the app cannot tell a reopened application from a repeat submission. Row numbers count CSV records with the header as row 1. A quoted field may span multiple text lines.

## For reviewers

- [Definition of done and open customer questions](docs/definition-of-done.md)
- [Architecture and pre-build plan](docs/implementation-plan.md)
- [Verification guide](docs/verification.md) and [handwritten reference](docs/expected-sample.csv)
- [Next steps and reuse](docs/next-steps.md)
- [Start screen](evidence/start.png), [manager view](evidence/manager.png) and [messy CSV](evidence/messy.png)

Only the offline app, bundled scripts and local artwork are required to run. The CSV reader is [Papa Parse 5.5.3](https://www.npmjs.com/package/papaparse/v/5.5.3), bundled with its [MIT license](vendor/LICENSE-PapaParse). The distributed package checksum was checked against npm metadata. No runtime package downloads are needed.
