// Appium Android E2E: cold launch reaches the login screen, run REPEAT times.
import { appendFile, writeFile } from 'node:fs/promises';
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
// Stop early when the emulator is clearly broken, instead of failing for hours.
const MAX_CONSECUTIVE_FAILURES = Number(process.env.MAX_CONSECUTIVE_FAILURES || 10);
let consecutiveFailures = 0;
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

// On slow CI emulators Android sometimes shows "<app> isn't responding" for its own launcher.
// That dialog covers VitaSync; tap "Wait" so the check sees the real screen. Returns the dialog title.
async function dismissSystemDialog(driver) {
  const wait = await driver.$('id=android:id/aerr_wait');
  if (!(await wait.isExisting().catch(() => false))) return '';
  const title = await driver.$('id=android:id/alertTitle').getText().catch(() => 'System dialog');
  await wait.click().catch(() => {});
  return title;
}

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
      const dismissed = [];
      const before = await dismissSystemDialog(driver);
      if (before) dismissed.push(before);
      await withTimeout(driver.terminateApp(APP_PACKAGE), 60000, 'terminateApp');
      await withTimeout(driver.activateApp(APP_PACKAGE), 60000, 'activateApp');
      const welcome = await driver.$(byText('Welcome Back'));
      if (!(await welcome.waitForDisplayed({ timeout: 20000 }).catch(() => false))) {
        // One retry, only when a system dialog was covering the app.
        const during = await dismissSystemDialog(driver);
        if (!during) throw new Error('"Welcome Back" was not displayed within 20s');
        dismissed.push(during);
        await welcome.waitForDisplayed({ timeout: 10000 });
      }
      const email = await driver.$(byText('Email')).isDisplayed();
      const login = await driver.$(byText('Login')).isDisplayed();
      if (!email || !login) throw new Error(`Email visible: ${email}, Login visible: ${login}`);
      const note = dismissed.length ? ` Dismissed Android dialog: ${dismissed.join('; ')}.` : '';
      consecutiveFailures = 0;
      results.push({ iteration, status: 'PASS', durationMs: Math.round(performance.now() - start), actual: `Login screen shown with Email field and Login button.${note}`, error: '' });
    } catch (error) {
      const shot = join(screenshotsDir, `app001-r${iteration}.png`);
      const durationMs = Math.round(performance.now() - start);
      await withTimeout(driver.saveScreenshot(shot), 15000, 'Screenshot').catch(() => {});
      // Record what was on screen instead, so the report says why the login screen was missing.
      const onScreen = await withTimeout(driver.getCurrentActivity(), 10000, 'Current activity')
        .then((activity) => `on screen: ${activity}`).catch(() => 'on screen: unknown');
      if (consecutiveFailures < 3) {
        await withTimeout(driver.getPageSource(), 15000, 'Page source')
          .then((xml) => writeFile(join(screenshotsDir, `app001-r${iteration}.xml`), xml)).catch(() => {});
      }
      results.push({ iteration, status: 'FAIL', durationMs, actual: `Login screen not reached (${onScreen}).`, error: error.message });
      console.error(`[FAIL] APP001 run ${iteration}: ${error.message.split('\n')[0]} | ${onScreen}`);
      consecutiveFailures++;
      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) stopReason = `Stopped after ${consecutiveFailures} failures in a row`;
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
