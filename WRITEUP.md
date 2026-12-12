# What counts as done

Written before implementation, after inspecting the supplied export.

On Monday, the office manager can open a CSV and copy one private, oldest-first email per hiring manager in under ten minutes. Each application appears at most once per job with a reason, calendar days in its current status and a specific next step. Every input row must be accounted for, including duplicates and anything the office needs to check.

## First-pass rules to confirm with the customer

Use the report date minus Status Date, with the day of the change counted as day zero. Check every application in the file. Ask for all open applications each week, since a file limited to new applicants will miss older cases.

- **Assessment Completed, 2 days or more.** Acknowledge a candidate's effort promptly. Check for a call and call if needed.
- **Interview Requested, 3 days or more.** Give the candidate time to book. Check the calendar, then offer times if nothing is booked.
- **Any other known open status, more than 7 days.** Check what is holding it up, including interviews already scheduled and outstanding offers. Give one specific reminder even when more than one rule fits.
- **Closed applications** such as Rejected, Hired and Withdrawn get no reminder. Send unfamiliar stages to the office for review.

The status is a clue. The sample has no call log or appointment date. A score cannot establish that a call happened, so it plays no part in these rules. The first two thresholds are working assumptions in calendar days.

Match email and job together, ignoring case and surrounding spaces. Use the most recent reliable status date and count identical repeats once. Hold conflicts, missing identifiers, unknown ages and unassigned work for the office. Never infer ownership from the job title.

## Questions for the office manager

1. Can the Monday export include everyone still open, even if they applied a month ago? Is Status Date the day of the last stage change?
2. Where do you record calls, interview bookings and cancellations? Does Interview Requested mean an invitation actually went out?
3. Would a Friday assessment need attention on Monday? Which delays, holidays and time zone should we use?
4. Which stages close or pause a case? Who handles unassigned applications and planned interviews far in the future?
5. Can you supply application IDs, job IDs and verified manager addresses? How should we handle someone reapplying to the same role?


# What I would build next

The first change I would ask for is a saved export of every open application. Someone who applied two Mondays ago can disappear from a report of last week’s applicants while still waiting for a call. I would sit down with the office manager for one Monday run and compare the drafts with her usual lists. We would record missed follow-ups, unnecessary reminders and the minutes she spends checking exceptions.

The sample gives us a good place to start. All ten rows without a manager are for Electrician. I would ask who covers that job and whether ownership changes by branch. A verified assignment in Discovered would save more time than having someone look up those ten records every week.

Next I would bring in the last call and the actual appointment date. A booked interview next Friday should stay off the reminder list today. Once the office trusts the results, I would schedule the Monday import, create drafts addressed through a verified directory and keep a review step before sending. A failed or unexpectedly empty export should alert the office.

## Across 200 customers

I would share the file checks, date handling, duplicate detection, row history, private drafts and tests. Each customer would supply a small set of settings for column names, stage meanings, waiting periods, working days and who owns unassigned cases. Before enabling a new company, I would replay a fictional export with its manager and agree on the expected lists. Application and manager IDs would let us handle repeat applications and people with the same name reliably.

