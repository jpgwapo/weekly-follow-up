'use strict';

const $ = (id) => document.getElementById(id);
const pageSize = 25;
let source,
  result,
  active,
  version = 0;

const outcomes = {
  follow_up: 'Follow-up',
  review: 'Office review',
  below_threshold: 'Below threshold',
  closed: 'Closed',
  duplicate: 'Duplicate'
};
const issues = {
  missing_name: 'Add the candidate name',
  missing_email: 'Add the email',
  invalid_email: 'Check the email',
  missing_job: 'Add the job title',
  missing_manager: 'Assign a hiring manager',
  missing_status: 'Add the status',
  unknown_status: 'Confirm this unfamiliar status',
  missing_date: 'Add the status date',
  invalid_date: 'Correct the status date',
  future_date: 'Check the future status date',
  conflict: 'Compare conflicting applications',
  short_row: 'Check the missing fields'
};

function element(type, text) {
  const node = document.createElement(type);
  if (text !== undefined) node.textContent = text;
  return node;
}
function today() {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
}
function clearResults() {
  $('results').hidden = true;
  result = active = null;
  for (const id of [
    'heading',
    'hint',
    'feedback',
    'progress',
    'error',
    'warnings',
    'totals',
    'views',
    'table',
    'pages'
  ]) {
    $(id).replaceChildren();
  }
  $('error').hidden = true;
  $('manual').querySelector('textarea').value = '';
}
function showError(error) {
  clearResults();
  $('error').textContent = error.message;
  $('error').hidden = false;
}
function setSource(next) {
  version++;
  clearResults();
  source = next;
  $('loaded').hidden = !source;
  $('start').hidden = !!source;
  $('source').textContent = source?.label || '';
  $('file').value = '';
}

// An older file read must never restore its results after a change or clear.
async function openFile(file) {
  if (!file) return;
  if (source?.demo) $('date').value = today();
  setSource({ label: file.name });
  const request = version;
  $('progress').textContent = 'Reading export…';
  try {
    const buffer = await file.arrayBuffer();
    if (request !== version) return;
    source.csv = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    if (request === version)
      showError(new Error('Could not read this file. Export a UTF-8 CSV and choose it again.'));
    return;
  }
  analyzeSource();
}

function analyzeSource() {
  if (source?.csv === undefined) return;
  clearResults();
  try {
    if (!$('date').validity.valid) throw new Error('Choose a valid report date.');
    result = FollowUp.analyze(source.csv, $('date').value);
    const { rows, warnings, reports } = result;
    $('progress').textContent = rows.length
      ? 'All ' + rows.length.toLocaleString() + ' source records accounted for.'
      : 'This file has column headings but no applications. Choose an export with data rows.';
    if (!rows.length) return;
    const unassigned = rows.filter(
      (r) => r.disposition === 'review' && r.issues.includes('missing_manager')
    );
    if (unassigned.length) {
      const jobs = new Set(unassigned.map((r) => r.job));
      const role = jobs.size === 1 && unassigned[0].job ? unassigned[0].job + ' ' : '';
      warnings.push(
        unassigned.length +
          ' ' +
          role +
          (unassigned.length === 1 ? 'record has' : 'records have') +
          ' no manager. Check Office review before sending.'
      );
    }
    $('warnings').textContent = warnings.join(' ');
    const counts = new Map();
    for (const row of rows) counts.set(row.disposition, (counts.get(row.disposition) || 0) + 1);
    for (const [code, label] of Object.entries(outcomes)) {
      const tile = element('div', label);
      tile.prepend(element('strong', (counts.get(code) || 0).toLocaleString()));
      $('totals').append(tile);
    }
    const review = rows.filter((r) => r.disposition === 'review');
    const office = { title: 'Office review', entries: review };
    const ledger = { title: 'All records', entries: rows };
    const remembered = source.manager
      ? reports.find((r) => r.manager === source.manager)
      : [office, ledger].find((r) => r.title === source.privateView);
    const first =
      remembered ||
      reports.find((r) => r.entries.length) ||
      (review.length ? office : reports[0] || ledger);
    function addView(view) {
      const button = element('button', view.manager || view.title);
      button.append(element('span', view.entries.length.toLocaleString()));
      button.onclick = () => {
        $('views').querySelector('[aria-current]')?.removeAttribute('aria-current');
        button.setAttribute('aria-current', 'true');
        showView(view);
      };
      $('views').append(button);
      if (first === view) button.click();
    }
    if (reports.length) $('views').append(element('h3', 'Manager lists'));
    reports.forEach(addView);
    $('views').append(element('h3', 'Private'));
    addView(office);
    addView(ledger);
    $('results').hidden = false;
  } catch (error) {
    showError(error);
  }
}

function showView(view) {
  active = view;
  source.manager = view.manager;
  source.privateView = view.title;
  $('feedback').replaceChildren();
  $('heading').textContent = view.manager || view.title;
  $('share').hidden = !view.manager;
  $('hint').textContent = view.manager
    ? 'Only this manager’s list is included. Check the recipient before sending.'
    : 'Office use only. Check the original CSV by row number, correct the export and load it again.';
  showPage(0);
}

function cellsFor(row) {
  const candidate = [row.name || 'Name missing', row.job || 'Job missing', 'Row ' + row.id];
  const age = row.days === null ? 'Unknown' : row.days + (row.days === 1 ? ' day' : ' days');
  if (active.manager) return [candidate, [row.status, row.reason], [age], [row.action]];
  const details = row.issues.map((code) => issues[code] || code);
  if (row.related.length) details.push('See row ' + row.related.join(', '));
  return [
    candidate,
    [row.manager || 'Unassigned', row.status || 'Status missing'],
    [age, row.date || 'No date'],
    [outcomes[row.disposition], ...details]
  ];
}

function showPage(start) {
  const { entries, manager } = active;
  $('table').replaceChildren();
  $('pages').replaceChildren();
  if (!entries.length) {
    $('table').append(
      element('p', manager ? 'No follow-ups due for this manager.' : 'No records need review.')
    );
    return;
  }
  const headings = manager
    ? ['Candidate and job', 'Status and reason', 'In status', 'Next action']
    : ['Candidate and job', 'Manager and status', 'In status', 'Result and checks'];
  const table = element('table');
  const header = table.createTHead().insertRow();
  for (const label of headings) header.append(element('th', label));
  const body = table.createTBody();
  for (const row of entries.slice(start, start + pageSize)) {
    const tr = body.insertRow();
    cellsFor(row).forEach((values, column) => {
      const cell = tr.insertCell();
      cell.dataset.heading = headings[column];
      values.forEach((value, index) => {
        cell.append(element(index ? 'span' : column === 3 && manager ? 'div' : 'strong', value));
      });
    });
  }
  $('table').append(table);
  if (entries.length <= pageSize) return;
  function go(label, next) {
    const button = element('button', label);
    button.disabled = next < 0 || next >= entries.length;
    button.onclick = () => {
      showPage(next);
      $('heading').scrollIntoView({ block: 'start' });
    };
    return button;
  }
  $('pages').append(
    go('Previous', start - pageSize),
    element(
      'span',
      start + 1 + '–' + Math.min(start + pageSize, entries.length) + ' of ' + entries.length
    ),
    go('Next', start + pageSize)
  );
}

$('download').onclick = () => {
  if (!active?.manager) return;
  const date = $('date').value;
  const file = new Blob([ReportWriter.html(active, date)], { type: 'text/html;charset=utf-8' });
  const link = element('a');
  link.download = ReportWriter.filename(active, date);
  // Punctuation or a long common prefix can make two different filenames identical.
  const same = result.reports.filter(
    (r) => ReportWriter.filename(r, date).toLowerCase() === link.download.toLowerCase()
  );
  if (same.length > 1)
    link.download = link.download.slice(0, -5) + '-' + (same.indexOf(active) + 1) + '.html';
  link.href = URL.createObjectURL(file);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  $('feedback').textContent = 'Check your downloads for ' + link.download;
};
$('copy').onclick = async () => {
  const view = active;
  if (!view?.manager) return;
  const list = ReportWriter.text(view, $('date').value);
  try {
    await navigator.clipboard.writeText(list);
    if (view === active)
      $('feedback').textContent =
        'Copied the full list for ' + view.manager + '. Paste it into their email.';
  } catch {
    if (view !== active) return;
    const field = $('manual').querySelector('textarea');
    field.value = list;
    $('manual').showModal();
    field.select();
  }
};
$('close').onclick = () => $('manual').close();
$('manual').onclose = () => {
  $('manual').querySelector('textarea').value = '';
};
$('date').value = today();
$('date').oninput = analyzeSource;
$('demo').onclick = () => {
  setSource({ label: 'Sample · discovered.csv', csv: sampleCSV, demo: true });
  $('date').value = '2026-11-30';
  analyzeSource();
};
$('choose').onclick = $('change').onclick = () => $('file').click();
$('file').onchange = () => openFile($('file').files[0]);
$('clear').onclick = () => {
  setSource(null);
  $('date').value = today();
  $('choose').focus();
};
$('drop').ondragover = (event) => {
  event.preventDefault();
  $('drop').classList.add('drag');
};
$('drop').ondragleave = () => $('drop').classList.remove('drag');
$('drop').ondrop = (event) => {
  event.preventDefault();
  $('drop').classList.remove('drag');
  const files = event.dataTransfer.files;
  if (files.length === 1) openFile(files[0]);
  else showError(new Error('Drop one CSV file at a time.'));
};

// Keep the guide in sync with the policy used by the engine.
function showGuide({ columns, rules }) {
  $('columns').textContent = Object.values(columns).join(', ');
  const stages = new Map(),
    closed = [];
  for (const [name, rule] of Object.entries(rules)) {
    if (rule.closed) closed.push(name);
    else {
      if (!stages.has(rule.minDays)) stages.set(rule.minDays, []);
      stages.get(rule.minDays).push(name);
    }
  }
  $('excluded').textContent = closed.length ? 'Excluded stages — ' + closed.join(', ') + '.' : '';
  for (const [days, names] of [...stages].sort(([a], [b]) => b - a)) {
    const card = element('div'),
      tag = element('span', days + '+ days');
    tag.className = 'tag';
    card.append(
      tag,
      element('h3', days <= 3 ? 'Early follow-up' : 'Status check'),
      element('p', names.join(', ') + '.')
    );
    $('rules').prepend(card);
  }
}
showGuide(FollowUp.config);
