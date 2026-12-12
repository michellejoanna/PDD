// Baseline load test: one passing case (valid login) repeated REPEAT times by CONCURRENCY virtual users.
import { appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { writeRepeatReport } from './repeat-report.js';

const here = dirname(fileURLToPath(import.meta.url));
const BASE_URL = process.env.VITASYNC_API_BASE_URL || 'http://127.0.0.1:5000';
const REPEAT = Number(process.env.REPEAT || 400);
const CONCURRENCY = Number(process.env.CONCURRENCY || 100);
const user = { full_name: 'Loadtester', email: 'loadtester@gmail.com', password: 'Load1!ab' };

const testCase = {
  id: 'LOAD001',
  module: 'Baseline Load',
  scenario: 'Valid login under 100 concurrent users',
  description: `POST /login with valid credentials, ${REPEAT} times, ${CONCURRENCY} virtual users at once.`,
  preconditions: 'Flask backend is running; the load test user is registered in setup.',
  steps: '1. Register the test user (409 if it already exists is fine). 2. Fire the login requests in parallel. 3. Record status and response time of each.',
  testData: { email: user.email, concurrency: CONCURRENCY, repetitions: REPEAT },
  expectedResult: 'Every request returns HTTP 200 with status "success".',
};

async function post(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

const signup = await post('/signup', user);
if (![200, 201, 409].includes(signup.status)) throw new Error(`Setup signup failed: ${signup.status} ${JSON.stringify(signup.body)}`);

const results = [];
let next = 0;
const startedAt = new Date();
const t0 = performance.now();
async function virtualUser(vu) {
  while (next < REPEAT) {
    const iteration = ++next;
    const start = performance.now();
    try {
      const res = await post('/login', { email: user.email, password: user.password });
      const ok = res.status === 200 && res.body.status === 'success';
      results.push({ iteration, vu, httpStatus: res.status, status: ok ? 'PASS' : 'FAIL', durationMs: Math.round(performance.now() - start), actual: `HTTP ${res.status} ${res.body.status ?? ''}`, error: ok ? '' : JSON.stringify(res.body) });
    } catch (error) {
      results.push({ iteration, vu, httpStatus: 0, status: 'FAIL', durationMs: Math.round(performance.now() - start), actual: 'No response', error: error.message });
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => virtualUser(i + 1)));
const durationMs = performance.now() - t0;
results.sort((a, b) => a.iteration - b.iteration);
const rps = Number((results.length / (durationMs / 1000)).toFixed(2));

const file = join(here, 'reports', 'load-test-report.xlsx');
const { passed, failed, stats } = await writeRepeatReport({
  file,
  section: 'Baseline Load Test',
  testCase,
  results,
  startedAt,
  durationMs,
  extraSummary: [
    { metric: 'Virtual users (concurrent)', result: CONCURRENCY },
    { metric: 'Requests per second (RPS)', result: rps },
    { metric: 'Target', result: BASE_URL },
  ],
  extraColumns: [{ header: 'Virtual User', key: 'vu', width: 14 }, { header: 'HTTP Status', key: 'httpStatus', width: 13 }],
});
console.log(`LOAD001: ${passed}/${results.length} passed, ${failed} failed | ${rps} req/sec | avg ${stats.avg}ms min ${stats.min}ms max ${stats.max}ms p95 ${stats.p95}ms`);
console.log(`[REPORT] ${file}`);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `### ${testCase.id} ${testCase.scenario}\n${passed}/${results.length} passed, ${failed} failed, avg ${stats.avg} ms, max ${stats.max} ms\n`);
if (failed) process.exitCode = 1;
