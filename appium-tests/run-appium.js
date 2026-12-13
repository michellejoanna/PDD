// Appium Android E2E: cold launch reaches the login screen, run REPEAT times.
import { appendFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { remote } from 'webdriverio';
import { writeRepeatReport } from './repeat-report.js';

const here = dirname(fileURLToPath(import.meta.url));
const REPEAT = Number(process.env.REPEAT || 400);
const APP_PACKAGE = 'com.simats.vitasync';
const APK = resolve(process.env.APK_PATH || join(here, '../VitaSync_frontend/app/build/outputs/apk/debug/app-debug.apk'));
const screenshotsDir = join(here, 'screenshots');
// Stop before the GitHub job limit so the Excel report is always written.
const MAX_MINUTES = Number(process.env.MAX_MINUTES || 120);
const deadline = Date.now() + MAX_MINUTES * 60000;
let stopReason = '';
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => { stopReason = `Stopped by ${signal} (job cancelled)`; console.error(`[STOP] ${signal}: finishing and writing the report`); });
}

function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(timer)),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} took longer than ${ms / 1000}s`)), ms); }),
  ]);
}

const testCase = {
  id: 'APP001',
  module: 'Authentication',
  scenario: 'Cold launch shows the login screen',
  description: 'Force-stop and relaunch the VitaSync app, wait for the splash to finish, and confirm the login screen is shown.',
  preconditions: 'Android emulator is running; the debug APK is installed by Appium with permissions granted.',
  steps: '1. Terminate com.simats.vitasync. 2. Launch it. 3. Wait for "Welcome Back". 4. Confirm the Email field and Login button are visible.',
  testData: { appPackage: APP_PACKAGE },
  expectedResult: '"Welcome Back", the Email field and the Login button are displayed within 20 seconds.',
};

const byText = (text) => `android=new UiSelector().text("${text}")`;

await mkdir(screenshotsDir, { recursive: true });
const results = [];
const startedAt = new Date();
const t0 = performance.now();
let driver = null;
try {
  // Installing the 160 MB APK and the UiAutomator2 server can be slow on CI, but never unbounded.
  driver = await withTimeout(remote({
    hostname: process.env.APPIUM_HOST || '127.0.0.1',
    port: Number(process.env.APPIUM_PORT || 4723),
    logLevel: 'error',
    connectionRetryTimeout: 90000,
    connectionRetryCount: 1,
    capabilities: {
      platformName: 'Android',
      'appium:automationName': 'UiAutomator2',
      'appium:app': APK,
      'appium:appPackage': APP_PACKAGE,
      'appium:autoGrantPermissions': true,
      'appium:newCommandTimeout': 300,
      'appium:uiautomator2ServerInstallTimeout': 120000,
      'appium:uiautomator2ServerLaunchTimeout': 120000,
      'appium:adbExecTimeout': 120000,
      'appium:androidInstallTimeout': 300000,
    },
  }), 8 * 60000, 'Starting the Appium session');
} catch (error) {
  stopReason = `Appium session could not start: ${error.message}`;
  console.error(`[SESSION FAIL] ${error.stack || error}`);
  results.push({ iteration: 1, status: 'FAIL', durationMs: Math.round(performance.now() - t0), actual: 'Appium session did not start, so the app was not launched.', error: error.message });
}

try {
  for (let iteration = 1; driver && iteration <= REPEAT; iteration++) {
    if (!stopReason && Date.now() > deadline) stopReason = `Time budget of ${MAX_MINUTES} minutes used up`;
    if (stopReason) break;
    const start = performance.now();
    try {
      await withTimeout(driver.terminateApp(APP_PACKAGE), 60000, 'terminateApp');
      await withTimeout(driver.activateApp(APP_PACKAGE), 60000, 'activateApp');
      await driver.$(byText('Welcome Back')).waitForDisplayed({ timeout: 20000 });
      const email = await driver.$(byText('Email')).isDisplayed();
      const login = await driver.$(byText('Login')).isDisplayed();
      if (!email || !login) throw new Error(`Email visible: ${email}, Login visible: ${login}`);
      results.push({ iteration, status: 'PASS', durationMs: Math.round(performance.now() - start), actual: 'Login screen shown with Email field and Login button.', error: '' });
    } catch (error) {
      const shot = join(screenshotsDir, `app001-r${iteration}.png`);
      await withTimeout(driver.saveScreenshot(shot), 15000, 'Screenshot').catch(() => {});
      results.push({ iteration, status: 'FAIL', durationMs: Math.round(performance.now() - start), actual: 'Login screen not reached.', error: error.message });
    }
    if (iteration % 25 === 0) {
      const passed = results.filter((r) => r.status === 'PASS').length;
      console.log(`[PROGRESS] APP001 ${iteration}/${REPEAT} done, ${passed} passed, ${iteration - passed} failed, ${((performance.now() - t0) / 60000).toFixed(1)} min elapsed`);
    }
  }
} finally {
  if (driver) await withTimeout(driver.deleteSession(), 30000, 'deleteSession').catch(() => {});
}

const file = join(here, 'reports', 'appium-e2e-report.xlsx');
const { passed, failed, stats } = await writeRepeatReport({
  file,
  section: 'Appium Android E2E',
  testCase,
  results,
  startedAt,
  durationMs: performance.now() - t0,
  extraSummary: [
    { metric: 'Planned repetitions', result: REPEAT },
    { metric: 'Stopped early', result: stopReason || 'No' },
    { metric: 'APK', result: APK },
  ],
});
console.log(`APP001: ${passed}/${results.length} passed, ${failed} failed | avg ${stats.avg}ms max ${stats.max}ms`);
console.log(`[REPORT] ${file}`);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `### ${testCase.id} ${testCase.scenario}\n${passed}/${results.length} passed, ${failed} failed, avg ${stats.avg} ms, max ${stats.max} ms\n`);
if (stopReason) console.error(`[STOPPED] ${stopReason} after ${results.length}/${REPEAT} repetitions`);
if (failed || stopReason) process.exitCode = 1;
// Open WebDriver sockets must not keep the CI step alive once the report is written.
process.exit();
