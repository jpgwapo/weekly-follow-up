// Shared by the offline page and the Node test suite. No DOM or storage access.
(function (root) {
  'use strict';

  const inNode = typeof module !== 'undefined' && module.exports;
  const Papa = inNode ? require('../vendor/papaparse.min.js') : root.Papa;
  const config = inNode ? require('./policy.js') : root.HiringPolicy;

  const clean = (s) => s.trim().replace(/\s+/g, ' ');
  const key = (s) => clean(s).toLowerCase();
  const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

  // UTC is just a calendar index. Subtracting local midnights fails across DST.
  function calendarDay(text, isoOnly = false) {
    let year, month, day;
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
    const named = /^(\d{1,2}) ([a-z]{3}) (\d{4})$/i.exec(text);
    if (iso) [, year, month, day] = iso;
    else if (isoOnly) return null;
    else if (slash) [, month, day, year] = slash;
    else if (named) {
      [, day, month, year] = named;
      month = months.indexOf(month.toLowerCase()) + 1;
    } else return null;

    const date = new Date(0);
    date.setUTCFullYear(+year, month - 1, +day);
    if (
      +year === 0 ||
      date.getUTCFullYear() !== +year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== +day
    )
      return null;
    return date.getTime() / 86400000;
  }

  function readCsv(csv, columns) {
    if (!csv.trim()) throw new Error('This file is empty. Choose a CSV with a header row.');
    if (csv.includes('\0')) throw new Error('Please export a UTF-8 CSV file.');
    const text = csv.replace(/\r\n?/g, '\n');
    const { data, errors } = Papa.parse(text, { delimiter: ',', newline: '\n' });
    if (errors.length) {
      throw new Error(
        `Check the CSV quotation marks near record ${errors[0].row + 1}. Please correct the file and try again.`
      );
    }
    // Papa includes a final empty element after the last newline. Count all
    // other records, including blank ones and fields containing quoted newlines.
    if (text.endsWith('\n')) data.pop();
    const headers = data.shift();
    const normalized = headers.map(key);
    const indexes = {};
    const missing = [];
    for (const field of Object.keys(config.columns)) {
      const title = columns[field];
      const index = normalized.indexOf(key(title));
      if (index < 0) missing.push(title);
      else if (normalized.lastIndexOf(key(title)) !== index) {
        throw new Error(`Duplicate column “${title}”. Keep one copy and try again.`);
      }
      indexes[field] = index;
    }
    if (missing.length) throw new Error(`Missing required columns — ${missing.join(', ')}.`);
    if (new Set(Object.values(indexes)).size !== Object.keys(indexes).length) {
      throw new Error('Each required field must use a different CSV column.');
    }
    const warnings = [];
    const extras = headers.filter(
      (h, i) => !Object.values(indexes).includes(i) && key(h) !== 'assessment score'
    );
    if (extras.length)
      warnings.push(`Ignored extra columns — ${extras.map((h) => clean(h) || '(untitled)').join(', ')}.`);
    return { data, indexes, width: headers.length, warnings };
  }

  function indexRules(rules) {
    const result = new Map();
    for (const [label, rule] of Object.entries(rules)) {
      if (
        !key(label) ||
        result.has(key(label)) ||
        (rule.closed !== true &&
          (!Number.isInteger(rule.minDays) || rule.minDays < 0 || !rule.reason || !rule.action))
      ) {
        throw new Error(`Check the follow-up rule for “${label}”.`);
      }
      result.set(key(label), { ...rule, label });
    }
    return result;
  }

  function analyze(csvText, reportDate, settings = config) {
    const asOf = calendarDay(reportDate, true);
    if (asOf === null) throw new Error('Choose a valid report date.');
    const rules = indexRules(settings.rules);
    const { data, indexes, width, warnings } = readCsv(csvText, settings.columns);
    const managers = new Map();
    const groups = new Map();

    const rows = data.map((fields, i) => {
      const id = i + 2;
      if (fields.length > width) {
        throw new Error(
          `Record ${id} contains more fields than the header. Check for an unquoted comma.`
        );
      }
      const value = (field) => clean(fields[indexes[field]] ?? '');
      const name = value('name'),
        email = key(value('email')),
        job = value('job');
      const manager = value('manager'),
        status = value('status');
      const date = fields[indexes.date] ?? '';
      const start = calendarDay(clean(date));
      const rule = rules.get(key(status));
      const issues = [];
      if (fields.length < width) issues.push('short_row');
      if (!name) issues.push('missing_name');
      if (!email) issues.push('missing_email');
      else if (!/^[^\s@]+@[^\s@]+$/.test(email)) issues.push('invalid_email');
      if (!job) issues.push('missing_job');
      if (!manager) issues.push('missing_manager');
      if (!status) issues.push('missing_status');
      else if (!rule) issues.push('unknown_status');
      if (!date.trim()) issues.push('missing_date');
      else if (start === null) issues.push('invalid_date');
      else if (start > asOf) issues.push('future_date');

      const row = {
        id,
        name,
        job,
        manager,
        status: rule?.label ?? status,
        date,
        days: start === null || start > asOf ? null : asOf - start,
        disposition: 'review',
        issues,
        related: [],
        reason: '',
        action: ''
      };
      const owner = key(manager);
      if (owner && (!managers.has(owner) || manager < managers.get(owner).manager)) {
        managers.set(owner, { manager, entries: [] });
      }

      // Ignore scores and unrelated columns. Without an application ID, even
      // a more recent status could be a second application to the same role.
      if (email && job && !issues.includes('invalid_email')) {
        const application = JSON.stringify([email, key(job)]);
        if (!groups.has(application)) groups.set(application, new Map());
        const group = groups.get(application);
        const signature = JSON.stringify([
          key(name),
          owner,
          key(status),
          start ?? key(date),
          fields.length < width
        ]);
        if (name && group.has(signature)) {
          row.disposition = 'duplicate';
          row.related.push(group.get(signature).id);
        } else {
          group.set(name ? signature : id, row);
        }
      }
      return row;
    });

    // Link each conflicting record to one other distinct version. Avoid an
    // all-pairs expansion when a bad export repeats the same key thousands of times.
    for (const group of groups.values()) {
      if (group.size < 2) continue;
      const [first, second] = group.values();
      for (const row of group.values()) {
        row.issues.push('conflict');
        row.related.push(row === first ? second.id : first.id);
      }
    }

    for (const row of rows) {
      const report = managers.get(key(row.manager));
      if (report) row.manager = report.manager;
      if (row.issues.length || row.disposition === 'duplicate') continue;
      const rule = rules.get(key(row.status));
      if (rule.closed) row.disposition = 'closed';
      else if (row.days < rule.minDays) row.disposition = 'below_threshold';
      else {
        row.disposition = 'follow_up';
        row.reason = rule.reason;
        row.action = rule.action;
        report.entries.push(publicEntry(row));
      }
    }
    const reports = [...managers.values()].sort((a, b) => a.manager.localeCompare(b.manager, 'en'));
    for (const report of reports) {
      report.entries.sort(
        (a, b) =>
          b.days - a.days ||
          a.name.localeCompare(b.name, 'en') ||
          a.job.localeCompare(b.job, 'en') ||
          a.id - b.id
      );
    }
    reconcile(rows, reports, data.length);
    return { rows, reports, warnings };
  }

  // Explicit allowlist. Never spread a private ledger row into a manager report.
  function publicEntry({ id, name, job, status, days, reason, action }) {
    return { id, name, job, status, days, reason, action };
  }

  function reconcile(rows, reports, sourceCount) {
    const fail = () => {
      throw new Error('Record counts or report details do not match. Sharing is blocked.');
    };
    const outcomes = new Set(['review', 'duplicate', 'closed', 'below_threshold', 'follow_up']);
    const ids = new Set();
    const eligible = new Map();
    const owners = new Set();
    if (rows.length !== sourceCount) fail();
    for (const row of rows) {
      if (
        !Number.isInteger(row.id) ||
        row.id < 2 ||
        row.id > sourceCount + 1 ||
        ids.has(row.id) ||
        !outcomes.has(row.disposition)
      )
        fail();
      ids.add(row.id);
      if (row.manager) owners.add(row.manager);
      if (row.disposition === 'follow_up') {
        if (row.issues.length || !row.manager) fail();
        eligible.set(row.id, row);
      }
    }
    for (const { manager, entries } of reports) {
      if (!owners.delete(manager)) fail();
      for (const entry of entries) {
        const row = eligible.get(entry.id);
        if (!row || row.manager !== manager) fail();
        const expected = publicEntry(row);
        if (
          Object.keys(entry).length !== Object.keys(expected).length ||
          Object.keys(expected).some((field) => entry[field] !== expected[field])
        )
          fail();
        eligible.delete(entry.id);
      }
    }
    if (eligible.size || owners.size) fail();
    return true;
  }

  const api = { config, analyze, reconcile };
  if (inNode) module.exports = api;
  else root.FollowUp = api;
})(globalThis);
