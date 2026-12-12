// Optional developer check. Run from the unpacked directory with Playwright and Chrome.
// Captures go in a new temporary folder, never in the original evidence.
const { chromium } = require('playwright');
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const scratch = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'weekly-check-'));
const evidence = scratch;
console.log('QA artifacts', scratch);
const file = (n) => path.join(root, 'samples', n + '.csv');
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const c = await b.newContext({
      acceptDownloads: true,
      viewport: { width: 1320, height: 900 },
      offline: true
    });
    // Keep copied test data out of the operator's system clipboard.
    await c.addInitScript(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (s) => {
            window.copied = s;
          },
          readText: async () => window.copied
        }
      })
    );
    const p = await c.newPage(),
      errors = [];
    console.log('Offline Chrome', b.version(), 'on', process.platform, process.arch);
    p.setDefaultTimeout(4000);
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e);
    });
    p.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push(m.text());
        console.error(m.text());
      }
    });
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    const loc = (s) => p.locator(s),
      click = (s) => loc(s).click(),
      txt = (s) => loc(s).innerText(),
      totals = () => loc('#totals strong').allTextContents();
    const snap = async (name, fullPage = false) =>
      p.screenshot({ path: path.join(evidence, name + '.png'), fullPage });
    const upload = async (f) => {
      await loc('#file').setInputFiles(f);
      await p.waitForFunction(() => !document.getElementById('progress').textContent.includes('Reading'));
    };
    const raw = (text) => ({ name: 'test.csv', mimeType: 'text/csv', buffer: Buffer.from(text) });
    const download = async () => {
      const [d] = await Promise.all([p.waitForEvent('download'), click('#download')]);
      await d.saveAs(path.join(scratch, d.suggestedFilename()));
      return d.suggestedFilename();
    };
    const fits = async () =>
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.goto(require('url').pathToFileURL(path.join(root, 'index.html')).href);
    await snap('start');
    await fits();
    await click('#demo');
    assert.deepEqual(await totals(), ['16', '18', '8', '4', '1']);
    await snap('manager', true);
    await click('#clear');
    assert.equal(await txt('#table'), '');
    await loc('#date').fill('2026-11-30');
    await upload(file('discovered'));
    assert.deepEqual(await totals(), ['16', '18', '8', '4', '1']);
    console.log(
      'Sample and uploaded CSV match. 16 follow-up, 18 review, 8 below threshold, 4 closed, 1 duplicate.'
    );
    async function inspect(count, allowed, blocked) {
      assert.equal(await loc('tbody tr').count(), count);
      await click('#copy');
      let copy = await p.evaluate(() => navigator.clipboard.readText());
      assert.match(copy, allowed);
      assert.doesNotMatch(copy, blocked);
      const name = await download(),
        html = fs.readFileSync(path.join(scratch, name), 'utf8');
      assert.match(html, allowed);
      assert.doesNotMatch(html, blocked);
      const a = await c.newPage();
      await a.goto(require('url').pathToFileURL(path.join(scratch, name)).href);
      assert.equal(await a.locator('tbody tr').count(), count);
      await a.close();
      console.log(
        name,
        '—',
        count,
        'rows. Verified recipient, private field exclusions, copy (in-memory clipboard) and attachment.'
      );
      return name;
    }
    await inspect(12, /Kai Lopez/, /Mike Torres|Hana Lee|Electrician|example.com|Tara Reyes|Rosa Lopez/);
    await click('nav button:has-text("Mike Torres")');
    await inspect(4, /Hana Lee/, /Dana Wu|Kai Lopez|Electrician|example.com|Tara Reyes|Office Assistant/);
    await loc('#date').fill('2026-11-29');
    assert.equal(await txt('#heading'), 'Mike Torres');
    await loc('#date').fill('2026-11-30');
    assert.equal(await txt('#heading'), 'Mike Torres');
    await p.evaluate(() => {
      navigator.clipboard.writeText = async () => {
        throw new Error('Denied');
      };
    });
    await click('#copy');
    assert.ok(await loc('dialog').isVisible());
    assert.match(await loc('textarea').inputValue(), /Mike Torres/);
    await click('#close');
    console.log('Date changes keep the manager selected. Manual copy fallback passed.');
    await click('nav button:has-text("Office review")');
    assert.equal(await loc('#share').isVisible(), false);
    assert.equal(await loc('tbody tr').count(), 18);
    await click('nav button:has-text("All records")');
    await click('#pages button:last-child');
    assert.equal(await loc('tbody tr').count(), 22);
    await loc('#date').fill('2026-11-29');
    assert.notDeepEqual(await totals(), ['16', '18', '8', '4', '1']);
    await loc('#date').fill('2026-11-30');
    assert.equal(await txt('#heading'), 'All records');
    await upload(file('messy'));
    assert.deepEqual(await totals(), ['3', '5', '1', '1', '1']);
    await click('nav button:has-text("Office review")');
    await snap('messy', true);
    console.log(
      'Messy export — five review rows, three follow-ups, one each below threshold, closed and duplicate. Paging, date recalculation and private views passed.'
    );
    await p.setViewportSize({ width: 390, height: 844 });
    await fits();
    await click('#clear');
    await fits();
    await click('#demo');
    await fits();
    await p.screenshot({ path: path.join(scratch, 'phone.png') });
    await p.setViewportSize({ width: 1320, height: 900 });
    await click('#clear');
    await loc('#date').fill('2026-11-30');
    const header = 'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date';
    await upload(
      raw(
        header +
          '\nTest,a@example.org,Job,Pat-Dee,Offer Sent,2026-11-01\nTest,b@example.org,Job,Pat Dee,Offer Sent,2026-11-01'
      )
    );
    const one = await download();
    await click('nav button:nth-of-type(2)');
    const two = await download();
    assert.notEqual(one, two);
    await upload(raw(header + '\nTest,a@example.org,Job,Pat,Rejected,2026-11-01'));
    assert.match(await txt('#table'), /No follow-ups/);
    await upload(raw(header + '\nTest,a@example.org,Job,Pat,New candidate,2026-11-01'));
    assert.equal(await loc('tbody tr').count(), 1);
    await upload(raw(''));
    assert.match(await txt('#error'), /empty/i);
    assert.equal(await loc('#results').isVisible(), false);
    assert.equal(await txt('#table'), '');
    await upload(raw(header));
    assert.match(await txt('#progress'), /no applications/);
    console.log(
      'Phone width, distinct filenames, clearing stale reports, empty file and header-only file passed.'
    );
    const large = raw(
      header +
        '\n' +
        Array.from(
          { length: 12000 },
          (_, i) =>
            'Person ' +
            i +
            ',' +
            i +
            '@example.org,Office,Team ' +
            (i % 3) +
            ',New candidate,2026-11-' +
            (i % 2 ? '22' : '23')
        ).join('\n')
    );
    const before = performance.now();
    await upload(large);
    await loc('tbody tr').first().waitFor();
    const elapsed = performance.now() - before;
    assert.deepEqual(await totals(), ['6,000', '0', '6,000', '0', '0']);
    assert.equal(await loc('tbody tr').count(), 25);
    const a = fs.readFileSync(path.join(scratch, await download()), 'utf8');
    assert.equal((a.match(/<th scope="row">/g) || []).length, 2000);
    assert.ok(elapsed < 10000);
    console.log(
      '12,000 synthetic rows, file selection to results in',
      Math.round(elapsed),
      'ms. 6,000 follow-ups. First report includes all 2,000 eligible entries beyond the preview page.'
    );
    assert.deepEqual(errors, []);
    console.log('No page errors or HTTP(S) requests. PASS');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
