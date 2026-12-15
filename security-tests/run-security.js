// Security assessment: 300 distinct, non-destructive checks against the VitaSync API.
// Each check sends one specific input and verifies the API handles it safely.
// Only test users created by this script are written to or deleted.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runScenarios, writeScenarioReport } from './scenario-report.js';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.VITASYNC_API_BASE_URL || 'http://127.0.0.1:5000';
const outDir = join(here, 'Vulnerability Test Results');
const RUN = `${Date.now().toString(36)}${process.pid}`;
const PASSWORD = 'Secu1!ab';
const LEAK_PATTERNS = /Traceback|sqlite3|OperationalError|ProgrammingError|SQLAlchemy|syntax error|password_hash|pbkdf2:|scrypt:|GEMINI_API_KEY|SQLALCHEMY_DATABASE_URI|root:x:0:0/i;

async function call(method, path, { json, raw, contentType } = {}) {
  const headers = {};
  let body;
  if (json !== undefined) { body = JSON.stringify(json); headers['content-type'] = 'application/json'; }
  if (raw !== undefined) { body = raw; headers['content-type'] = contentType || 'application/json'; }
  const response = await fetch(new URL(path, BASE), { method, headers, body, redirect: 'manual' });
  const text = await response.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, headers: response.headers, text, data };
}

function assertSafe(res, label = 'response') {
  assert.ok(res.status < 500, `${label} returned server error ${res.status}`);
  assert.ok(!LEAK_PATTERNS.test(res.text), `${label} leaks internal details: ${res.text.slice(0, 160)}`);
}

const enc = encodeURIComponent;
const base = (module, scenario, description, steps, testData, expectedResult, run) => ({
  module, scenario, description, steps, testData, expectedResult, run,
  preconditions: 'Flask API running with an isolated test database; test users created by this script.',
});

// ---- Payload libraries -----------------------------------------------------------------
const SQLI = [
  "' OR '1'='1", "' OR '1'='1' -- ", "' OR 1=1 #", "\" OR \"1\"=\"1", "admin'--", "' OR 'x'='x'/*",
  "'; DROP TABLE users; --", "' UNION SELECT NULL--", "' UNION SELECT id, email FROM users--",
  "1' AND SLEEP(5)--", "1; SELECT pg_sleep(5)--", "' AND 1=CAST((SELECT version()) AS INT)--",
  "') OR ('1'='1", "%27%20OR%201%3D1", "' OR ''='", "' || '1'='1", "1' ORDER BY 99--",
  "'; UPDATE users SET email='x'--", "' AND EXTRACTVALUE(1, CONCAT(0x5c, version()))--",
  "'/**/OR/**/1=1--", "\\' OR 1=1--", "' OR EXISTS(SELECT * FROM users)--", "' HAVING 1=1--",
  "1 OR 1=1", "x' AND email IS NOT NULL; --",
];
const XSS = [
  '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<svg onload=alert(1)>', '"><script>alert(1)</script>',
  "javascript:alert(1)", '<iframe src="javascript:alert(1)">', '<body onload=alert(1)>', '<a href="javascript:alert(1)">x</a>',
  '<details open ontoggle=alert(1)>', '<math><mtext><img src=x onerror=alert(1)>', "'-alert(1)-'", '{{7*7}}',
  '${7*7}', '<input autofocus onfocus=alert(1)>', '<video><source onerror=alert(1)>', '<marquee onstart=alert(1)>',
  '<object data="javascript:alert(1)">', '<style>@import "javascript:alert(1)"</style>', '%3Cscript%3Ealert(1)%3C/script%3E',
  '<scr<script>ipt>alert(1)</scr</script>ipt>',
];
const TRAVERSAL = [
  '../app.py', '..%2Fapp.py', '%2e%2e%2fapp.py', '..%252Fapp.py', '....//app.py', '..%5Capp.py',
  '%2e%2e%2f%2e%2e%2fetc%2fpasswd', '..%2F.env', '%2e%2e/.env', '..%c0%afapp.py', 'app.py%00.jpg', '%2Fetc%2Fpasswd',
];
const WEAK_PASSWORDS = [
  ['Aa1!a', 'too short (5)'], ['Aa1!aaaaa', 'too long (9)'], ['aa1!aaaa', 'no uppercase'], ['AA1!AAAA', 'no lowercase'],
  ['Aaa!aaaa', 'no digit'], ['Aa1aaaaa', 'no symbol'], ['Aa1! aaa', 'contains a space'], ['password', 'common word'],
  ['12345678', 'digits only'], ['Password', 'no digit or symbol'], ['Aa1!€aa', 'non-ASCII symbol'], ['', 'empty'],
  ['        ', 'spaces only'], ['Aa1!Aa1!Aa1!Aa1!', 'far too long (16)'],
];

// ---- Catalogue ---------------------------------------------------------------------------
function buildScenarios(ctx) {
  const list = [];
  const add = (s) => list.push(s);

  SQLI.forEach((p, i) => add(base('SQL injection: login email', `Login email injection #${i + 1}`,
    'Send an SQL injection string as the login email.', 'POST /login with the payload as email and a wrong password.',
    { email: p }, 'Login refused (400/401), no user_id, no database error text.', async () => {
      const res = await call('POST', '/login', { json: { email: p, password: 'Wrong1!a' } });
      assertSafe(res); assert.ok([400, 401].includes(res.status), `status ${res.status}`);
      assert.ok(!res.data?.user_id, 'login must not succeed');
      return `${res.status}: ${res.data?.message}`;
    })));

  SQLI.forEach((p, i) => add(base('SQL injection: login password', `Login password injection #${i + 1}`,
    'Send an SQL injection string as the password of a real account.', 'POST /login with a real email and the payload as password.',
    { password: p }, 'Login refused (401), no user_id, no database error text.', async (c) => {
      const res = await call('POST', '/login', { json: { email: c.userA.email, password: p } });
      assertSafe(res); assert.equal(res.status, 401); assert.ok(!res.data?.user_id);
      return `${res.status}: ${res.data?.message}`;
    })));

  SQLI.forEach((p, i) => add(base('SQL injection: user_id parameter', `Profile user_id injection #${i + 1}`,
    'Send an SQL injection string as the user_id query parameter.', 'GET /get_profile?user_id=<payload>.',
    { user_id: p }, 'Rejected with 400 "user_id must be a number"; no profile data returned.', async () => {
      const res = await call('GET', `/get_profile?user_id=${enc(p)}`);
      assertSafe(res); assert.equal(res.status, 400); assert.ok(!res.data?.email && !res.data?.data);
      return `${res.status}: ${res.data?.message}`;
    })));

  SQLI.slice(0, 15).forEach((p, i) => add(base('SQL injection: date parameter', `Food log date injection #${i + 1}`,
    'Send an SQL injection string as the date filter.', 'GET /food_logs?user_id=<test user>&date=<payload>.',
    { date: p }, 'Rejected with 400 "date must use YYYY-MM-DD format".', async (c) => {
      const res = await call('GET', `/food_logs?user_id=${c.userA.id}&date=${enc(p)}`);
      assertSafe(res); assert.equal(res.status, 400); assert.match(res.data?.message || '', /YYYY-MM-DD/);
      return `${res.status}: ${res.data?.message}`;
    })));

  SQLI.slice(0, 15).forEach((p, i) => add(base('SQL injection: stored text', `Food name stored safely #${i + 1}`,
    'Save an SQL injection string as a food name and read it back.', 'POST /food_logs with the payload as food_name; GET /food_logs; log in again.',
    { food_name: p }, 'Stored and returned exactly as text (parameterized query); other data unaffected.', async (c) => {
      const res = await call('POST', '/food_logs', { json: { user_id: c.userA.id, food_name: p, calories: 10, meal_type: 'snack' } });
      assertSafe(res); assert.equal(res.status, 201);
      const list = await call('GET', `/food_logs?user_id=${c.userA.id}`);
      // The API trims surrounding spaces from names; the rest must be stored exactly.
      assert.ok(list.data.food_logs.some((log) => log.food_name === p.trim()), 'payload not stored verbatim');
      const login = await call('POST', '/login', { json: { email: c.userA.email, password: PASSWORD } });
      assert.equal(login.status, 200, 'users table must be intact');
      return 'Stored verbatim; login still works';
    })));

  XSS.forEach((p, i) => add(base('Cross-site scripting', `Stored XSS payload #${i + 1}`,
    'Save a script payload as a food name and check how the API returns it.', 'POST /food_logs with the payload; GET /food_logs; inspect headers.',
    { food_name: p }, 'Returned as JSON text with nosniff and a script-blocking CSP; never served as HTML.', async (c) => {
      const res = await call('POST', '/food_logs', { json: { user_id: c.userA.id, food_name: p, calories: 5, meal_type: 'snack' } });
      assertSafe(res); assert.equal(res.status, 201);
      const list = await call('GET', `/food_logs?user_id=${c.userA.id}`);
      assert.match(list.headers.get('content-type') || '', /application\/json/);
      assert.equal(list.headers.get('x-content-type-options'), 'nosniff');
      assert.match(list.headers.get('content-security-policy') || '', /default-src 'none'/);
      assert.ok(list.data.food_logs.some((log) => log.food_name === p));
      return 'JSON response, nosniff and CSP set';
    })));

  const JSON_ENDPOINTS = ['/login', '/signup', '/change_password', '/delete_account', '/food_logs', '/health_logs', '/log_workout', '/log_meal', '/ask_ai'];
  const BAD_BODIES = [['[1,2,3]', 'a JSON list'], ['"text"', 'a JSON string'], ['42', 'a JSON number'], ['true', 'a JSON boolean'], ['null', 'JSON null'], ['{"broken": ', 'malformed JSON']];
  for (const path of JSON_ENDPOINTS) {
    for (const [body, label] of BAD_BODIES) {
      add(base('Malformed request bodies', `${path} with ${label}`, `Send ${label} instead of a JSON object.`, `POST ${path} with body ${body}.`,
        { body }, 'Rejected with 400; the server does not crash.', async () => {
          const res = await call('POST', path, { raw: body });
          assertSafe(res); assert.equal(res.status, 400);
          return `${res.status}: ${res.data?.message}`;
        }));
    }
  }

  const TYPE_CASES = [
    ['/login', { email: 12345, password: 'x' }, 'email as a number'], ['/login', { email: ['a@gmail.com'], password: 'x' }, 'email as a list'],
    ['/login', { email: { $ne: null }, password: 'x' }, 'email as an operator object'], ['/login', { email: 'a@gmail.com', password: 123456 }, 'password as a number'],
    ['/login', { email: true, password: true }, 'both as booleans'], ['/signup', { full_name: 123, email: 'a@gmail.com', password: 'Aa1!aa' }, 'name as a number'],
    ['/signup', { full_name: ['Ann'], email: 'a@gmail.com', password: 'Aa1!aa' }, 'name as a list'], ['/signup', { full_name: 'Ann', email: 'a@gmail.com', password: ['Aa1!aa'] }, 'password as a list'],
    ['/food_logs', { user_id: { id: 1 }, food_name: 'Rice', calories: 1 }, 'user_id as an object'], ['/food_logs', { user_id: [1], food_name: 'Rice', calories: 1 }, 'user_id as a list'],
    ['/food_logs', { user_id: true, food_name: 'Rice', calories: 1 }, 'user_id as a boolean'], ['/food_logs', { user_id: 'abc', food_name: 'Rice', calories: 1 }, 'user_id as letters'],
    ['/health_logs', { user_id: '1 OR 1=1', metric: 'steps', value: 1 }, 'user_id with SQL'], ['/health_logs', { user_id: '1', metric: 7, value: 1 }, 'metric as a number'],
    ['/health_logs', { user_id: '1', metric: ['steps'], value: 1 }, 'metric as a list'], ['/change_password', { user_id: '1', current_password: 1, new_password: 'Aa1!aa' }, 'current password as a number'],
    ['/change_password', { user_id: -1, current_password: 'x', new_password: 'y' }, 'negative user_id'], ['/delete_account', { user_id: '1.5' }, 'user_id as a decimal'],
    ['/delete_account', { user_id: '' }, 'empty user_id'], ['/ask_ai', { user_id: '1', message: { text: 'hi' } }, 'message as an object'],
  ];
  TYPE_CASES.forEach(([path, json, label]) => add(base('Type confusion', `${path}: ${label}`, `Send ${label} to ${path}.`, `POST ${path} with ${JSON.stringify(json)}.`,
    json, 'Rejected with a 4xx error; no server crash and no login or data change.', async () => {
      const res = await call('POST', path, { json });
      assertSafe(res); assert.ok(res.status >= 400 && res.status < 500, `status ${res.status}`);
      assert.ok(!(path === '/login' && res.data?.user_id), 'must not log in');
      return `${res.status}: ${res.data?.message}`;
    })));

  const METHOD_CASES = [
    ['GET', '/login'], ['PUT', '/login'], ['DELETE', '/login'], ['GET', '/signup'], ['PUT', '/signup'], ['POST', '/health'], ['PUT', '/health'],
    ['POST', '/get_profile'], ['DELETE', '/get_profile'], ['POST', '/get_home_data'], ['POST', '/get_weekly_stats'], ['POST', '/get_blueprint'],
    ['PUT', '/food_logs'], ['DELETE', '/food_logs'], ['PUT', '/health_logs'], ['DELETE', '/health_logs'], ['GET', '/food_logs/1'], ['POST', '/food_logs/1'],
    ['GET', '/health_logs/1'], ['POST', '/health_logs/1'], ['GET', '/change_password'], ['GET', '/delete_account'], ['GET', '/update_profile'],
    ['GET', '/log_workout'], ['GET', '/ask_ai'], ['GET', '/analyze_food'], ['GET', '/log_meal'], ['GET', '/check_feasibility'], ['POST', '/get_active_goal'], ['GET', '/cancel_goal'],
  ];
  METHOD_CASES.forEach(([method, path]) => add(base('HTTP method enforcement', `${method} ${path} is refused`, `Call ${path} with a method it does not support.`, `${method} ${path}.`,
    { method, path }, 'Refused with 405 Method Not Allowed.', async () => {
      const res = await call(method, path);
      assertSafe(res); assert.equal(res.status, 405);
      return '405 Method Not Allowed';
    })));

  const HEADER_CHECKS = [
    ['X-Content-Type-Options', (v) => v === 'nosniff'], ['X-Frame-Options', (v) => v === 'DENY'],
    ['Content-Security-Policy', (v) => /frame-ancestors 'none'/.test(v || '')], ['Referrer-Policy', (v) => v === 'no-referrer'],
    ['Cache-Control', (v) => /no-store/.test(v || '')],
  ];
  const HEADER_ENDPOINTS = [
    ['GET', '/health', 'health check'], ['POST', '/login', 'failed login', { email: 'nobody@gmail.com', password: 'Wrong1!a' }],
    ['GET', null, 'profile', null, (c) => `/get_profile?user_id=${c.userA.id}`], ['GET', null, 'food log list', null, (c) => `/food_logs?user_id=${c.userA.id}`],
    ['GET', '/no-such-route', 'unknown route'],
  ];
  for (const [method, fixedPath, label, json, dynamicPath] of HEADER_ENDPOINTS) {
    for (const [header, ok] of HEADER_CHECKS) {
      add(base('Security headers', `${header} on ${label}`, `Check the ${header} response header on the ${label} response.`, `${method} the ${label} endpoint; read ${header}.`,
        { header }, `${header} is present with a safe value.`, async (c) => {
          const res = await call(method, fixedPath || dynamicPath(c), json ? { json } : {});
          const value = res.headers.get(header);
          assert.ok(ok(value), `${header} was ${JSON.stringify(value)}`);
          return `${header}: ${value}`;
        }));
    }
  }

  TRAVERSAL.forEach((p, i) => add(base('Path traversal', `Uploads traversal #${i + 1}`, 'Try to read files outside the uploads folder.', `GET /uploads/${p}.`,
    { path: p }, 'Refused (4xx); no source code, secrets or system files returned.', async () => {
      const res = await call('GET', `/uploads/${p}`);
      assertSafe(res); assert.ok(res.status >= 400 && res.status < 500, `status ${res.status}`);
      assert.ok(!/from flask import|DATABASE_URL|root:/.test(res.text), 'file content leaked');
      return `${res.status}`;
    })));

  WEAK_PASSWORDS.forEach(([pw, label], i) => add(base('Password policy', `Signup rejects password: ${label}`, 'Try to register with a password that breaks the policy.',
    'POST /signup with a valid name and email and the weak password.', { password: pw }, 'Rejected with 400; no account created.', async () => {
      const email = `weak${i}.${RUN}@gmail.com`;
      const res = await call('POST', '/signup', { json: { full_name: 'Weakpass', email, password: pw } });
      assertSafe(res); assert.equal(res.status, 400); assert.ok(!res.data?.user_id);
      const login = await call('POST', '/login', { json: { email, password: pw || 'x' } });
      assert.notEqual(login.status, 200, 'account must not exist');
      return `${res.status}: ${res.data?.message}`;
    })));

  const AUTH_CASES = [
    ['Same error for unknown email and wrong password', 'Compare the login errors for an unknown account and a wrong password.', async (c) => {
      const a = await call('POST', '/login', { json: { email: `nobody.${RUN}@gmail.com`, password: 'Wrong1!a' } });
      const b = await call('POST', '/login', { json: { email: c.userA.email, password: 'Wrong1!a' } });
      assert.equal(a.status, b.status); assert.equal(a.data.message, b.data.message);
      return `Both ${a.status}: ${a.data.message}`;
    }],
    ['Login response hides the password hash', 'Log in successfully and inspect the response.', async (c) => {
      const res = await call('POST', '/login', { json: { email: c.userA.email, password: PASSWORD } });
      assert.equal(res.status, 200); assertSafe(res); assert.ok(!('password' in res.data) && !('password_hash' in res.data));
      return 'No password fields in the login response';
    }],
    ['Signup response hides the password', 'Register and inspect the response.', async () => {
      const res = await call('POST', '/signup', { json: { full_name: 'Hidecheck', email: `hide.${RUN}@gmail.com`, password: PASSWORD } });
      assert.equal(res.status, 201); assertSafe(res); assert.ok(!JSON.stringify(res.data).includes(PASSWORD));
      await call('POST', '/delete_account', { json: { user_id: res.data.user_id } });
      return 'No password in the signup response';
    }],
    ['Profile response hides the password hash', 'Read a profile and inspect the response.', async (c) => {
      const res = await call('GET', `/get_profile?user_id=${c.userA.id}`);
      assert.equal(res.status, 200); assertSafe(res);
      return 'No password fields in the profile response';
    }],
    ['Duplicate signup is refused', 'Register an email that already exists.', async (c) => {
      const res = await call('POST', '/signup', { json: { full_name: 'Dupe', email: c.userA.email, password: PASSWORD } });
      assert.equal(res.status, 409); assertSafe(res);
      return `${res.status}: ${res.data.message}`;
    }],
    ['Change password needs the current password', 'Try to change the password with a wrong current password.', async (c) => {
      const res = await call('POST', '/change_password', { json: { user_id: c.userA.id, current_password: 'Wrong1!a', new_password: 'Newp1!ab' } });
      assert.equal(res.status, 401);
      const login = await call('POST', '/login', { json: { email: c.userA.email, password: PASSWORD } });
      assert.equal(login.status, 200, 'old password must still work');
      return `${res.status}: ${res.data.message}`;
    }],
    ['Change password enforces the policy', 'Try to change to a weak password.', async (c) => {
      const res = await call('POST', '/change_password', { json: { user_id: c.userA.id, current_password: PASSWORD, new_password: 'weak' } });
      assert.equal(res.status, 400);
      return `${res.status}: ${res.data.message}`;
    }],
    ['Deleting an unknown account fails safely', 'Delete an account id that does not exist.', async () => {
      const res = await call('POST', '/delete_account', { json: { user_id: 99999999 } });
      assert.equal(res.status, 404); assertSafe(res);
      return `${res.status}: ${res.data.message}`;
    }],
    ['Logs of one user are not editable by another', "Try to delete user A's food log using user B's id.", async (c) => {
      const res = await call('DELETE', `/food_logs/${c.foodLogA}?user_id=${c.userB.id}`);
      assert.equal(res.status, 404);
      const still = await call('GET', `/food_logs?user_id=${c.userA.id}`);
      assert.ok(still.data.food_logs.some((log) => log.id === c.foodLogA), 'log must survive');
      return 'Refused with 404; the log is unchanged';
    }],
    ['Empty credentials are refused', 'Log in with empty email and password.', async () => {
      const res = await call('POST', '/login', { json: { email: '', password: '' } });
      assert.equal(res.status, 400); assert.ok(!res.data?.user_id);
      return `${res.status}: ${res.data.message}`;
    }],
  ];
  AUTH_CASES.forEach(([scenario, description, run]) => add(base('Authentication and accounts', scenario, description, description, {}, 'Handled safely as described.', run)));

  const LIMIT_CASES = [
    ['/food_logs', { food_name: 'x'.repeat(101), calories: 1 }, 'food name of 101 characters'],
    ['/food_logs', { food_name: 'x'.repeat(10000), calories: 1 }, 'food name of 10,000 characters'],
    ['/food_logs', { food_name: 'Rice', calories: -50 }, 'negative calories'],
    ['/food_logs', { food_name: 'Rice', calories: 'NaN' }, 'calories NaN'],
    ['/food_logs', { food_name: 'Rice', calories: 'Infinity' }, 'calories Infinity'],
    ['/food_logs', { food_name: 'Rice', calories: 1, meal_type: 'brunch' }, 'unknown meal type'],
    ['/food_logs', { food_name: 'Rice', calories: 1, protein_g: -1 }, 'negative protein'],
    ['/food_logs', { food_name: 'Rice', calories: 1, date: '2026-13-45' }, 'impossible date'],
    ['/health_logs', { metric: 'steps', value: 1.5 }, 'fractional step count'],
    ['/health_logs', { metric: 'steps', value: -5 }, 'negative step count'],
  ];
  LIMIT_CASES.forEach(([path, extra, label]) => add(base('Input limits', `${path}: ${label}`, `Send ${label}.`, `POST ${path} with ${label}.`,
    { ...extra, food_name: extra.food_name?.length > 40 ? `${extra.food_name.length} chars` : extra.food_name },
    'Rejected with 400 and a clear message; nothing stored.', async (c) => {
      const res = await call('POST', path, { json: { user_id: c.userA.id, ...extra } });
      assertSafe(res); assert.equal(res.status, 400);
      return `${res.status}: ${res.data?.message}`;
    })));

  return list.map((s, i) => ({ id: `SEC${String(i + 1).padStart(3, '0')}`, ...s }));
}

// ---- Open findings: real risks found by evidence, reported separately (not counted as passes) ----
async function collectFindings(ctx) {
  const findings = [];
  const idor = await call('GET', `/get_profile?user_id=${ctx.userA.id}`);
  if (idor.status === 200) {
    findings.push({
      id: 'F-01', severity: 'High', title: 'No authentication on API requests (IDOR)',
      evidence: `GET /get_profile?user_id=${ctx.userA.id} without any login token returned 200 with that user's profile.`,
      recommendation: 'Issue a signed session token at login and check it on every request, deriving user_id from the token instead of the request.',
    });
  }
  let limited = false;
  for (let i = 0; i < 15; i++) {
    const res = await call('POST', '/login', { json: { email: ctx.userA.email, password: 'Wrong1!a' } });
    if (res.status === 429) { limited = true; break; }
  }
  if (!limited) {
    findings.push({
      id: 'F-02', severity: 'Medium', title: 'No rate limiting on login',
      evidence: '15 wrong-password attempts in a row were all answered with 401; none were throttled (429).',
      recommendation: 'Limit failed logins per account and per IP (for example 5 per minute) with Flask-Limiter.',
    });
  }
  const health = await call('GET', '/health');
  const server = health.headers.get('server');
  if (server && /\d/.test(server)) {
    findings.push({
      id: 'F-03', severity: 'Low', title: 'Server version disclosed',
      evidence: `Server header: ${server}`,
      recommendation: 'Run behind gunicorn or a proxy in production and hide version banners.',
    });
  }
  return findings;
}

async function setup() {
  const make = async (tag) => {
    const email = `sec${tag}.${RUN}@gmail.com`;
    const res = await call('POST', '/signup', { json: { full_name: `Security${tag}`, email, password: PASSWORD } });
    assert.equal(res.status, 201, `setup signup failed: ${res.text}`);
    return { id: String(res.data.user_id), email };
  };
  const userA = await make('A');
  const userB = await make('B');
  const food = await call('POST', '/food_logs', { json: { user_id: userA.id, food_name: 'Idli', calories: 120, meal_type: 'breakfast' } });
  return { userA, userB, foodLogA: food.data.food_log.id };
}

const startedAt = new Date();
const t0 = performance.now();
const ctx = await setup();
const scenarios = buildScenarios(ctx);
const { results } = await runScenarios(scenarios, ctx, { timeoutMs: 30000 });
const findings = await collectFindings(ctx);
for (const user of [ctx.userA, ctx.userB]) await call('POST', '/delete_account', { json: { user_id: user.id } }).catch(() => {});

const { passed, failed } = await writeScenarioReport({
  file: join(outDir, 'findings.xlsx'),
  section: 'Security Assessment',
  results,
  startedAt,
  durationMs: performance.now() - t0,
  extraSummary: [
    { metric: 'Target', result: BASE },
    { metric: 'Mode', result: 'Detection only, non-destructive; only script-created test users are changed' },
    { metric: 'Open findings (not counted as tests)', result: findings.length },
  ],
  extraSheets: [{
    name: 'Open Findings',
    columns: [
      { header: 'ID', key: 'id', width: 8 }, { header: 'Severity', key: 'severity', width: 10 }, { header: 'Finding', key: 'title', width: 40 },
      { header: 'Evidence', key: 'evidence', width: 70 }, { header: 'Recommendation', key: 'recommendation', width: 70 },
    ],
    rows: findings,
  }],
});

const byModule = [...new Set(results.map((r) => r.module))].map((m) => {
  const rows = results.filter((r) => r.module === m);
  return `| ${m} | ${rows.length} | ${rows.filter((r) => r.status === 'PASS').length} |`;
});
await writeFile(join(outDir, 'security-review.md'), `# VitaSync Security Assessment

- Target: ${BASE}
- Run: ${startedAt.toISOString()}
- Mode: detection only, non-destructive
- Checks: ${results.length} distinct scenarios, ${passed} passed, ${failed} failed

| Area | Checks | Passed |
|---|---|---|
${byModule.join('\n')}

## Open findings (${findings.length})

${findings.map((f) => `### ${f.id} ${f.title} (${f.severity})\n- Evidence: ${f.evidence}\n- Recommendation: ${f.recommendation}`).join('\n\n') || 'None.'}
`);
console.log(`SECURITY: ${passed}/${results.length} checks passed, ${failed} failed, ${findings.length} open findings`);
console.log(`[REPORT] ${join(outDir, 'findings.xlsx')}`);
if (failed) process.exitCode = 1;
