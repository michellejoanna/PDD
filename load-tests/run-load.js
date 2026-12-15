// Baseline load test: 300 distinct scenarios = 15 API request types x 20 load levels (1 to 100 virtual users).
// Each scenario fires its requests with that many concurrent virtual users and must finish with
// every response as expected and the 95th-percentile response time inside the request type's target.
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { durationStats, runScenarios, writeScenarioReport } from './scenario-report.js';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.VITASYNC_API_BASE_URL || 'http://127.0.0.1:5000';
const MAX_USERS = Number(process.env.CONCURRENCY || 100);
const RUN = `${Date.now().toString(36)}${process.pid}`;
const PASSWORD = 'Load1!ab';
const today = new Date().toISOString().slice(0, 10);

// Response-time targets (p95). Password checks hash on purpose, so they get a higher target.
const TARGET_MS = { read: 3000, write: 4000, auth: 15000 };
const LEVELS = [1, 2, 3, 5, 8, 10, 15, 20, 25, 30, 35, 40, 50, 60, 70, 75, 80, 90, 95, 100].map((n) => Math.min(n, MAX_USERS));

async function call(method, path, json) {
  const start = performance.now();
  try {
    const response = await fetch(new URL(path, BASE), {
      method,
      headers: json ? { 'content-type': 'application/json' } : {},
      body: json ? JSON.stringify(json) : undefined,
    });
    await response.arrayBuffer();
    return { status: response.status, ms: performance.now() - start };
  } catch (error) {
    return { status: 0, ms: performance.now() - start, error: error.message };
  }
}

function requestTypes(ctx) {
  const u = ctx.user.id;
  return [
    { name: 'GET /health', kind: 'read', expect: 200, send: () => call('GET', '/health') },
    { name: 'GET /get_profile', kind: 'read', expect: 200, send: () => call('GET', `/get_profile?user_id=${u}`) },
    { name: 'GET /get_home_data', kind: 'read', expect: 200, send: () => call('GET', `/get_home_data?user_id=${u}&dev_offset=0`) },
    { name: 'GET /get_weekly_stats', kind: 'read', expect: 200, send: () => call('GET', `/get_weekly_stats?user_id=${u}`) },
    { name: 'GET /get_blueprint', kind: 'read', expect: 200, send: () => call('GET', `/get_blueprint?user_id=${u}&dev_offset=0`) },
    { name: 'GET /get_active_goal (no goal set)', kind: 'read', expect: 404, send: () => call('GET', `/get_active_goal?user_id=${u}`) },
    { name: 'GET /food_logs', kind: 'read', expect: 200, send: () => call('GET', `/food_logs?user_id=${u}&date=${today}`) },
    { name: 'GET /health_logs', kind: 'read', expect: 200, send: () => call('GET', `/health_logs?user_id=${u}&date=${today}`) },
    { name: 'POST /food_logs', kind: 'write', expect: 201, send: (i) => call('POST', '/food_logs', { user_id: u, food_name: `Load meal ${i}`, calories: 100 + (i % 50), meal_type: 'snack', date: today }) },
    { name: 'POST /health_logs', kind: 'write', expect: 201, send: (i) => call('POST', '/health_logs', { user_id: u, metric: 'steps', value: 100 + i, date: today }) },
    { name: 'PATCH /food_logs/:id', kind: 'write', expect: 200, send: (i) => call('PATCH', `/food_logs/${ctx.foodLogId}`, { user_id: u, calories: 200 + (i % 100) }) },
    { name: 'PATCH /health_logs/:id', kind: 'write', expect: 200, send: (i) => call('PATCH', `/health_logs/${ctx.healthLogId}`, { user_id: u, value: 1000 + i }) },
    { name: 'POST /log_workout', kind: 'write', expect: 200, send: (i) => call('POST', '/log_workout', { user_id: u, calories_burned: 50 + (i % 20), workout_mins: 10, exercise_type: 'Walking' }) },
    { name: 'POST /login (valid)', kind: 'auth', expect: 200, send: () => call('POST', '/login', { email: ctx.user.email, password: PASSWORD }) },
    { name: 'POST /login (wrong password)', kind: 'auth', expect: 401, send: () => call('POST', '/login', { email: ctx.user.email, password: 'Wrong1!a' }) },
  ];
}

// Fires `total` requests with `users` running at once; returns timing and status counts.
async function fire(type, users, total) {
  let next = 0;
  const samples = [];
  const started = performance.now();
  const worker = async () => {
    while (next < total) {
      const i = next++;
      samples.push(await type.send(i));
    }
  };
  await Promise.all(Array.from({ length: users }, worker));
  const seconds = (performance.now() - started) / 1000;
  const times = samples.map((s) => Math.round(s.ms));
  const sorted = [...times].sort((a, b) => a - b);
  return {
    total,
    errors: samples.filter((s) => s.status !== type.expect).length,
    statuses: [...new Set(samples.map((s) => s.status))].join(', '),
    rps: Number((total / seconds).toFixed(1)),
    p99: sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.99) - 1)],
    ...durationStats(times),
  };
}

const metrics = [];
function buildScenarios(ctx) {
  const list = [];
  for (const type of requestTypes(ctx)) {
    for (const users of LEVELS) {
      const total = Math.max(20, users * 2);
      const target = TARGET_MS[type.kind];
      list.push({
        module: `Load: ${type.name}`,
        scenario: `${type.name} with ${users} virtual user${users === 1 ? '' : 's'}`,
        description: `Send ${total} ${type.name} requests with ${users} running at the same time.`,
        preconditions: 'Flask API running with an isolated test database; one load-test user with seeded logs.',
        steps: `Start ${users} virtual users; each sends requests back to back until ${total} are done; measure each response.`,
        testData: { users, requests: total, expectedStatus: type.expect, p95TargetMs: target },
        expectedResult: `All ${total} responses are ${type.expect}; p95 response time under ${target} ms.`,
        run: async () => {
          const m = await fire(type, users, total);
          metrics.push({ request: type.name, users, ...m });
          assert.equal(m.errors, 0, `${m.errors} of ${total} responses were not ${type.expect} (got ${m.statuses})`);
          assert.ok(m.p95 <= target, `p95 ${m.p95} ms is over the ${target} ms target`);
          return `${m.rps} req/s, avg ${m.avg} ms, p95 ${m.p95} ms, max ${m.max} ms, 0 errors`;
        },
      });
    }
  }
  return list.map((s, i) => ({ id: `LOAD${String(i + 1).padStart(3, '0')}`, ...s }));
}

async function setup() {
  const email = `load.${RUN}@gmail.com`;
  const signup = await fetch(new URL('/signup', BASE), {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ full_name: 'Loadtester', email, password: PASSWORD }),
  }).then((r) => r.json());
  assert.ok(signup.user_id, `setup signup failed: ${JSON.stringify(signup)}`);
  const user = { id: String(signup.user_id), email };
  const post = (path, body) => fetch(new URL(path, BASE), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
  const food = await post('/food_logs', { user_id: user.id, food_name: 'Dosa', calories: 180, meal_type: 'breakfast', date: today });
  const health = await post('/health_logs', { user_id: user.id, metric: 'sleep_mins', value: 420, date: today });
  return { user, foodLogId: food.food_log.id, healthLogId: health.health_log.id };
}

const startedAt = new Date();
const t0 = performance.now();
const ctx = await setup();
const scenarios = buildScenarios(ctx);
const { results } = await runScenarios(scenarios, ctx, { timeoutMs: 180000 });
await fetch(new URL('/delete_account', BASE), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user_id: ctx.user.id }) }).catch(() => {});

const totalRequests = metrics.reduce((sum, m) => sum + m.total, 0);
const file = join(here, 'reports', 'load-test-report.xlsx');
const { passed, failed } = await writeScenarioReport({
  file,
  section: 'Baseline Load Test',
  results,
  startedAt,
  durationMs: performance.now() - t0,
  extraSummary: [
    { metric: 'Target', result: BASE },
    { metric: 'Peak virtual users', result: Math.max(...LEVELS) },
    { metric: 'Total requests sent', result: totalRequests },
    { metric: 'Highest throughput (req/s)', result: Math.max(...metrics.map((m) => m.rps)) },
    { metric: 'p95 targets (ms)', result: `read ${TARGET_MS.read}, write ${TARGET_MS.write}, login ${TARGET_MS.auth}` },
  ],
  extraSheets: [{
    name: 'Load Metrics',
    columns: [
      { header: 'Request', key: 'request', width: 28 }, { header: 'Virtual users', key: 'users', width: 14 }, { header: 'Requests', key: 'total', width: 10 },
      { header: 'Req/s', key: 'rps', width: 10 }, { header: 'Min (ms)', key: 'min', width: 10 }, { header: 'Avg (ms)', key: 'avg', width: 10 },
      { header: 'p50 (ms)', key: 'p50', width: 10 }, { header: 'p95 (ms)', key: 'p95', width: 10 }, { header: 'p99 (ms)', key: 'p99', width: 10 },
      { header: 'Max (ms)', key: 'max', width: 10 }, { header: 'Errors', key: 'errors', width: 8 },
    ],
    rows: metrics,
  }],
});
console.log(`LOAD: ${passed}/${results.length} scenarios passed, ${failed} failed, ${totalRequests} requests in total`);
console.log(`[REPORT] ${file}`);
if (failed) process.exitCode = 1;
