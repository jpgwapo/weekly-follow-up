// Run with node --test. Expected outcomes come from the written rules and the
// manually annotated sample, never from a second call to the processing engine.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { analyze, reconcile, config } = require('../src/engine');
const writer = require('../src/reports');

const monday = '2026-11-30';
const header = 'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date';
const record = 'Ari,ari@example.com,Plumber,North,Assessment Completed,2026-11-27';
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const sample = read('samples/discovered.csv');
const run = (...lines) => analyze([header, ...lines].join('\n'), monday);
const entries = (result) => result.reports.flatMap((report) => report.entries);

test('sample matches the independent ledger for all 47 source records', () => {
  const expected = read('docs/expected-sample.csv').trim().split(/\r?\n/).slice(1);
  const { rows, reports } = analyze(sample, monday);
  assert.equal(rows.length, 47);
  assert.equal(expected.length, 47);
  const recipients = new Map();
  for (const { manager, entries } of reports) {
    for (const { id } of entries) {
      assert.ok(!recipients.has(id), 'Repeated report entry ' + id);
      recipients.set(id, manager);
    }
  }
  assert.equal(recipients.size, 16);
  expected.forEach((line, i) => {
    // The reference CSV contains only plain codes, names and numbers.
    const [id, outcome, owner, age, flags, related] = line.split(',');
    const row = rows[i];
    assert.equal(+id, i + 2);
    assert.deepEqual(
      [row.id, row.disposition, recipients.get(+id) || '', row.days],
      [+id, outcome, owner, age === '' ? null : +age],
      'Record ' + id
    );
    for (const flag of flags.split('|').filter(Boolean)) {
      assert.ok(row.issues.includes(flag), 'Record ' + id + ' should show ' + flag);
    }
    if (related) assert.ok(row.related.includes(+related), 'Broken reference on ' + id);
  });
});

test('reversing the sample preserves actionable content and routing', () => {
  const [head, ...data] = sample.trimEnd().split(/\r?\n/);
  const reversed = [head, ...data.reverse()].join('\n');
  function content(csv) {
    return analyze(csv, monday)
      .reports.flatMap((report) =>
        report.entries.map(({ id, ...entry }) => JSON.stringify([report.manager, entry]))
      )
      .sort();
  }
  assert.deepEqual(content(reversed), content(sample));
});

test('both priority stages trigger at day 3 and all other open stages at day 8', () => {
  for (const [statuses, before, due] of [
    [['Assessment Completed', 'Interview Requested'], '2026-11-28', '2026-11-27'],
    [
      ['New candidate', 'Send Assessment', 'Interview Scheduled', 'Offer Sent'],
      '2026-11-23',
      '2026-11-22'
    ]
  ]) {
    for (const status of statuses) {
      const line = (date) => ['Jo', 'jo@example.org', 'HVAC', 'West', status, date].join(',');
      assert.equal(run(line(before)).rows[0].disposition, 'below_threshold', status);
      for (const date of [due, '2026-01-01']) {
        const hits = entries(run(line(date)));
        assert.equal(hits.length, 1, status);
        assert.ok(hits[0].reason.trim() && hits[0].action.trim());
        assert.doesNotMatch(hits[0].reason, /never (called|booked)|nobody called|not contacted/i);
      }
    }
  }
  const closed = run('Jo,jo@example.org,HVAC,West,Rejected,2025-01-01');
  assert.equal(closed.rows[0].disposition, 'closed');
  assert.deepEqual(closed.reports, [{ manager: 'West', entries: [] }]);
});

test('calendar dates use month-first slashes, day zero, leap years and clock changes', () => {
  for (const [date, asOf, expected] of [
    ['11/12/2026', monday, 18],
    ['30 Nov 2026', monday, 0],
    ['2024-02-29', '2024-03-01', 1],
    ['2026-03-07', '2026-03-10', 3],
    ['2026-10-31', '2026-11-03', 3]
  ]) {
    const csv = header + '\n' + record.replace('2026-11-27', date);
    assert.equal(analyze(csv, asOf).rows[0].days, expected, date);
  }
  for (const date of ['', '2026-02-29', '31 Nov 2026', '30/11/2026', '2026-12-01']) {
    const [row] = run(record.replace('2026-11-27', date)).rows;
    assert.equal(row.days, null, date);
    assert.equal(row.disposition, 'review', date);
  }
  assert.throws(() => analyze(sample, '2026-02-29'));
});

test('another customer can change a header, status and threshold without changing the defaults', () => {
  const custom = {
    columns: { ...config.columns, manager: 'Recruiter' },
    rules: { Screened: { minDays: 5, reason: 'Screened', action: 'Check notes' } }
  };
  const csv =
    header.replace('Hiring Manager', 'Recruiter') +
    '\n' +
    record.replace('Assessment Completed', 'Screened');
  assert.equal(analyze(csv, monday, custom).rows[0].disposition, 'below_threshold');
  assert.match(entries(analyze(csv, '2026-12-02', custom))[0].action, /Check notes/);
  assert.equal(entries(run(record)).length, 1);
});

test('header order, optional score, unknown columns, BOM, quotes, Unicode and multiline values', () => {
  const csv =
    '\uFEFFEmail,Job Title,Status Date,Status,Notes,Hiring Manager,Candidate Name,Assessment Score\r\n' +
    'ada@example.org,"Electrician, lead",11/22/2026,Offer Sent,"Line 1\r\nLine 2",South,"Zoë ""Ada"" Li",1\r\n' +
    'b@example.org,Plumber,2026-11-22,Offer Sent,,South,Bo,\r\n';
  const result = analyze(csv, monday);
  assert.deepEqual(
    result.rows.map((r) => [r.id, r.name, r.job, r.days]),
    [
      [2, 'Zoë "Ada" Li', 'Electrician, lead', 8],
      [3, 'Bo', 'Plumber', 8]
    ]
  );
  assert.deepEqual(
    entries(result).map((e) => e.name),
    ['Bo', 'Zoë "Ada" Li']
  );
  assert.match(result.warnings.join(' '), /Notes/i);
});

test('case and extra spaces do not split a manager or a stage, and the oldest application comes first', () => {
  const result = run(record, 'Bo,bo@example.org,HVAC, NORTH , interview   requested ,2026-11-01');
  assert.equal(result.reports.length, 1);
  assert.deepEqual(
    entries(result).map((e) => [e.name, e.days]),
    [
      ['Bo', 29],
      ['Ari', 3]
    ]
  );
});

test('empty data, missing or ambiguous headers and unrecoverable CSV fail safely', () => {
  assert.throws(() => analyze('', monday), /empty|blank|no data/i);
  assert.deepEqual(run().rows, []);
  assert.throws(() => analyze(header.replace(',Status Date', ''), monday), /status date/i);
  assert.throws(() => analyze(header + ',Email', monday), /email|duplicate/i);
  assert.throws(() => run(record, '"Broken,broken@example.org,HVAC,East,Offer Sent,2026-01-01'));
  assert.throws(() => run(record + ',unexpected'));
});

test('short and blank rows remain visible, while an ordinary final newline adds no row', () => {
  const result = run(record, '', 'Jo,jo@example.org,HVAC', '');
  assert.deepEqual(
    result.rows.map((r) => [r.id, r.disposition]),
    [
      [2, 'follow_up'],
      [3, 'review'],
      [4, 'review']
    ]
  );
  assert.ok(result.rows[2].issues.includes('short_row'));
});

test('missing fields, unsupported stages and incomplete identities cannot be merged or routed', () => {
  for (const value of record.split(',')) {
    const result = run(
      record
        .split(',')
        .map((field) => (field === value ? ' ' : field))
        .join(',')
    );
    assert.equal(result.rows[0].disposition, 'review', value);
    assert.ok(result.rows[0].issues.length, value);
    assert.equal(entries(result).length, 0);
  }
  const missing = record.replace('ari@example.com', '');
  const result = run(missing, missing, record.replace('Assessment Completed', 'Pending'));
  assert.deepEqual(
    result.rows.map((r) => r.disposition),
    ['review', 'review', 'review']
  );
});

test('an exact duplicate, a different job and another person with the same name stay distinct', () => {
  const result = run(
    record,
    record,
    record.replace('Plumber', 'HVAC'),
    record.replace('ari@', 'second@')
  );
  assert.deepEqual(
    result.rows.map((r) => r.disposition),
    ['follow_up', 'duplicate', 'follow_up', 'follow_up']
  );
  assert.deepEqual(
    entries(result)
      .map((e) => e.id)
      .sort(),
    [2, 4, 5]
  );
  for (const render of [writer.text, writer.html]) {
    const output = render(result.reports[0], monday);
    assert.match(output, /row 2\b/i);
    assert.match(output, /row 5\b/i);
    assert.doesNotMatch(output, /row 3\b/i);
  }
});

test('conflicting candidate-job rows, including later rejection, are held even in reverse order', () => {
  for (const conflict of [
    'Ari, ARI@example.com ,plumber,North,Rejected,2026-11-30',
    record.replace('North', 'South'),
    record.replace('Ari,', 'Pat,'),
    record.replace('Assessment Completed', 'Offer Sent')
  ]) {
    for (const result of [run(record, conflict), run(conflict, record)]) {
      assert.deepEqual(
        result.rows.map((r) => r.disposition),
        ['review', 'review']
      );
      assert.ok(result.rows.every((r) => r.issues.includes('conflict')));
      assert.equal(entries(result).length, 0);
    }
  }
});

test('reconciliation rejects losing, repeating, adding or misrouting records despite balanced counts', () => {
  const { rows, reports } = run(record, 'B,b@example.org,HVAC,South,Interview Requested,2026-11-03');
  const [a, b] = reports;
  const check = (ledger, output) => reconcile(ledger, output, 2);
  assert.doesNotThrow(() => check(rows, reports));
  assert.throws(() => check([rows[0]], reports));
  assert.throws(() => check([rows[0], rows[0]], reports));
  assert.throws(() => check([{ ...rows[0], id: 50 }, rows[1]], reports));
  assert.throws(() => check(rows, [a]));
  assert.throws(() => check(rows, [a, b, a]));
  assert.throws(() =>
    check(rows, [
      { ...a, entries: b.entries },
      { ...b, entries: a.entries }
    ])
  );
  // An ID may be correct even though the data shown belongs to another manager.
  const swapped = { ...a, entries: [{ ...b.entries[0], id: a.entries[0].id }] };
  assert.throws(() => check(rows, [swapped, b]));
  assert.throws(() => check([{ ...rows[0], disposition: 'review' }, rows[1]], reports));
});

test('entire manager outputs omit private fields, exceptions and the same person’s other job', () => {
  const csv = [
    header + ',Assessment Score,Notes',
    record + ',897123,privateMemo',
    'Ari,ari@example.com,Carpenter,South,New candidate,2026-10-03,,',
    'SouthOnly,south@example.org,Apprentice,South,Offer Sent,2026-11-05,,',
    'NoManager,review@example.org,Apprentice,,Offer Sent,2026-11-05,,'
  ].join('\n');
  const north = analyze(csv, monday).reports.find((report) => report.manager === 'North');
  assert.deepEqual(Object.keys(north.entries[0]).sort(), [
    'action',
    'days',
    'id',
    'job',
    'name',
    'reason',
    'status'
  ]);
  const report = {
    ...north,
    entries: north.entries.map((e) => ({ ...e, email: 'secret@example.org', score: 897123 }))
  };
  for (const output of [writer.html(report, monday), writer.text(report, monday)]) {
    assert.match(output, /North/);
    assert.match(output, /Ari/);
    assert.match(output, /Plumber/);
    assert.doesNotMatch(output, /@example|897123|privateMemo|Carpenter|South|NoManager/i);
  }
});

test('manager HTML treats markup as text and does not load scripts or remote resources', () => {
  const report = run(record).reports[0];
  report.manager = '../North & East';
  report.entries[0].name = '<strong>Ari</strong>';
  const html = writer.html(report, monday);
  assert.match(html, /&lt;strong&gt;Ari/);
  assert.doesNotMatch(html, /<(script|iframe|strong>Ari)|(?:src|href)=["']https?:/i);
  assert.doesNotMatch(writer.filename(report, monday), /[\\/]|\.\./);
});

test('12,000 synthetic rows across three managers retain every ID and expected count', (t) => {
  const lines = Array.from({ length: 12000 }, (_, i) =>
    [
      'Person ' + i,
      i + '@example.org',
      'Office',
      'Manager ' + (i % 3),
      'New candidate',
      i % 2 ? '2026-11-22' : '2026-11-23'
    ].join(',')
  );
  const csv = [header, ...lines].join('\n');
  const start = performance.now();
  const result = analyze(csv, monday);
  const elapsed = performance.now() - start;
  t.diagnostic('12,000 rows processed in ' + Math.round(elapsed) + ' ms');
  assert.equal(result.rows.length, 12000);
  assert.equal(new Set(result.rows.map((r) => r.id)).size, 12000);
  assert.deepEqual(
    result.reports.map((r) => r.entries.length),
    [2000, 2000, 2000]
  );
  assert.ok(elapsed < 10000);
});

test('the demo is an exact copy of the file used by the independent checks', () => {
  const embedded = read('src/sample.js').split('const sampleCSV = ')[1].trim().slice(0, -1);
  assert.equal(JSON.parse(embedded), sample);
});

test('messy demonstration keeps a review pair, two namesakes and both jobs correctly separated', () => {
  const { rows, reports } = analyze(read('samples/messy.csv'), monday);
  assert.deepEqual(
    reports.map((r) => [r.manager, r.entries.map((e) => e.id)]),
    [
      ['Robin Hill', [4]],
      ['Taylor Lake', [6, 2]]
    ]
  );
  assert.deepEqual(
    rows.filter((r) => r.disposition === 'review').map((r) => r.id),
    [7, 8, 9, 10, 11]
  );
  assert.deepEqual(rows.find((r) => r.id === 7).issues.sort(), ['missing_date', 'missing_manager']);
  assert.deepEqual(
    rows.filter((r) => r.name === 'Sam Fox').map((r) => r.disposition),
    ['below_threshold', 'follow_up']
  );
});

test('formatting differences and unrelated columns do not inflate the count', () => {
  const csv = [
    header + ',Assessment Score,Note',
    record + ',10,alpha',
    'Ari,ARI@example.com,Plumber,North,Assessment Completed,27 Nov 2026,90,beta'
  ].join('\n');
  const r = analyze(csv, monday);
  assert.equal(entries(r).length, 1);
  assert.deepEqual(r.rows[1].related, [2]);
  assert.equal(r.rows[1].disposition, 'duplicate');
});
