import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { Builder, By, Key, until } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome.js';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectDir = dirname(scriptDir);
const reportDir = join(scriptDir, 'reports');
const reportPath = join(reportDir, 'selenium-e2e-report.xlsx');
const timeoutMs = 15000;

const profile = {
  username: 'vitatester',
  full_name: 'VitaTester',
  phone: '5550100',
  height: '170',
  weight: '68',
  dob: '15/06/1998',
  gender: 'Other',
  nationality: 'Testland',
  region: 'North',
  profile_image: '',
};

const appData = {
  health_score: 87,
  health_score_trend: 3.2,
  streak_days: 14,
  streak: 14,
  net_calories: 1840,
  net_calories_goal: 2200,
  active_burn: 620,
  active_burn_goal: 800,
  daily_steps: 8200,
  daily_steps_goal: 10000,
  ai_feedback: 'Your test health summary is ready.',
  sleep_data: [],
  height: 170,
  weight: 68,
};

const formatTime = (date) => {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const hour12 = hours % 12 || 12;
  return `${hour12}:${minutes} ${hours >= 12 ? 'PM' : 'AM'}`;
};

const mealTime = formatTime(new Date(Date.now() + 60 * 60 * 1000));
const blueprint = {
  nutrition_plan: [
    { food: 'Oatmeal Bowl', description: 'Oats, berries and yogurt', time: mealTime, calories: 420, meal_type: 'breakfast' },
    { food: 'Grilled Lunch Bowl', description: 'Grains, vegetables and protein', time: mealTime, calories: 610, meal_type: 'lunch' },
    { food: 'Salmon Dinner', description: 'Salmon with greens', time: mealTime, calories: 570, meal_type: 'dinner' },
  ],
  logged_foods: [],
  fitness_plan: [
    { exercise: 'Jumping Jacks', target_reps: 20 },
    { exercise: 'Squats', target_reps: 15 },
    { exercise: 'Push-ups', target_reps: 12 },
  ],
  workout_history: [],
  days_active: 0,
  needs_checkin: false,
};

const registeredUsers = new Map();
const observedRequests = [];

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

function createFixtureApi() {
  return createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const route = url.pathname;
    observedRequests.push(`${request.method} ${route}`);

    try {
      if (request.method === 'POST' && route === '/signup') {
        const body = JSON.parse(await readBody(request));
        const user = {
          user_id: '1001',
          name: body.name || body.fullName || body.full_name || 'VitaTester',
          email: body.email,
          password: body.password,
        };
        registeredUsers.set(user.email, user);
        profile.full_name = user.name;
        sendJson(response, 201, { status: 'success', user_id: user.user_id, id: user.user_id, name: user.name, fullName: user.name });
        return;
      }

      if (request.method === 'POST' && route === '/login') {
        const body = JSON.parse(await readBody(request));
        const user = registeredUsers.get(body.email);
        if (!user || user.password !== body.password) {
          sendJson(response, 401, { message: 'Invalid email or password.' });
          return;
        }
        sendJson(response, 200, { status: 'success', user_id: user.user_id, id: user.user_id, name: user.name, full_name: user.name });
        return;
      }

      if (request.method === 'GET' && route === '/get_home_data') {
        sendJson(response, 200, appData);
        return;
      }
      if (request.method === 'GET' && route === '/get_profile') {
        sendJson(response, 200, profile);
        return;
      }
      if (request.method === 'GET' && route === '/get_blueprint') {
        sendJson(response, 200, blueprint);
        return;
      }
      if (request.method === 'GET' && route === '/get_active_goal') {
        sendJson(response, 200, { status: 'success', goal_type: 'Weight Loss', target_value: 65, is_achieved: false });
        return;
      }

      if (request.method === 'POST') {
        await readBody(request);
        const responses = {
          '/update_profile': { status: 'success', message: 'Profile updated successfully!' },
          '/ai_chat': { response: 'Your test AI response is ready.' },
          '/change_password': { status: 'success', message: 'Password updated successfully!' },
          '/log_workout': { status: 'success', message: 'Workout logged.' },
          '/analyze_food': { status: 'success', message: 'Meal analyzed.' },
          '/delete_account': { status: 'success', message: 'Account deleted.' },
          '/check_feasibility': { is_feasible: true, message: 'Goal is feasible.' },
          '/cancel_goal': { status: 'success' },
          '/weekly_update': { goal_achieved: false },
        };
        if (responses[route]) {
          sendJson(response, 200, responses[route]);
          return;
        }
      }

      sendJson(response, 404, { message: `No fixture route for ${request.method} ${route}` });
    } catch (error) {
      sendJson(response, 500, { message: error.message || 'Fixture API error.' });
    }
  });
}

async function findFreePort() {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function waitForHttp(url, child) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 30000) {
    if (child.exitCode !== null) throw new Error('Vite exited before it became ready.');
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The dev server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Timed out waiting for Vite to start.');
}

async function waitForText(driver, text) {
  const element = await driver.wait(until.elementLocated(By.xpath(`//*[normalize-space()=${JSON.stringify(text)}]`)), timeoutMs);
  await driver.wait(until.elementIsVisible(element), timeoutMs);
  return element;
}

async function clickText(driver, text) {
  const literal = JSON.stringify(text);
  let element;
  for (const tag of ['button', 'a', 'span', 'div']) {
    const matches = await driver.findElements(By.xpath(`//${tag}[normalize-space(.)=${literal}]`));
    if (matches.length) {
      [element] = matches;
      break;
    }
  }
  if (!element) throw new Error(`No actionable element found with text: ${text}`);
  await driver.wait(until.elementIsVisible(element), timeoutMs);
  await driver.wait(until.elementIsEnabled(element), timeoutMs);
  await element.click();
  return element;
}

async function fillAfterLabel(driver, label, value) {
  const input = await driver.wait(
    until.elementLocated(By.xpath(`//label[normalize-space()=${JSON.stringify(label)}]/following::input[1]`)),
    timeoutMs,
  );
  const selectAllKey = process.platform === 'darwin' ? Key.COMMAND : Key.CONTROL;
  await input.click();
  await input.sendKeys(Key.chord(selectAllKey, 'a'), value);
  return input;
}

async function writeReport(results, startedAt, baseUrl) {
  await mkdir(reportDir, { recursive: true });
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'VitaSync Selenium E2E';
  workbook.created = new Date();

  const passed = results.filter((result) => result.status === 'PASS').length;
  const failed = results.length - passed;
  const summary = workbook.addWorksheet('Summary');
  summary.columns = [
    { header: 'Metric', key: 'metric', width: 28 },
    { header: 'Result', key: 'result', width: 54 },
  ];
  summary.addRows([
    { metric: 'Application', result: 'VitaSync web frontend' },
    { metric: 'Execution started', result: startedAt.toISOString() },
    { metric: 'Execution completed', result: new Date().toISOString() },
    { metric: 'Base URL', result: baseUrl },
    { metric: 'Browser', result: 'Google Chrome (headless)' },
    { metric: 'Total scenarios', result: results.length },
    { metric: 'Passed', result: passed },
    { metric: 'Failed', result: failed },
    { metric: 'Pass rate', result: results.length ? `${((passed / results.length) * 100).toFixed(1)}%` : '0%' },
    { metric: 'Failure evidence', result: 'Screenshots are saved next to this workbook.' },
  ]);
  summary.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  summary.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF263238' } };
  summary.views = [{ state: 'frozen', ySplit: 1 }];

  const details = workbook.addWorksheet('Test Results');
  details.columns = [
    { header: 'ID', key: 'id', width: 10 },
    { header: 'Scenario', key: 'name', width: 48 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Duration (ms)', key: 'durationMs', width: 18 },
    { header: 'Details', key: 'details', width: 72 },
    { header: 'Screenshot', key: 'screenshot', width: 48 },
  ];
  details.addRows(results.map((result, index) => ({ id: `E2E-${String(index + 1).padStart(3, '0')}`, ...result })));
  details.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  details.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF263238' } };
  details.autoFilter = { from: 'A1', to: 'F1' };
  details.views = [{ state: 'frozen', ySplit: 1 }];
  details.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    row.getCell('status').font = { bold: true, color: { argb: row.getCell('status').value === 'PASS' ? 'FF137333' : 'FFB3261E' } };
    row.alignment = { vertical: 'top', wrapText: true };
  });

  await workbook.xlsx.writeFile(reportPath);
}

async function main() {
  const startedAt = new Date();
  const api = createFixtureApi();
  api.listen(0, '127.0.0.1');
  await once(api, 'listening');
  const apiPort = api.address().port;
  const webPort = await findFreePort();
  const baseUrl = `http://127.0.0.1:${webPort}`;
  const vite = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1', '--port', String(webPort), '--strictPort'], {
    cwd: projectDir,
    env: { ...process.env, API_PROXY_TARGET: `http://127.0.0.1:${apiPort}` },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let viteOutput = '';
  vite.stdout.on('data', (chunk) => { viteOutput += chunk.toString(); });
  vite.stderr.on('data', (chunk) => { viteOutput += chunk.toString(); });

  let driver;
  const results = [];
  try {
    await waitForHttp(baseUrl, vite);
    const options = new chrome.Options().addArguments('--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--window-size=1440,1000');
    driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();
    await driver.manage().setTimeouts({ implicit: 0, pageLoad: timeoutMs, script: timeoutMs });

    const runCase = async (name, action) => {
      const caseStarted = Date.now();
      let result;
      try {
        await action();
        result = { name, status: 'PASS', durationMs: Date.now() - caseStarted, details: 'All expected browser and application checks passed.', screenshot: '' };
      } catch (error) {
        const screenshot = join(reportDir, `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-failure.png`);
        try {
          await mkdir(reportDir, { recursive: true });
          await writeFile(screenshot, await driver.takeScreenshot(), 'base64');
        } catch {
          // Keep the original assertion failure in the report.
        }
        result = {
          name,
          status: 'FAIL',
          durationMs: Date.now() - caseStarted,
          details: `${error.stack || error.message || String(error)}\nFixture requests: ${observedRequests.join(', ')}`,
          screenshot: screenshot,
        };
      }
      results.push(result);
      console.log(`${result.status}: ${name}${result.status === 'FAIL' ? ` - ${result.details.split('\n')[0]}` : ''}`);
    };

    await driver.get(baseUrl);
    await waitForText(driver, 'Welcome Back');

    await runCase('Signup validation and account creation', async () => {
      await clickText(driver, 'Create Account');
      await waitForText(driver, 'Full Name');
      await fillAfterLabel(driver, 'Full Name', 'VitaTester');
      await fillAfterLabel(driver, 'Email Address', 'tester@example.com');
      await fillAfterLabel(driver, 'Password', 'bad');
      await fillAfterLabel(driver, 'Confirm Password', 'bad');
      await clickText(driver, 'Create Account');
      await waitForText(driver, 'Please ensure all fields meet the requirements shown in red.');

      await fillAfterLabel(driver, 'Password', 'Vita1!');
      await fillAfterLabel(driver, 'Confirm Password', 'Vita1!');
      await clickText(driver, 'Create Account');
      await waitForText(driver, 'Health Analytics');
    });

    await runCase('Dashboard navigation and profile update', async () => {
      await clickText(driver, 'Profile');
      await waitForText(driver, 'My Profile');
      await fillAfterLabel(driver, 'Phone Number', '5550199999');
      await clickText(driver, 'Save Profile');
      await driver.wait(() => observedRequests.includes('POST /update_profile'), timeoutMs);
      await waitForText(driver, 'Profile updated successfully!');
      await clickText(driver, 'Home');
      await waitForText(driver, 'Health Analytics');
    });

    await runCase('Nutrition blueprint and meal logging entry', async () => {
      await clickText(driver, 'Nutrition');
      await waitForText(driver, "Today's Blueprint");
      await waitForText(driver, 'Oatmeal Bowl');
      await clickText(driver, 'Log Meal');
      await waitForText(driver, 'AI Scan & Verify');
      await driver.findElement(By.xpath('//h3[starts-with(normalize-space(), "Log ")]/following::button[1]')).click();
    });

    await runCase('Fitness plan and workout session entry', async () => {
      await clickText(driver, 'Fitness');
      await waitForText(driver, '7-Day Timeline');
      await waitForText(driver, 'Jumping Jacks');
      await clickText(driver, 'START STEP 1');
      await waitForText(driver, '00:00');
      await driver.findElement(By.xpath('//div[contains(@class,"fixed") and .//span[normalize-space()="Live Session"]]//button[last()]')).click();
    });

    await runCase('AI assistant and account information pages', async () => {
      await clickText(driver, 'VitaSync AI');
      const chatInput = await driver.wait(until.elementLocated(By.css('input[placeholder="Ask about your health..."]')), timeoutMs);
      await chatInput.sendKeys('How is my health plan?');
      const sendButtons = await driver.findElements(By.xpath('//input[@placeholder="Ask about your health..."]/following::button[1]'));
      await sendButtons[0].click();
      await waitForText(driver, 'Your test AI response is ready.');
      await driver.findElement(By.xpath('//div[contains(@class,"bg-black/30")]')).click();

      await driver.findElement(By.xpath('//header//button[normalize-space()="V"]')).click();
      await clickText(driver, 'About');
      await waitForText(driver, 'Developed by Michelle Joanna G. in 2026.');
      await driver.findElement(By.xpath('//header//button[normalize-space()="V"]')).click();
      await clickText(driver, 'Change Password');
      await waitForText(driver, 'Security');
    });

    await runCase('Logout and authenticated login', async () => {
      await driver.findElement(By.xpath('//header//button[normalize-space()="V"]')).click();
      await clickText(driver, 'Logout');
      await clickText(driver, 'Yes, Logout');
      await waitForText(driver, 'Welcome Back');
      await fillAfterLabel(driver, 'Email Address', 'tester@example.com');
      await fillAfterLabel(driver, 'Password', 'wrong');
      await clickText(driver, 'Login Now');
      await waitForText(driver, 'Invalid email or password.');
      await fillAfterLabel(driver, 'Password', 'Vita1!');
      await clickText(driver, 'Login Now');
      await driver.wait(until.elementLocated(By.xpath('//header//button[normalize-space()="V"]')), timeoutMs);
      await clickText(driver, 'Home');
      await waitForText(driver, 'Health Analytics');
    });
  } catch (error) {
    console.error(error.stack || error);
    if (!results.length) results.push({ name: 'Test harness startup', status: 'FAIL', durationMs: Date.now() - startedAt.getTime(), details: `${error.message || error}\n${viteOutput}`, screenshot: '' });
  } finally {
    if (driver) await driver.quit().catch(() => {});
    vite.kill('SIGTERM');
    api.close();
    await writeReport(results, startedAt, baseUrl);
  }

  const passed = results.filter((result) => result.status === 'PASS').length;
  const failed = results.length - passed;
  console.log(`\nE2E result: ${passed} passed, ${failed} failed`);
  console.log(`Excel report: ${reportPath}`);
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});