#!/usr/bin/env node
// Runs on each PM2 server. Reads `pm2 jlist` and appends one sample to
// pm2/<server>.json in the GitHub repo (keeps the last 7 days).
// Needs Node 18+ and a GitHub token (GITHUB_TOKEN) limited to this one repo.
import { execFileSync } from 'node:child_process';
import os from 'node:os';

const API = process.env.GITHUB_API || 'https://api.github.com';
const REPO = process.env.GITHUB_REPO || 'mooniexchange/trac-dashboard';
const BRANCH = process.env.GITHUB_BRANCH || 'main';
const TOKEN = process.env.GITHUB_TOKEN;
const SERVER = (process.env.PM2_SERVER_NAME || os.hostname()).replace(/[^A-Za-z0-9._-]/g, '_');
const KEEP_MS = 7 * 24 * 3600 * 1000;

if (!TOKEN) { console.error('GITHUB_TOKEN is not set'); process.exit(1); }

function readPm2() {
  const out = execFileSync(process.env.PM2_BIN || 'pm2', ['jlist'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  // pm2 sometimes prints warnings before the JSON; the JSON itself is one line.
  const line = out.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('[')).pop();
  if (!line) throw new Error('pm2 jlist printed no JSON');
  // Only these fields are kept. Environment variables are never read.
  return JSON.parse(line).map((p) => ({
    id: p.pm_id,
    name: String(p.name),
    status: String(p.pm2_env?.status ?? 'unknown'),
    cpu: Math.round((p.monit?.cpu ?? 0) * 10) / 10,
    mem: Math.round((p.monit?.memory ?? 0) / 1048576),
    restarts: p.pm2_env?.restart_time ?? 0,
    started: p.pm2_env?.pm_uptime ?? null,
  }));
}

const url = `${API}/repos/${REPO}/contents/pm2/${SERVER}.json`;
const headers = {
  Authorization: `Bearer ${TOKEN}`,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'pm2-reporter',
};

async function load() {
  const r = await fetch(`${url}?ref=${BRANCH}`, { headers });
  if (r.status === 404) return { sha: undefined, doc: null };
  if (!r.ok) throw new Error(`GET ${r.status} ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  if (!j.content) throw new Error('history file is too large to read through the API');
  return { sha: j.sha, doc: JSON.parse(Buffer.from(j.content, 'base64').toString('utf8')) };
}

const procs = readPm2();
for (let attempt = 1; attempt <= 3; attempt++) {
  const { sha, doc } = await load();
  const now = Date.now();
  const history = (doc?.history ?? []).filter((h) => h[0] * 1000 >= now - KEEP_MS);
  // [unix seconds, [[id, cpu %, memory MB, restarts, online 1/0], ...]]
  history.push([Math.round(now / 1000), procs.map((p) => [p.id, p.cpu, p.mem, p.restarts, p.status === 'online' ? 1 : 0])]);
  const next = { server: SERVER, updated: new Date(now).toISOString(), procs, history };
  const body = {
    message: `pm2 ${SERVER}`,
    content: Buffer.from(JSON.stringify(next)).toString('base64'),
    branch: BRANCH,
    ...(sha && { sha }),
  };
  const r = await fetch(url, { method: 'PUT', headers, body: JSON.stringify(body) });
  if (r.ok) { console.log(`OK ${SERVER} ${procs.length} processes at ${next.updated}`); process.exit(0); }
  if ((r.status === 409 || r.status === 422) && attempt < 3) continue;   // file changed under us: retry
  console.error(`PUT ${r.status} ${(await r.text()).slice(0, 300)}`);
  process.exit(1);
}
