// Appium Android E2E: one passing case (cold launch reaches the login screen) repeated REPEAT times.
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
const driver = await remote({
  hostname: process.env.APPIUM_HOST || '127.0.0.1',
  port: Number(process.env.APPIUM_PORT || 4723),
  logLevel: 'error',
  capabilities: {
    platformName: 'Android',
    'appium:automationName': 'UiAutomator2',
    'appium:app': APK,
    'appium:appPackage': APP_PACKAGE,
    'appium:autoGrantPermissions': true,
    'appium:newCommandTimeout': 300,
    'appium:uiautomator2ServerInstallTimeout': 120000,
    'appium:adbExecTimeout': 120000,
  },
});

const results = [];
const startedAt = new Date();
const t0 = performance.now();
try {
  for (let iteration = 1; iteration <= REPEAT; iteration++) {
    const start = performance.now();
    try {
      await driver.terminateApp(APP_PACKAGE);
      await driver.activateApp(APP_PACKAGE);
      await driver.$(byText('Welcome Back')).waitForDisplayed({ timeout: 20000 });
      const email = await driver.$(byText('Email')).isDisplayed();
      const login = await driver.$(byText('Login')).isDisplayed();
      if (!email || !login) throw new Error(`Email visible: ${email}, Login visible: ${login}`);
      results.push({ iteration, status: 'PASS', durationMs: Math.round(performance.now() - start), actual: 'Login screen shown with Email field and Login button.', error: '' });
    } catch (error) {
      const shot = join(screenshotsDir, `app001-r${iteration}.png`);
      await driver.saveScreenshot(shot).catch(() => {});
      results.push({ iteration, status: 'FAIL', durationMs: Math.round(performance.now() - start), actual: 'Login screen not reached.', error: error.message });
    }
    if (iteration % 25 === 0) console.log(`APP001 progress: ${iteration}/${REPEAT}`);
  }
} finally {
  await driver.deleteSession().catch(() => {});
}

const file = join(here, 'reports', 'appium-e2e-report.xlsx');
const { passed, failed, stats } = await writeRepeatReport({
  file,
  section: 'Appium Android E2E',
  testCase,
  results,
  startedAt,
  durationMs: performance.now() - t0,
  extraSummary: [{ metric: 'APK', result: APK }],
});
console.log(`APP001: ${passed}/${results.length} passed, ${failed} failed | avg ${stats.avg}ms max ${stats.max}ms`);
console.log(`[REPORT] ${file}`);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `### ${testCase.id} ${testCase.scenario}\n${passed}/${results.length} passed, ${failed} failed, avg ${stats.avg} ms, max ${stats.max} ms\n`);
if (failed) process.exitCode = 1;
