import assert from 'node:assert/strict';
import { By } from 'selenium-webdriver';
import { apiRequest, createApiUser } from '../../utils/api.js';
import { clickNavigation, clickTestId, fillTestId, findTextInRow, loginThroughUi, logoutThroughUi, selectTestId, waitForAbsent, waitForText } from '../../utils/browser.js';
import { defineCase, utcIsoDate } from '../../utils/test-case.js';

async function createFoodThroughUi(context, data) {
  await clickNavigation(context.driver, 'Food Log');
  await waitForText(context.driver, 'Food Log');
  await fillTestId(context.driver, 'food-name', data.food_name);
  await fillTestId(context.driver, 'food-calories', data.calories);
  await fillTestId(context.driver, 'food-protein', data.protein_g);
  await fillTestId(context.driver, 'food-carbs', data.carbs_g);
  await fillTestId(context.driver, 'food-fat', data.fats_g);
  await selectTestId(context.driver, 'food-meal-type', data.meal_type);
  await fillTestId(context.driver, 'food-date', data.date);
  await clickTestId(context.driver, 'food-save');
  await waitForText(context.driver, 'Food entry added.');
  const response = await apiRequest(context.apiBaseUrl, `/food_logs?user_id=${encodeURIComponent(context.integrationUser.id)}`);
  const log = response.food_logs.find((item) => item.food_name === data.food_name);
  assert.ok(log, `Flask must return newly created food ${data.food_name}`);
  await findTextInRow(context.driver, `food-row-${log.id}`, data.food_name);
  return log;
}

async function createHealthThroughUi(context, data) {
  await clickNavigation(context.driver, 'Activity');
  await waitForText(context.driver, 'Activity & Health');
  await selectTestId(context.driver, 'activity-metric', data.metric);
  await fillTestId(context.driver, 'activity-value', data.value);
  await fillTestId(context.driver, 'activity-date', data.date);
  await clickTestId(context.driver, 'activity-save');
  await waitForText(context.driver, 'Activity entry added.');
  const result = await apiRequest(context.apiBaseUrl, `/health_logs?user_id=${encodeURIComponent(context.integrationUser.id)}`);
  const log = result.health_logs.find((item) => item.metric === data.metric && item.value === data.value && item.date === data.date);
  assert.ok(log, `Flask must return newly created ${data.metric} value`);
  await findTextInRow(context.driver, `activity-row-${log.id}`, String(data.value));
  return log;
}

async function assertDashboardMetrics(context, expected) {
  await clickNavigation(context.driver, 'Home');
  await context.driver.navigate().refresh();
  await waitForText(context.driver, 'Health Analytics');
  const summary = await apiRequest(context.apiBaseUrl, `/get_home_data?user_id=${encodeURIComponent(context.integrationUser.id)}`);
  if (expected.calories !== undefined) {
    assert.equal(Number(summary.calories), expected.calories);
    const text = await context.driver.findElement(By.css('[data-testid="dashboard-calories"]')).getText();
    assert.ok(text.includes(`${expected.calories} kcal`), `Dashboard energy card should contain ${expected.calories} kcal, got ${text}`);
  }
  if (expected.steps !== undefined) {
    assert.equal(Number(summary.daily_steps ?? summary.steps_count), expected.steps);
    assert.equal(Number((await context.driver.findElement(By.css('[data-testid="dashboard-steps"]')).getText()).replaceAll(',', '')), expected.steps);
  }
  if (expected.sleep !== undefined) {
    assert.equal(Number(summary.sleep_mins), expected.sleep);
    assert.equal(await context.driver.findElement(By.css('[data-testid="dashboard-sleep"]')).getText(), `${Math.floor(expected.sleep / 60)}h ${expected.sleep % 60}m`);
  }
  if (expected.workout !== undefined) {
    assert.equal(Number(summary.workout_mins), expected.workout);
    assert.equal(await context.driver.findElement(By.css('[data-testid="dashboard-workout"]')).getText(), `${expected.workout} min`);
  }
  return summary;
}

async function deleteFoodThroughUi(context, log) {
  await clickNavigation(context.driver, 'Food Log');
  await clickTestId(context.driver, `food-delete-${log.id}`);
  await waitForText(context.driver, 'Food entry deleted.');
  await waitForAbsent(context.driver, `[data-testid="food-row-${log.id}"]`);
}

async function deleteHealthThroughUi(context, log) {
  await clickNavigation(context.driver, 'Activity');
  await clickTestId(context.driver, `activity-delete-${log.id}`);
  await waitForText(context.driver, 'Activity entry deleted.');
  await waitForAbsent(context.driver, `[data-testid="activity-row-${log.id}"]`);
}

const today = utcIsoDate();

const cases = [
  defineCase({
    id: 'E2E001',
    module: 'Integration and E2E',
    scenario: 'Food entry to dashboard calorie summary',
    description: 'Create a meal in Food Log and confirm Home calories match Flask.',
    preconditions: 'The integration user is authenticated.',
    steps: 'Add a food entry; refresh Home; assert calories; delete the row.',
    testData: { food_name: 'Journey Oats', calories: 410, protein_g: 18, carbs_g: 52, fats_g: 9, meal_type: 'breakfast', date: today },
    expectedResult: 'Food Log, GET /food_logs, GET /get_home_data, and the Home energy card agree.',
    execute: async (context) => {
      const data = { food_name: 'Journey Oats', calories: 410, protein_g: 18, carbs_g: 52, fats_g: 9, meal_type: 'breakfast', date: today };
      const log = await createFoodThroughUi(context, data);
      const summary = await assertDashboardMetrics(context, { calories: data.calories });
      await deleteFoodThroughUi(context, log);
      return `Food ${log.id} persisted and Home displayed ${summary.calories} kcal.`;
    },
  }),
  defineCase({
    id: 'E2E002',
    module: 'Integration and E2E',
    scenario: 'Steps to dashboard',
    description: 'Log steps in Activity and verify Home.',
    preconditions: 'The integration user is authenticated.',
    steps: 'Add steps; refresh Home; assert the steps card; delete the log.',
    testData: { metric: 'steps', value: 9123, date: today },
    expectedResult: 'Activity, health_logs, and Home steps match.',
    execute: async (context) => {
      const data = { metric: 'steps', value: 9123, date: today };
      const log = await createHealthThroughUi(context, data);
      const summary = await assertDashboardMetrics(context, { steps: data.value });
      await deleteHealthThroughUi(context, log);
      return `Steps log ${log.id} shown on Home as ${summary.daily_steps ?? summary.steps_count}.`;
    },
  }),
  defineCase({
    id: 'E2E003',
    module: 'Integration and E2E',
    scenario: 'Sleep to dashboard',
    description: 'Log sleep minutes and verify Home formatting.',
    preconditions: 'The integration user is authenticated.',
    steps: 'Add sleep; refresh Home; assert sleep card; delete the log.',
    testData: { metric: 'sleep_mins', value: 390, date: today },
    expectedResult: 'Sleep minutes persist to Home as hours and minutes.',
    execute: async (context) => {
      const data = { metric: 'sleep_mins', value: 390, date: today };
      const log = await createHealthThroughUi(context, data);
      const summary = await assertDashboardMetrics(context, { sleep: data.value });
      await deleteHealthThroughUi(context, log);
      return `Sleep log ${log.id} shown as ${summary.sleep_mins} minutes.`;
    },
  }),
  defineCase({
    id: 'E2E004',
    module: 'Integration and E2E',
    scenario: 'Workout to dashboard',
    description: 'Log workout minutes and verify Home.',
    preconditions: 'The integration user is authenticated.',
    steps: 'Add workout; refresh Home; assert workout card; delete the log.',
    testData: { metric: 'workout_mins', value: 35, date: today },
    expectedResult: 'Workout minutes persist to Home.',
    execute: async (context) => {
      const data = { metric: 'workout_mins', value: 35, date: today };
      const log = await createHealthThroughUi(context, data);
      const summary = await assertDashboardMetrics(context, { workout: data.value });
      await deleteHealthThroughUi(context, log);
      return `Workout log ${log.id} shown as ${summary.workout_mins} minutes.`;
    },
  }),
  defineCase({
    id: 'E2E005',
    module: 'Integration and E2E',
    scenario: 'Cross-user food data isolation',
    description: 'Two accounts must only see their own food rows.',
    preconditions: 'Two Flask users exist.',
    steps: 'Create a primary food row; POST a second-user row; switch accounts; assert isolation; clean up.',
    testData: { primary: 'Primary Salad', secondary: 'Other User Pasta' },
    expectedResult: 'Each account sees only its own food history.',
    execute: async (context) => {
      const primaryData = { food_name: 'Primary Salad', calories: 280, protein_g: 10, carbs_g: 20, fats_g: 8, meal_type: 'lunch', date: today };
      const secondaryData = { food_name: 'Other User Pasta', calories: 700, protein_g: 30, carbs_g: 80, fats_g: 18, meal_type: 'dinner', date: today };
      const primaryLog = await createFoodThroughUi(context, primaryData);
      const secondaryResponse = await apiRequest(context.apiBaseUrl, '/food_logs', {
        method: 'POST',
        body: JSON.stringify({ user_id: context.isolationUser.id, ...secondaryData }),
      });
      const secondaryLog = secondaryResponse.food_log;
      await loginThroughUi(context, context.isolationUser);
      await clickNavigation(context.driver, 'Food Log');
      await findTextInRow(context.driver, `food-row-${secondaryLog.id}`, secondaryData.food_name);
      assert.equal((await context.driver.findElements(By.css(`[data-testid="food-row-${primaryLog.id}"]`))).length, 0);
      await loginThroughUi(context, context.integrationUser);
      await clickNavigation(context.driver, 'Food Log');
      await findTextInRow(context.driver, `food-row-${primaryLog.id}`, primaryData.food_name);
      assert.equal((await context.driver.findElements(By.css(`[data-testid="food-row-${secondaryLog.id}"]`))).length, 0);
      await deleteFoodThroughUi(context, primaryLog);
      await apiRequest(context.apiBaseUrl, `/food_logs/${secondaryLog.id}?user_id=${encodeURIComponent(context.isolationUser.id)}`, { method: 'DELETE' });
      return `Accounts isolated food rows ${primaryLog.id} and ${secondaryLog.id}.`;
    },
  }),
  defineCase({
    id: 'E2E006',
    module: 'Integration and E2E',
    scenario: 'Logout, login, and refresh recover food data',
    description: 'Persisted food remains after a full session cycle.',
    preconditions: 'The integration user exists.',
    steps: 'Add food; logout; login; refresh; verify Food Log; delete.',
    testData: { food_name: 'Recovery Rice', calories: 360, protein_g: 8, carbs_g: 70, fats_g: 4, meal_type: 'dinner', date: today },
    expectedResult: 'The same food row is recovered after logout/login/refresh.',
    execute: async (context) => {
      const data = { food_name: 'Recovery Rice', calories: 360, protein_g: 8, carbs_g: 70, fats_g: 4, meal_type: 'dinner', date: today };
      const log = await createFoodThroughUi(context, data);
      await logoutThroughUi(context.driver);
      await loginThroughUi(context, context.integrationUser);
      await context.driver.navigate().refresh();
      await waitForText(context.driver, 'Health Analytics');
      await clickNavigation(context.driver, 'Food Log');
      await findTextInRow(context.driver, `food-row-${log.id}`, data.food_name);
      const persisted = await apiRequest(context.apiBaseUrl, `/food_logs?user_id=${encodeURIComponent(context.integrationUser.id)}`);
      assert.ok(persisted.food_logs.some((entry) => entry.id === log.id));
      await deleteFoodThroughUi(context, log);
      return `Food log ${log.id} recovered after logout, login, and refresh.`;
    },
  }),
  defineCase({
    id: 'E2E007',
    module: 'Integration and E2E',
    scenario: 'Combined food and activity day on Home',
    description: 'Log food plus steps and confirm both Home cards.',
    preconditions: 'The integration user is authenticated.',
    steps: 'Add a meal and steps; refresh Home; assert calories and steps; delete both.',
    testData: { food: 275, steps: 6400 },
    expectedResult: 'Home shows both calorie intake and steps for the same day.',
    execute: async (context) => {
      const food = await createFoodThroughUi(context, {
        food_name: 'Combo Wrap', calories: 275, protein_g: 20, carbs_g: 24, fats_g: 9, meal_type: 'lunch', date: today,
      });
      const health = await createHealthThroughUi(context, { metric: 'steps', value: 6400, date: today });
      const summary = await assertDashboardMetrics(context, { calories: 275, steps: 6400 });
      await deleteFoodThroughUi(context, food);
      await deleteHealthThroughUi(context, health);
      return `Combined day: ${summary.calories} kcal and ${summary.daily_steps ?? summary.steps_count} steps.`;
    },
  }),
  defineCase({
    id: 'E2E008',
    module: 'Integration and E2E',
    scenario: 'Edited food updates dashboard calories',
    description: 'Change meal calories and confirm Home follows the new total.',
    preconditions: 'The integration user is authenticated.',
    steps: 'Add food; edit calories; refresh Home; assert new total; delete.',
    testData: { original: 200, updated: 450 },
    expectedResult: 'Home calories equal the edited food calories.',
    execute: async (context) => {
      const log = await createFoodThroughUi(context, {
        food_name: 'Editable Soup', calories: 200, protein_g: 8, carbs_g: 18, fats_g: 6, meal_type: 'lunch', date: today,
      });
      await clickNavigation(context.driver, 'Food Log');
      await clickTestId(context.driver, `food-edit-${log.id}`);
      await fillTestId(context.driver, 'food-calories', 450);
      await clickTestId(context.driver, 'food-save');
      await waitForText(context.driver, 'Food entry updated.');
      await assertDashboardMetrics(context, { calories: 450 });
      await deleteFoodThroughUi(context, log);
      return `Edited food ${log.id} updated Home to 450 kcal.`;
    },
  }),
];

export const integrationE2ESuite = {
  name: 'Integration and E2E',
  report: '05-integration-e2e-report.xlsx',
  cases,
  before: async (context) => {
    context.integrationUser = await createApiUser(context, 'integration');
    context.isolationUser = await createApiUser(context, 'integration-other');
    await loginThroughUi(context, context.integrationUser);
  },
  after: async () => {},
};
