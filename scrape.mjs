// Reads the 10 validator pages on explorer.trac.network in a headless browser
// and writes validators.json. Fails (exit 1) rather than writing partial data.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';

const BASE = 'https://explorer.trac.network/address/';
const addresses = JSON.parse(await readFile(new URL('./addresses.json', import.meta.url), 'utf8'));

// Runs inside the page. Returns null until every field has finished loading
// (the balance appears a few seconds after the rest).
function readPage() {
  const terms = {};
  document.querySelectorAll('dt').forEach((dt) => {
    const dd = dt.nextElementSibling;
    if (dd) terms[dt.innerText.trim().toLowerCase()] = dd.innerText.trim();
  });
  const bal = terms['balance'];
  const seen = terms['last transaction seen (utc)'];
  const hash = (terms['last transaction hash'] || '').match(/[0-9a-f]{64}/);
  const cnt = terms['total transactions'];
  const lic = document.body.innerText.match(/License:\s*(\d+)/);
  if (!bal || !/^[\d,]+(\.\d+)?$/.test(bal)) return null;
  if (!seen || !hash || !cnt || !lic) return null;
  return { bal, seen, hash: hash[0], cnt, lic: lic[1] };
}

function parseSeen(s) {
  const m = s.match(/(\d{2})\/(\d{2})\/(\d{4}), (\d{2}):(\d{2}):(\d{2})/);
  if (!m) throw new Error(`Unrecognised date: ${s}`);
  const [, d, mo, y, h, mi, se] = m;
  return `${y}-${mo}-${d}T${h}:${mi}:${se}Z`;
}

async function readAddress(page, entry) {
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await page.goto(BASE + entry.address, { waitUntil: 'domcontentloaded', timeout: 45000 });
      const handle = await page.waitForFunction(readPage, undefined, { timeout: 45000 });
      const r = await handle.jsonValue();
      if (String(entry.license) !== r.lic) throw new Error(`License mismatch: expected ${entry.license}, page says ${r.lic}`);
      const balance = Number(r.bal.replace(/,/g, ''));
      const tx_count = Number(r.cnt.replace(/,/g, ''));
      if (!Number.isFinite(balance) || !Number.isInteger(tx_count)) throw new Error('Non-numeric balance or count');
      return {
        license: entry.license,
        address: entry.address,
        balance,
        last_tx_utc: parseSeen(r.seen),
        tx_count,
        last_tx_hash: r.hash,
      };
    } catch (e) {
      lastErr = e;
      console.error(`License ${entry.license} attempt ${attempt} failed: ${e.message}`);
    }
  }
  throw new Error(`License ${entry.license} failed after 3 attempts: ${lastErr.message}`);
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const rows = [];
  for (const entry of addresses) rows.push(await readAddress(page, entry));
  const checked_at = new Date().toISOString();
  rows.forEach((r) => (r.checked_at = checked_at));
  await writeFile(new URL('./validators.json', import.meta.url), JSON.stringify(rows, null, 1) + '\n');
  const total = rows.reduce((a, r) => a + r.balance, 0);
  console.log(`OK ${rows.length} addresses, total ${total.toFixed(4)} at ${checked_at}`);
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
