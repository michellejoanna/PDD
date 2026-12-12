import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Builder } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome.js';
import { apiRequest, deleteApiUser } from './utils/api.js';
import { closeCdpConnection } from './utils/browser.js';
import { writeCombinedReport, writeSuiteReport } from './utils/report.js';
import { activityHealthSuite } from './tests/activity-health/activity-health.test.js';
import { authenticationSuite } from './tests/authentication/authentication.test.js';
import { dashboardSuite } from './tests/dashboard/dashboard.test.js';
import { foodNutritionSuite } from './tests/food-nutrition/food-nutrition.test.js';
import { integrationE2ESuite } from './tests/integration-e2e/integration-e2e.test.js';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectDir = dirname(scriptDir);
const backendDir = resolve(projectDir, '../../VitaSync_backend');
const reportsDir = join(scriptDir, 'reports');
const screenshotsDir = join(scriptDir, 'screenshots');
const logsDir = join(scriptDir, 'logs');
const suites = [authenticationSuite, dashboardSuite, foodNutritionSuite, activityHealthSuite, integrationE2ESuite];
const suiteAliases = {
  authentication: 'Authentication',
  dashboard: 'Dashboard and Navigation',
  'food-nutrition': 'Food and Nutrition',
  'activity-health': 'Activity and Health',
  'integration-e2e': 'Integration and E2E',
};

function requestedSuite() {
  const index = process.argv.indexOf('--suite');
  if (index < 0) return null;
  const key = process.argv[index + 1];
  const name = suiteAliases[key];
  if (!name) throw new Error(`Unknown suite '${key}'. Choose: ${Object.keys(suiteAliases).join(', ')}`);
  return name;
}

function requestedCaseId() {
  const index = process.argv.indexOf('--case-id');
  return index < 0 ? null : process.argv[index + 1];
}

function requestedRepeat() {
  const index = process.argv.indexOf('--repeat');
  if (index < 0) return 1;
  const count = Number(process.argv[index + 1]);
  if (!Number.isInteger(count) || count < 1) throw new Error('--repeat needs a positive whole number');
  return count;
}

async function findFreePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
  return port;
}

function spawnLogged(command, args, options) {
  const child = spawn(command, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk.toString(); });
  child.stderr.on('data', (chunk) => { output += chunk.toString(); });
  return { child, output: () => output };
}

async function waitForService(url, processHandle, label) {
  const start = Date.now();
  while (Date.now() - start < 60000) {
    if (processHandle.child.exitCode !== null) {
      throw new Error(`${label} exited with code ${processHandle.child.exitCode}:\n${processHandle.output()}`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The service is still starting.
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 300));
  }
  throw new Error(`Timed out waiting for ${label} at ${url}:\n${processHandle.output()}`);
}

function buildChromeOptions() {
  const options = new chrome.Options().addArguments(
    '--headless=new',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--window-size=1440,1000',
    '--disable-background-networking',
  );
  if (process.env.CHROME_BIN) options.setChromeBinaryPath(process.env.CHROME_BIN);
  return options;
}

function createResult(testCase, status, actualResult, durationMs = 0, errorDetails = '', screenshot = '') {
  return {
    ...testCase,
    testData: typeof testCase.testData === 'string' ? testCase.testData : JSON.stringify(testCase.testData),
    status,
    actualResult,
    durationMs,
    errorDetails,
    screenshot,
  };
}

async function captureFailure(context, testCase) {
  const name = `${testCase.id.toLowerCase()}-${testCase.scenario.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-failure.png`;
  const screenshotPath = join(screenshotsDir, name);
  try {
    await writeFile(screenshotPath, await context.driver.takeScreenshot(), 'base64');
    return `screenshots/${name}`;
  } catch (error) {
    return `Screenshot capture failed: ${error.message}`;
  }
}

async function runSuite(context, suite, testCases = suite.cases) {
  const suiteStart = new Date();
  const suiteStartMs = Date.now();
  const results = [];
  const priorResults = new Map();
  let setupError = null;

  try {
    await suite.before(context);
  } catch (error) {
    setupError = error;
  }

  let consecutiveFailures = 0;
  for (const testCase of testCases) {
    if (context.maxConsecutiveFailures && consecutiveFailures >= context.maxConsecutiveFailures) {
      results.push(createResult(testCase, 'NOT EXECUTED', `Stopped after ${consecutiveFailures} failures in a row; see the first failures for the cause.`));
      continue;
    }
    if (setupError) {
      const result = createResult(testCase, 'BLOCKED', 'Suite setup did not complete; this case was not executed.', 0, setupError.stack || setupError.message);
      results.push(result);
      priorResults.set(testCase.id, result);
      continue;
    }

    const failedPrecondition = testCase.dependsOn.find((id) => priorResults.get(id)?.status !== 'PASS');
    if (failedPrecondition) {
      const result = createResult(testCase, 'BLOCKED', `Required prerequisite ${failedPrecondition} did not pass; this case was not executed.`, 0, `Blocked by prerequisite ${failedPrecondition}.`);
      results.push(result);
      priorResults.set(testCase.id, result);
      continue;
    }

    const caseStart = Date.now();
    try {
      const actualResult = await testCase.execute(context);
      const result = createResult(testCase, 'PASS', actualResult || 'All Selenium assertions passed.', Date.now() - caseStart);
      results.push(result);
      priorResults.set(testCase.id, result);
      consecutiveFailures = 0;
      console.log(`[PASS] ${testCase.id} ${testCase.scenario}`);
    } catch (error) {
      const screenshot = await captureFailure(context, testCase);
      const result = createResult(testCase, 'FAIL', 'A Selenium interaction or assertion did not match the expected behavior.', Date.now() - caseStart, error.stack || error.message || String(error), screenshot);
      results.push(result);
      priorResults.set(testCase.id, result);
      consecutiveFailures += 1;
      console.error(`[FAIL] ${testCase.id} ${testCase.scenario}: ${error.message || error}`);
    }
  }

  try {
    await suite.after(context);
  } catch (error) {
    console.error(`[CLEANUP] ${suite.name}: ${error.stack || error}`);
    context.cleanupErrors.push(`${suite.name}: ${error.message || error}`);
  }

  const logPath = join(logsDir, suite.report.replace('.xlsx', '.log'));
  const report = await writeSuiteReport({
    suite,
    results,
    startedAt: suiteStart,
    durationMs: Date.now() - suiteStartMs,
    reportDir: reportsDir,
    logPath,
    driver: context.driver,
  });
  console.log(`[REPORT] ${report.reportPath}`);
  console.log(`[TOTAL] ${suite.name}: ${report.counts.PASS} passed, ${report.counts.FAIL} failed, ${report.counts.BLOCKED} blocked, ${report.counts['NOT EXECUTED']} not executed`);
  return { suite: suite.name, results, counts: report.counts, durationMs: Date.now() - suiteStartMs };
}

async function main() {
  await Promise.all([mkdir(reportsDir, { recursive: true }), mkdir(screenshotsDir, { recursive: true }), mkdir(logsDir, { recursive: true })]);
  const selectedName = requestedSuite();
  const selectedCaseId = requestedCaseId();
  const repeat = requestedRepeat();
  if (repeat > 1 && !selectedCaseId) throw new Error('--repeat only works together with --case-id');
  const caseSuite = selectedCaseId && suites.find((suite) => suite.cases.some((testCase) => testCase.id === selectedCaseId));
  if (selectedCaseId && !caseSuite) throw new Error(`Unknown test case ID: ${selectedCaseId}`);
  if (selectedName && selectedCaseId && caseSuite.name !== selectedName) throw new Error(`Case ${selectedCaseId} does not belong to suite ${selectedName}`);
  const selectedSuites = selectedCaseId ? [caseSuite] : selectedName ? suites.filter((suite) => suite.name === selectedName) : suites;
  const backendPort = await findFreePort();
  const frontendPort = await findFreePort();
  const backendBaseUrl = process.env.VITASYNC_API_BASE_URL || `http://127.0.0.1:${backendPort}`;
  const frontendBaseUrl = process.env.VITASYNC_WEB_BASE_URL || `http://127.0.0.1:${frontendPort}`;
  const fallbackDatabase = join(reportsDir, 'selenium-e2e.sqlite');
  const databaseUrl = process.env.DATABASE_URL || `sqlite:///${fallbackDatabase}`;
  const localVenvPython = join(backendDir, process.platform === 'win32' ? 'venv/Scripts/python.exe' : 'venv/bin/python');
  const python = process.env.PYTHON || (existsSync(localVenvPython) ? localVenvPython : 'python3');
  const backend = spawnLogged(python, ['app.py'], {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: databaseUrl, PORT: new URL(backendBaseUrl).port || '5000', FLASK_DEBUG: '0' },
  });
  const frontend = spawnLogged('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', String(frontendPort), '--strictPort'], {
    cwd: projectDir,
    env: { ...process.env, API_PROXY_TARGET: backendBaseUrl },
  });

  const context = {
    apiBaseUrl: backendBaseUrl,
    baseUrl: frontendBaseUrl,
    cleanupUserIds: new Set(),
    cleanupErrors: [],
    driver: null,
    maxConsecutiveFailures: repeat > 1 ? 5 : 0,
  };
  const suiteRuns = [];
  const startupFailures = [];

  try {
    await waitForService(`${backendBaseUrl}/health`, backend, 'Flask backend');
    await waitForService(frontendBaseUrl, frontend, 'Vite frontend');
    context.driver = await new Builder().forBrowser('chrome').setChromeOptions(buildChromeOptions()).build();
    await context.driver.manage().setTimeouts({ implicit: 0, pageLoad: 30000, script: 30000 });

    for (const suite of selectedSuites) {
      const matched = selectedCaseId ? suite.cases.filter((testCase) => testCase.id === selectedCaseId) : suite.cases;
      const casesToRun = repeat > 1
        ? Array.from({ length: repeat }, (_, i) => ({ ...matched[0], id: `${matched[0].id}-R${String(i + 1).padStart(3, '0')}` }))
        : matched;
      suiteRuns.push(await runSuite(context, suite, casesToRun));
    }
    if (suiteRuns.length) {
      const combined = await writeCombinedReport({
        suiteRuns,
        startedAt: new Date(Date.now() - suiteRuns.reduce((sum, run) => sum + run.durationMs, 0)),
        durationMs: suiteRuns.reduce((sum, run) => sum + run.durationMs, 0),
        reportDir: reportsDir,
        driver: context.driver,
      });
      console.log(`[REPORT] ${combined.reportPath}`);
    }
  } catch (error) {
    startupFailures.push(error.stack || error.message || String(error));
    console.error(`[STARTUP FAIL] ${error.stack || error}`);
  } finally {
    if (context.driver) {
      await closeCdpConnection(context.driver).catch((error) => context.cleanupErrors.push(`DevTools cleanup: ${error.message}`));
      await context.driver.quit().catch((error) => context.cleanupErrors.push(`Chrome cleanup: ${error.message}`));
    }
    for (const userId of context.cleanupUserIds) await deleteApiUser(context, userId);
    backend.child.kill('SIGTERM');
    frontend.child.kill('SIGTERM');
    await Promise.all([backend.child, frontend.child].map((child) => once(child, 'exit').catch(() => {})));

    const logLines = [
      'VitaSync Selenium E2E execution',
      `Started: ${new Date().toISOString()}`,
      `Frontend: ${frontendBaseUrl}`,
      `Backend: ${backendBaseUrl}`,
      `Database: ${databaseUrl.startsWith('sqlite:') ? 'isolated SQLite file' : 'configured database service'}`,
      `Suites selected: ${selectedSuites.map((suite) => suite.name).join(', ')}`,
      ...suiteRuns.map((run) => `${run.suite}: ${run.counts.PASS} PASS, ${run.counts.FAIL} FAIL, ${run.counts.BLOCKED} BLOCKED, ${run.counts['NOT EXECUTED']} NOT EXECUTED (${(run.durationMs / 1000).toFixed(2)}s)`),
      ...startupFailures.map((failure) => `STARTUP FAILURE: ${failure}`),
      ...context.cleanupErrors.map((failure) => `CLEANUP FAILURE: ${failure}`),
    ];
    await writeFile(join(logsDir, 'run-all.log'), `${logLines.join('\n')}\n`, 'utf8');
    for (const suite of selectedSuites) {
      const suiteLog = join(logsDir, suite.report.replace('.xlsx', '.log'));
      try {
        const content = await import('node:fs/promises').then(({ readFile }) => readFile(suiteLog, 'utf8'));
        await writeFile(suiteLog, `${content}\n\n${logLines.join('\n')}\n`, 'utf8');
      } catch {
        // A suite report may not exist when Chrome or a service fails during startup.
      }
    }
  }

  const failures = suiteRuns.reduce((sum, run) => sum + run.counts.FAIL, 0);
  const blocked = suiteRuns.reduce((sum, run) => sum + run.counts.BLOCKED, 0);
  const notExecuted = suiteRuns.reduce((sum, run) => sum + run.counts['NOT EXECUTED'], 0);
  if (startupFailures.length || context.cleanupErrors.length || failures || blocked || notExecuted) process.exitCode = 1;
  console.log(`\nCompleted ${suiteRuns.length} suite(s): ${suiteRuns.reduce((sum, run) => sum + run.results.length, 0)} cases, ${failures} failed, ${blocked} blocked, ${notExecuted} not executed.`);
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});