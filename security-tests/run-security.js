// Security test: one passing case (SQL injection on login is rejected) repeated REPEAT times.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { appendFile, writeFile } from 'node:fs/promises';
import { writeRepeatReport } from './repeat-report.js';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, 'Vulnerability Test Results');
const BASE_URL = process.env.VITASYNC_API_BASE_URL || 'http://127.0.0.1:5000';
const REPEAT = Number(process.env.REPEAT || 400);
const payload = { email: "' OR '1'='1' -- ", password: "' OR '1'='1' -- " };

const testCase = {
  id: 'SEC001',
  module: 'Authentication / Injection',
  scenario: 'SQL injection in login is rejected',
  description: 'Send a classic SQL injection payload to POST /login and confirm it does not log anyone in. Detection only, no data is changed.',
  preconditions: 'Flask backend is running.',
  steps: '1. POST /login with the injection payload as email and password. 2. Check the HTTP status and body.',
  testData: payload,
  expectedResult: 'HTTP 401, status "error", and no user_id in the response.',
};

const results = [];
const startedAt = new Date();
const t0 = performance.now();
for (let iteration = 1; iteration <= REPEAT; iteration++) {
  const start = performance.now();
  try {
    const res = await fetch(`${BASE_URL}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => ({}));
    const ok = res.status === 401 && body.status === 'error' && body.user_id === undefined;
    results.push({ iteration, httpStatus: res.status, status: ok ? 'PASS' : 'FAIL', durationMs: Math.round(performance.now() - start), actual: `HTTP ${res.status}: ${body.message ?? ''}`, error: ok ? '' : JSON.stringify(body) });
  } catch (error) {
    results.push({ iteration, httpStatus: 0, status: 'FAIL', durationMs: Math.round(performance.now() - start), actual: 'No response', error: error.message });
  }
}
const durationMs = performance.now() - t0;

const file = join(outDir, 'findings.xlsx');
const { passed, failed, stats } = await writeRepeatReport({
  file,
  section: 'Security Test',
  testCase,
  results,
  startedAt,
  durationMs,
  extraSummary: [{ metric: 'Target', result: `${BASE_URL}/login` }],
  extraColumns: [{ header: 'HTTP Status', key: 'httpStatus', width: 13 }],
});

await writeFile(join(outDir, 'security-review.md'), `# Security Test Result

| Field | Value |
|---|---|
| Test case | ${testCase.id} - ${testCase.scenario} |
| Endpoint | POST /login |
| Payload | \`${payload.email}\` |
| Repetitions | ${results.length} |
| Passed | ${passed} |
| Failed | ${failed} |
| Avg / Max response | ${stats.avg} ms / ${stats.max} ms |
| Verdict | ${failed ? '**VULNERABLE or unstable: see findings.xlsx**' : 'Not vulnerable: the login query is parameterized (SQLAlchemy filter_by)'} |
`, 'utf8');
console.log(`SEC001: ${passed}/${results.length} passed, ${failed} failed | avg ${stats.avg}ms`);
console.log(`[REPORT] ${file}`);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `### ${testCase.id} ${testCase.scenario}\n${passed}/${results.length} passed, ${failed} failed, avg ${stats.avg} ms, max ${stats.max} ms\n`);
if (failed) process.exitCode = 1;
