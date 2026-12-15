// Appium Android E2E: 300 distinct scenarios on the VitaSync app's login and signup screens.
// They check the app's own input rules (name, email, password, confirmation), so no backend is needed.
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { remote } from 'webdriverio';
import { runScenarios, writeScenarioReport } from './scenario-report.js';

const here = dirname(fileURLToPath(import.meta.url));
const APP_PACKAGE = 'com.simats.vitasync';
const APK = resolve(process.env.APK_PATH || join(here, '../VitaSync_frontend/app/build/outputs/apk/debug/app-debug.apk'));
const screenshotsDir = join(here, 'screenshots');
// Stop before the GitHub job limit so the Excel report is always written.
const MAX_MINUTES = Number(process.env.MAX_MINUTES || 120);
// Stop early when the emulator is clearly broken, instead of failing for hours.
const MAX_CONSECUTIVE_FAILURES = Number(process.env.MAX_CONSECUTIVE_FAILURES || 10);

function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(timer)),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} took longer than ${ms / 1000}s`)), ms); }),
  ]);
}

const byText = (text) => `android=new UiSelector().text(${JSON.stringify(text)})`;
const field = (index) => `android=new UiSelector().className("android.widget.EditText").instance(${index})`;
const FIELDS = { name: 0, email: 1, password: 2, confirm: 3 };
const MSG = {
  name: 'Only letters, no spaces allowed.',
  email: 'Must be @gmail.com, @saveetha.com, or @mail.com',
  password: '6-8 Characters', // first line of the password checklist, shown only while the password is invalid
  confirm: 'Passwords do not match.',
};

// On slow CI emulators Android sometimes shows "<app> isn't responding" for its own launcher.
// That dialog covers VitaSync; tap "Wait" so the check sees the real screen. Returns the dialog title.
async function dismissSystemDialog(driver) {
  const wait = await driver.$('id=android:id/aerr_wait');
  if (!(await wait.isExisting().catch(() => false))) return '';
  const title = await driver.$('id=android:id/alertTitle').getText().catch(() => 'System dialog');
  await wait.click().catch(() => {});
  return title;
}

async function shown(driver, selector, timeout = 5000) {
  return driver.$(selector).waitForDisplayed({ timeout }).then(() => true, () => false);
}

async function launchToLogin(ctx) {
  const { driver } = ctx;
  await dismissSystemDialog(driver);
  await withTimeout(driver.terminateApp(APP_PACKAGE), 60000, 'terminateApp');
  await withTimeout(driver.activateApp(APP_PACKAGE), 60000, 'activateApp');
  if (!(await shown(driver, byText('Welcome Back'), 20000))) {
    const dialog = await dismissSystemDialog(driver);
    if (!dialog || !(await shown(driver, byText('Welcome Back'), 10000))) throw new Error('"Welcome Back" was not displayed within 20s');
  }
  ctx.filled = {};
}

async function openSignup(ctx) {
  await ctx.driver.$(byText('Signup')).click();
  if (!(await shown(ctx.driver, byText('Create Account'), 10000))) throw new Error('"Create Account" did not open');
  ctx.filled = {};
}

// Puts the signup screen in a known state: only the given fields hold text.
async function setFields(ctx, values) {
  const { driver } = ctx;
  if (!(await driver.$(byText('Create Account')).isDisplayed().catch(() => false))) {
    await launchToLogin(ctx);
    await openSignup(ctx);
  }
  for (const name of Object.keys(ctx.filled)) {
    if (!(name in values)) {
      await typeExactly(driver, name, '');
      delete ctx.filled[name];
    }
  }
  for (const [name, value] of Object.entries(values)) {
    if (ctx.filled[name] === value) continue;
    await typeExactly(driver, name, value);
    ctx.filled[name] = value;
  }
}

// Replaces the field's text in one step and reads it back: a plain clear-then-type sometimes left the
// old text in place on CI, so "a@gmail.com" + "b@mail.com" became one value.
async function typeExactly(driver, name, value) {
  const isPassword = name === 'password' || name === 'confirm';
  const expected = isPassword ? '•'.repeat(value.length) : value;
  let seen = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const input = await driver.$(field(FIELDS[name]));
    await driver.execute('mobile: replaceElementValue', { elementId: input.elementId, text: value });
    seen = await input.getText();
    if (seen === expected) return;
  }
  throw new Error(`${name} field holds ${JSON.stringify(seen)} instead of ${JSON.stringify(expected)}`);
}

async function expectMessage(ctx, message, present) {
  if (present) {
    if (!(await shown(ctx.driver, byText(message)))) throw new Error(`Expected "${message}" but it was not shown`);
    return `Shown: "${message}"`;
  }
  // The field text is already verified, so the message must go within a moment of the redraw.
  const gone = await ctx.driver.$(byText(message)).waitForDisplayed({ timeout: 3000, reverse: true }).then(() => true, () => false);
  if (!gone) throw new Error(`"${message}" was shown for a valid value`);
  return 'No error shown';
}

// ---- Catalogue ---------------------------------------------------------------------------
const scenarios = [];
const add = (prefix, s) => {
  const n = scenarios.filter((x) => x.id.startsWith(prefix)).length + 1;
  scenarios.push({ id: `${prefix}${String(n).padStart(3, '0')}`, preconditions: 'Android emulator running; VitaSync debug APK installed by Appium.', ...s });
};

add('NAV', {
  module: 'Launch and navigation', scenario: 'Cold launch shows the login screen',
  description: 'Force-stop and relaunch VitaSync; after the splash the login screen appears.',
  steps: 'Terminate the app; launch it; wait for Welcome Back; check the Email field and Login button.',
  testData: { appPackage: APP_PACKAGE }, expectedResult: 'Welcome Back, Email and Login are visible within 20 seconds.',
  run: async (ctx) => {
    await launchToLogin(ctx);
    for (const text of ['Email', 'Login', 'Signup']) if (!(await shown(ctx.driver, byText(text)))) throw new Error(`${text} not visible`);
    return 'Login screen with Email, Login and Signup';
  },
});
add('NAV', {
  module: 'Launch and navigation', scenario: 'Signup link opens Create Account',
  description: 'Tap Signup on the login screen.', steps: 'Tap Signup; wait for Create Account; check the four fields.',
  testData: {}, expectedResult: 'Create Account with Full Name, Email, Password and Confirm Password fields.',
  run: async (ctx) => {
    await openSignup(ctx);
    for (const text of ['Full Name (No spaces)', 'Password', 'Confirm Password']) if (!(await shown(ctx.driver, byText(text)))) throw new Error(`${text} not visible`);
    return 'Create Account with all four fields';
  },
});
add('NAV', {
  module: 'Launch and navigation', scenario: 'Login link returns to the login screen',
  description: 'Tap Login on the Create Account screen.', steps: 'Tap Login; wait for Welcome Back.',
  testData: {}, expectedResult: 'Welcome Back is shown again.',
  run: async (ctx) => {
    await ctx.driver.$(byText('Login')).click();
    if (!(await shown(ctx.driver, byText('Welcome Back'), 10000))) throw new Error('Welcome Back not shown');
    await openSignup(ctx);
    return 'Returned to Welcome Back, then reopened Create Account for the next checks';
  },
});

const ticks = (fieldName) => fieldName === 'name' || fieldName === 'email';
const fieldCase = (prefix, module, fieldName, label, value, valid, data = {}) => add(prefix, {
  module,
  scenario: `${label} "${value}" is ${valid ? 'accepted' : 'rejected'}`,
  description: `Type ${JSON.stringify(value)} into ${label} on Create Account.`,
  steps: `Enter the value; read the message under the field${valid && ticks(fieldName) ? ' and the Valid tick' : ''}.`,
  testData: { [fieldName]: value, ...data },
  expectedResult: valid ? `No error${ticks(fieldName) ? '; the Valid tick is shown' : ''}.` : `"${MSG[fieldName]}" is shown.`,
  run: async (ctx) => {
    await setFields(ctx, { [fieldName]: value });
    const result = await expectMessage(ctx, MSG[fieldName], !valid);
    if (!(valid && ticks(fieldName))) return result;
    if (!(await shown(ctx.driver, '~Valid', 3000))) throw new Error('Valid tick not shown');
    return `${result}; Valid tick shown`;
  },
});

// Names: letters only, no spaces (70).
const people = ['Priya', 'Arjun', 'Kavya', 'Rahul', 'Meena'];
const badNameForms = [(b) => `${b}1`, (b) => `${b} Kumar`, (b) => `${b}-Rao`, (b) => `${b}'s`, (b) => `${b}.K`, (b) => `${b}_K`, (b) => `${b}@`, (b) => `${b}#1`, (b) => ` ${b}`];
people.forEach((b) => badNameForms.forEach((f) => fieldCase('NAM', 'Signup: full name', 'name', 'Full name', f(b), false)));
['Ananya', 'Vikram', 'Sneha', 'Karthik', 'Lakshmi', 'Rohan', 'Divya', 'Suresh', 'Aisha', 'Farhan', 'Gowri', 'Harish', 'Ishaan', 'Janani', 'Kiran',
  'Lalitha', 'Mohan', 'Nisha', 'Omkar', 'Pooja', 'MCDONALD', 'lowercase', 'McKenzie', 'Al', 'Venkataramanan'].forEach((n) => fieldCase('NAM', 'Signup: full name', 'name', 'Full name', n, true));

// Emails: only gmail.com, saveetha.com and mail.com (100).
const locals = ['priya', 'arjun.k', 'kavya_r', 'rahul+fit', 'meena99'];
['@yahoo.com', '@gmail.co', '@gmail', '@saveetha.edu', '@mail.org', '@outlook.com', ' @gmail.com', '@@gmail.com', '@gmail.com.in', '@hotmail.com', '@gmailcom', '.gmail.com']
  .forEach((tail) => locals.forEach((l) => fieldCase('EML', 'Signup: email', 'email', 'Email', `${l}${tail}`, false)));
['priya', 'arjun.k', 'kavya_r', 'rahul+fit', 'meena99', 's.devi', 'user-01', 'x', 'a.b.c', 'test%1']
  .forEach((l) => ['gmail.com', 'saveetha.com', 'mail.com', 'GMAIL.COM'].forEach((d) => fieldCase('EML', 'Signup: email', 'email', 'Email', `${l}@${d}`, true)));

// Passwords: 6-8 characters, upper, lower, digit, special, no spaces (87).
['!', '@', '#', '$', '%', '^', '&', '*', '~', '-', '_', '+', '=', '?', '.', ',', ';', ':', '/', '|']
  .forEach((sp) => fieldCase('PWD', 'Signup: password', 'password', 'Password', `Ab1${sp}xy`, true, { rule: 'valid, 6 characters' }));
['Fit9!abc', 'Run7@go', 'Yog4#ax', 'Swim2$e', 'Walk8%ab', 'Lift5^up', 'Gym3&now', 'Zen6*ok', 'Cal1(x)', 'Pro9)in']
  .forEach((p) => fieldCase('PWD', 'Signup: password', 'password', 'Password', p, true, { rule: `valid, ${p.length} characters` }));
const badPasswords = {
  'too short': ['Ab1!x', 'Zy2@q', 'Mn3#r', 'Pq4$s', 'Tr5%u', 'Uv6^w', 'Wx7&y', 'Kl8*m'],
  'too long': ['Abc1!defg', 'Zyx2@wvut', 'Mno3#pqrs', 'Pqr4$stuv', 'Tuv5%wxyz', 'Hij6^klmn', 'Def7&ghij', 'Rst8*uvwx'],
  'no uppercase': ['abc1!de', 'xyz2@uv', 'mno3#pq', 'fit4$go', 'run5%up', 'gym6^ok', 'zen7&ab', 'cal8*xy'],
  'no lowercase': ['ABC1!DE', 'XYZ2@UV', 'MNO3#PQ', 'FIT4$GO', 'RUN5%UP', 'GYM6^OK', 'ZEN7&AB', 'CAL8*XY'],
  'no digit': ['Abc!def', 'Xyz@uvw', 'Mno#pqr', 'Fit$goo', 'Run%upp', 'Gym^okk', 'Zen&abc', 'Cal*xyz'],
  'no special character': ['Abc1def', 'Xyz2uvw', 'Mno3pqr', 'Fit4goo', 'Run5upp', 'Gym6okk', 'Zen7abc', 'Cal8xyz'],
  'contains a space': ['Ab1! xy', 'Zy2@ qw', 'Mn 3#rs', 'Pq4$ st', ' Tr5%uv', 'Uv6^wx ', 'Wx7& yz', 'Kl8* mn', 'A b1!cd'],
};
Object.entries(badPasswords).forEach(([rule, list]) => list.forEach((p) => fieldCase('PWD', 'Signup: password', 'password', 'Password', p, false, { rule })));

// Confirm password: must equal the password (40).
const confirmPairs = [
  ...['Vita1!ab', 'Fit9!abc', 'Run7@go', 'Yog4#ax', 'Swim2$e', 'Walk8%ab', 'Lift5^up', 'Gym3&now', 'Zen6*ok', 'Ab1!xy', 'Cd2@zw', 'Ef3#uv', 'Gh4$st',
    'Ij5%qr', 'Kl6^op', 'Mn7&kl', 'Op8*ij', 'Qr9?gh', 'St1~ef', 'Uv2-cd'].map((p) => [p, p]),
  ['Vita1!ab', 'Vita1!ac'], ['Vita1!ab', 'vita1!ab'], ['Vita1!ab', 'Vita1!a'], ['Vita1!ab', 'Vita1!abc'], ['Vita1!ab', 'Vita2!ab'],
  ['Fit9!abc', 'Fit9@abc'], ['Run7@go', 'Run7@Go'], ['Yog4#ax', 'Yog4#xa'], ['Swim2$e', 'Swim2$'], ['Walk8%ab', 'WALK8%AB'],
  ['Lift5^up', 'Lift5^upp'], ['Gym3&now', 'Gym3&no'], ['Zen6*ok', 'Zen6*0k'], ['Ab1!xy', 'Ab1!yx'], ['Cd2@zw', 'cd2@zw'],
  ['Ef3#uv', 'Ef3#u'], ['Gh4$st', 'Gh4$sT'], ['Ij5%qr', 'Ij5%qrs'], ['Kl6^op', 'K16^op'], ['Mn7&kl', 'Mn7*kl'],
];
confirmPairs.forEach(([password, confirm]) => add('CNF', {
  module: 'Signup: confirm password',
  scenario: `Confirm "${confirm}" for password "${password}" ${password === confirm ? 'matches' : 'does not match'}`,
  description: 'Enter a password, then type the confirmation.',
  steps: 'Enter the password and the confirmation; read the message under Confirm Password.',
  testData: { password, confirm },
  expectedResult: password === confirm ? 'No mismatch message.' : `"${MSG.confirm}" is shown.`,
  run: async (ctx) => {
    await setFields(ctx, { password, confirm });
    return expectMessage(ctx, MSG.confirm, password !== confirm);
  },
}));

if (scenarios.length !== 300 || new Set(scenarios.map((s) => s.scenario)).size !== 300) {
  throw new Error(`Catalogue must hold 300 distinct scenarios, found ${scenarios.length}`);
}
if (process.argv.includes('--list')) {
  console.log(`${scenarios.length} scenarios`);
  process.exit(0);
}

// ---- Run ---------------------------------------------------------------------------------
await mkdir(screenshotsDir, { recursive: true });
const startedAt = new Date();
const t0 = performance.now();
const ctx = { driver: null, filled: {}, stopReason: '', failuresInRow: 0 };
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => { ctx.stopReason = `Stopped by ${signal} (job cancelled)`; console.error(`[STOP] ${signal}: finishing and writing the report`); });
}
let results = [];
try {
  // Installing the APK and the UiAutomator2 server can be slow on CI, but never unbounded.
  // The first session after installing can fail while Appium's helper app is still settling
  // (e.g. "ime enable io.appium.settings/.EmptyIME" exits non-zero); a second try succeeds.
  const startSession = () => withTimeout(remote({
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
      'appium:hideKeyboard': true,
      'appium:newCommandTimeout': 300,
      'appium:uiautomator2ServerInstallTimeout': 120000,
      'appium:uiautomator2ServerLaunchTimeout': 120000,
      'appium:adbExecTimeout': 120000,
      'appium:androidInstallTimeout': 300000,
    },
  }), 8 * 60000, 'Starting the Appium session');
  ctx.driver = await startSession().catch(async (error) => {
    console.error(`[SESSION RETRY] first attempt failed: ${error.message.split('\n')[0].slice(0, 300)}`);
    await new Promise((r) => setTimeout(r, 15000));
    return startSession();
  });
  const tracked = scenarios.map((s) => ({ ...s, run: async (c) => { const r = await s.run(c); c.failuresInRow = 0; return r; } }));
  ({ results } = await runScenarios(tracked, ctx, {
    timeoutMs: 120000,
    deadline: Date.now() + MAX_MINUTES * 60000,
    onFail: async (s) => {
      if (ctx.failuresInRow < 3) {
        await withTimeout(ctx.driver.saveScreenshot(join(screenshotsDir, `${s.id}.png`)), 15000, 'Screenshot').catch(() => {});
        await withTimeout(ctx.driver.getPageSource(), 15000, 'Page source').then((xml) => writeFile(join(screenshotsDir, `${s.id}.xml`), xml)).catch(() => {});
      }
      ctx.failuresInRow++;
      if (ctx.failuresInRow >= MAX_CONSECUTIVE_FAILURES) ctx.stopReason = `Stopped after ${ctx.failuresInRow} failures in a row`;
      ctx.filled = {}; // field contents are unknown after a failure; the next scenario relaunches if needed
      if (!(await ctx.driver.$(byText('Create Account')).isDisplayed().catch(() => false))) {
        await launchToLogin(ctx).then(() => openSignup(ctx)).catch(() => {});
      }
    },
  }));
} catch (error) {
  ctx.stopReason = `Appium session could not start: ${error.message}`;
  console.error(`[SESSION FAIL] ${error.stack || error}`);
  results = scenarios.map((s) => ({ ...s, status: 'NOT EXECUTED', durationMs: 0, actual: '', error: ctx.stopReason }));
} finally {
  if (ctx.driver) await withTimeout(ctx.driver.deleteSession(), 30000, 'deleteSession').catch(() => {});
}

const file = join(here, 'reports', 'appium-e2e-report.xlsx');
const { passed, failed } = await writeScenarioReport({
  file,
  section: 'Appium Android E2E',
  results,
  startedAt,
  durationMs: performance.now() - t0,
  extraSummary: [
    { metric: 'Stopped early', result: ctx.stopReason || 'No' },
    { metric: 'APK', result: APK },
  ],
});
console.log(`APPIUM: ${passed}/${results.length} scenarios passed, ${failed} failed`);
console.log(`[REPORT] ${file}`);
// webdriverio can leave sockets open; exit so CI never waits on them.
process.exit(passed === results.length ? 0 : 1);
