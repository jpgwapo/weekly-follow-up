// The only input is one reconciled manager report. Never embed a serialized report
// or ledger here, even in a hidden attribute or a comment.
(function (root) {
  'use strict';

  function clean(value) {
    // Keep each field on one line in pasted email. Drop directional overrides.
    return String(value)
      .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/[\s\x00-\x1f\x7f-\x9f]+/g, ' ')
      .trim();
  }

  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function escape(value) {
    return clean(value).replace(/[&<>"']/g, (c) => entities[c]);
  }

  function filename({ manager }, date) {
    const slug = clean(manager)
      .normalize('NFC')
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '');
    const label = Array.from(slug).slice(0, 40).join('') || 'Manager';
    const day = String(date).replace(/[^0-9-]/g, '');
    return `Follow-up-${label}-${day}.html`;
  }

  function summary(count) {
    if (!count) return 'No applications flagged for follow-up in this export.';
    return count === 1 ? '1 application to review' : `${count} applications to review`;
  }

  const reminder =
    'Please check recent activity before contacting anyone. The export does not show calls or messages.';

  function text({ manager, entries }, date) {
    const lines = [
      `Hi ${clean(manager)},`,
      '',
      `Candidate follow-up for ${clean(date)}`,
      summary(entries.length)
    ];
    if (entries.length) lines.push(reminder);
    for (const { id, name, job, status, days, reason, action } of entries) {
      lines.push(
        '',
        `${clean(name)} — ${clean(job)} (row ${clean(id)})`,
        `${clean(status)} · ${clean(days)} ${days === 1 ? 'day' : 'days'} in status`,
        clean(reason),
        clean(action)
      );
    }
    lines.push('', 'Please keep this list private.');
    return lines.join('\n');
  }

  function row({ id, name, job, status, days, reason, action }) {
    return `<tr>
<th scope="row"><bdi>${escape(name)}</bdi><span>${escape(job)}</span><small>Row ${escape(id)}</small></th>
<td>${escape(status)}<span>${escape(reason)}</span></td>
<td class="age">${escape(days)} ${days === 1 ? 'day' : 'days'}</td>
<td>${escape(action)}</td>
</tr>`;
  }

  function html({ manager, entries }, date) {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Candidate follow-up for ${escape(manager)} · ${escape(date)}</title>
<style>
* { box-sizing: border-box }
body { margin: auto; padding: 4vw; max-width: 1100px; color: #133831; font: 15px/1.5 system-ui, sans-serif; overflow-wrap: anywhere }
header { border-top: 4px solid #007568; padding-top: 16px }
.meta { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; color: #00685c; font-size: 13px; font-weight: 650 }
h1 { font-size: clamp(26px, 4vw, 38px); line-height: 1.14; margin: 16px 0 8px; letter-spacing: -.03em }
p { margin: 0 }
section { margin: 24px 0; overflow-x: auto }
table { border-collapse: collapse; width: 100%; min-width: 620px; table-layout: fixed }
caption { text-align: left; padding-bottom: 12px; font-weight: 650; font-size: 18px }
th, td { padding: 14px 10px; text-align: left; vertical-align: top; border-bottom: 1px solid #d4e2de }
thead th { font-size: 13px; background: #edf6f2; border-bottom-color: #86aba1 }
thead th:nth-child(1) { width: 23% }
thead th:nth-child(2) { width: 27% }
thead th:nth-child(3) { width: 14% }
.age { color: #00685c; font-weight: 700; font-variant-numeric: tabular-nums }
span, small { display: block; color: #47625d; font-weight: 400 }
small, footer { font-size: 12px }
footer { padding-top: 10px }
@media screen and (max-width: 690px) {
 table { min-width: 0 }
 thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%) }
 table, caption, tbody, tr, th, td { display: block }
 tr { padding: 14px 0; border-top: 1px solid #86aba1 }
 th, td { border: 0; padding: 0 }
 th { padding-bottom: 8px }
 small { font-weight: 500 }
 td:last-child { padding-top: 8px }
 td:last-child::before { content: 'Next action'; display: block; font-size: 13px; font-weight: 700 }
 .age::after { content: ' in status' }
}
@page { margin: 14mm }
@media print {
 body { padding: 0; max-width: none; font-size: 10pt }
 h1 { font-size: 19pt }
 section { overflow: visible; margin: 12pt 0 }
 table { min-width: 0 }
 th, td { padding: 5pt }
 thead th, small, footer { font-size: 9pt }
 tr { break-inside: avoid }
}
</style>
</head>
<body>
<header>
<div class="meta"><div>Private · For <bdi>${escape(manager)}</bdi></div><time>${escape(date)}</time></div>
<h1>Candidate follow-up</h1>
${entries.length ? `<p>${escape(reminder)}</p>` : ''}
</header>
<section aria-label="Follow-up list" tabindex="0">
${
  entries.length
    ? `<table>
<caption>${summary(entries.length)}</caption>
<thead><tr><th scope="col">Candidate and job</th><th scope="col">Status and reason</th><th scope="col">Time in status</th><th scope="col">Next action</th></tr></thead>
<tbody>${entries.map(row).join('\n')}</tbody>
</table>`
    : `<p>${summary(0)}</p>`
}
</section>
<footer>For <bdi>${escape(manager)}</bdi> only. Please keep this list private.${entries.length ? ' Row numbers refer to the original export.' : ''}</footer>
</body>
</html>`;
  }

  const writer = { html, text, filename };
  if (typeof module !== 'undefined' && module.exports) module.exports = writer;
  else root.ReportWriter = writer;
})(globalThis);
