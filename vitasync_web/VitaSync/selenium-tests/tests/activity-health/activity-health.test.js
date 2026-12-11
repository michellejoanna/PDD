import assert from 'node:assert/strict';
import { apiRequest, createApiUser } from '../../utils/api.js';
import { clickNavigation, clickTestId, fillTestId, findTextInRow, loginThroughUi, selectTestId, waitForAbsent, waitForText } from '../../utils/browser.js';
import { By } from 'selenium-webdriver';
import { defineCase, localIsoDate } from '../../utils/test-case.js';

const metrics = [
  { metric: 'steps', label: 'Steps', value: 8500 },
  { metric: 'sleep_mins', label: 'Sleep (minutes)', value: 420 },
  { metric: 'workout_mins', label: 'Workout (minutes)', value: 40 },
];

async function fillHealthForm(context, data) {
  await selectTestId(context.driver, 'activity-metric', data.metric);
  await fillTestId(context.driver, 'activity-value', data.value);
  await fillTestId(context.driver, 'activity-date', data.date);
}

async function listHealth(context) {
  const response = await apiRequest(context.apiBaseUrl, `/health_logs?user_id=${encodeURIComponent(context.activityUser.id)}`);
  return response.health_logs;
}

async function findHealth(context, data) {
  return (await listHealth(context)).find((log) => log.metric === data.metric && log.value === data.value && log.date === data.date);
}

async function addHealth(context, data) {
  await fillHealthForm(context, data);
  await clickTestId(context.driver, 'activity-save');
  await waitForText(context.driver, 'Activity entry added.');
  const log = await findHealth(context, data);
  assert.ok(log, `Health entry ${data.metric}=${data.value} should be persisted`);
  await findTextInRow(context.driver, `activity-row-${log.id}`, String(data.value));
  return log;
}

const today = localIsoDate();

const cases = [
  defineCase({
    id: 'ACT001',
    module: 'Activity and Health',
    scenario: 'Activity empty state',
    description: 'Open Activity & Health for a new user.',
    preconditions: 'The activity user is signed in.',
    steps: 'Open Activity; wait for the empty history copy.',
    testData: {},
    expectedResult: 'No activity entries yet is shown.',
    execute: async (context) => {
      await clickNavigation(context.driver, 'Activity');
      await waitForText(context.driver, 'Activity & Health');
      await waitForText(context.driver, 'No activity entries yet.');
      return 'Empty Activity state displayed.';
    },
  }),
  ...metrics.map((metric, index) => defineCase({
    id: `ACT${String(index + 2).padStart(3, '0')}`,
    module: 'Activity and Health',
    scenario: `Log ${metric.label.toLowerCase()}`,
    description: `Create a ${metric.label} entry of ${metric.value} for UTC today.`,
    preconditions: 'The Activity form is available.',
    steps: 'Select the metric; enter value and date; add; verify API and row.',
    testData: { ...metric, date: today },
    expectedResult: 'The metric is stored and listed in history.',
    execute: async (context) => {
      await clickNavigation(context.driver, 'Activity');
      const log = await addHealth(context, { metric: metric.metric, value: metric.value, date: today });
      return `Created ${metric.metric} log ${log.id} = ${metric.value}.`;
    },
  })),
  defineCase({
    id: 'ACT005',
    module: 'Activity and Health',
    scenario: 'Today activity totals',
    description: 'Read the three summary cards after logging steps, sleep, and workout.',
    preconditions: 'ACT002–ACT004 passed.',
    steps: 'Read total-steps, total-sleep_mins, and total-workout_mins.',
    testData: { steps: 8500, sleep: 420, workout: 40 },
    expectedResult: 'Card totals match the created values.',
    dependsOn: ['ACT002', 'ACT003', 'ACT004'],
    execute: async (context) => {
      const steps = await context.driver.findElement(By.css('[data-testid="total-steps"]')).getText();
      const sleep = await context.driver.findElement(By.css('[data-testid="total-sleep_mins"]')).getText();
      const workout = await context.driver.findElement(By.css('[data-testid="total-workout_mins"]')).getText();
      assert.equal(Number(steps), 8500);
      assert.equal(sleep, '420 min');
      assert.equal(workout, '40 min');
      return `Today totals ${steps} steps, ${sleep} sleep, ${workout} workout.`;
    },
  }),
  defineCase({
    id: 'ACT006',
    module: 'Activity and Health',
    scenario: 'Edit a workout entry',
    description: 'Change workout minutes from 40 to 55.',
    preconditions: 'The workout log exists.',
    steps: 'Click edit; change value; save; verify API.',
    testData: { metric: 'workout_mins', value: 55, date: today },
    expectedResult: 'The workout record updates in UI and Flask.',
    dependsOn: ['ACT004'],
    execute: async (context) => {
      const original = await findHealth(context, { metric: 'workout_mins', value: 40, date: today });
      await clickTestId(context.driver, `activity-edit-${original.id}`);
      await waitForText(context.driver, 'Edit Activity Entry');
      await fillTestId(context.driver, 'activity-value', 55);
      await clickTestId(context.driver, 'activity-save');
      await waitForText(context.driver, 'Activity entry updated.');
      const updated = await findHealth(context, { metric: 'workout_mins', value: 55, date: today });
      assert.equal(updated.id, original.id);
      await findTextInRow(context.driver, `activity-row-${updated.id}`, '55');
      return `Updated activity log ${updated.id} to 55 minutes.`;
    },
  }),
  defineCase({
    id: 'ACT007',
    module: 'Activity and Health',
    scenario: 'Delete a sleep entry',
    description: 'Remove the sleep log and confirm it disappears.',
    preconditions: 'The sleep log exists.',
    steps: 'Click delete; wait for notice; assert API absence.',
    testData: { metric: 'sleep_mins', value: 420, date: today },
    expectedResult: 'The sleep record is deleted.',
    dependsOn: ['ACT003'],
    execute: async (context) => {
      const log = await findHealth(context, { metric: 'sleep_mins', value: 420, date: today });
      await clickTestId(context.driver, `activity-delete-${log.id}`);
      await waitForText(context.driver, 'Activity entry deleted.');
      await waitForAbsent(context.driver, `[data-testid="activity-row-${log.id}"]`);
      assert.equal(await findHealth(context, { metric: 'sleep_mins', value: 420, date: today }), undefined);
      return `Deleted activity log ${log.id}.`;
    },
  }),
];

export const activityHealthSuite = {
  name: 'Activity and Health',
  report: '04-activity-health-report.xlsx',
  cases,
  before: async (context) => {
    context.activityUser = await createApiUser(context, 'activity');
    await loginThroughUi(context, context.activityUser);
    await clickNavigation(context.driver, 'Activity');
    await waitForText(context.driver, 'Activity & Health');
  },
  after: async () => {},
};
