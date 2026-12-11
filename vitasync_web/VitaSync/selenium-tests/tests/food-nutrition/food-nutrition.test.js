import assert from 'node:assert/strict';
import { apiRequest, createApiUser } from '../../utils/api.js';
import { clickNavigation, clickTestId, fillTestId, findTextInRow, loginThroughUi, selectTestId, waitForAbsent, waitForText } from '../../utils/browser.js';
import { By } from 'selenium-webdriver';
import { defineCase, localIsoDate } from '../../utils/test-case.js';

async function fillFoodForm(context, data) {
  const { driver } = context;
  await fillTestId(driver, 'food-name', data.food_name);
  await fillTestId(driver, 'food-calories', data.calories);
  await fillTestId(driver, 'food-protein', data.protein_g);
  await fillTestId(driver, 'food-carbs', data.carbs_g);
  await fillTestId(driver, 'food-fat', data.fats_g);
  await selectTestId(driver, 'food-meal-type', data.meal_type);
  await fillTestId(driver, 'food-date', data.date);
}

async function findFood(context, foodName) {
  const data = await apiRequest(context.apiBaseUrl, `/food_logs?user_id=${encodeURIComponent(context.foodUser.id)}`);
  return data.food_logs.find((log) => log.food_name === foodName);
}

async function addFood(context, data) {
  await fillFoodForm(context, data);
  await clickTestId(context.driver, 'food-save');
  await waitForText(context.driver, 'Food entry added.');
  const log = await findFood(context, data.food_name);
  assert.ok(log, `Food entry ${data.food_name} should be persisted by Flask`);
  await findTextInRow(context.driver, `food-row-${log.id}`, data.food_name);
  assert.equal(log.calories, data.calories);
  assert.equal(log.meal_type, data.meal_type);
  return log;
}

const today = localIsoDate();
const meals = [
  { food_name: 'Oatmeal Bowl', calories: 320, protein_g: 12, carbs_g: 48, fats_g: 6, meal_type: 'breakfast', date: today },
  { food_name: 'Grilled Chicken', calories: 540, protein_g: 42, carbs_g: 18, fats_g: 16, meal_type: 'lunch', date: today },
  { food_name: 'Salmon Plate', calories: 610, protein_g: 38, carbs_g: 22, fats_g: 28, meal_type: 'dinner', date: today },
  { food_name: 'Greek Yogurt', calories: 150, protein_g: 14, carbs_g: 12, fats_g: 4, meal_type: 'snack', date: today },
];

const cases = [
  defineCase({
    id: 'FOOD001',
    module: 'Food and Nutrition',
    scenario: 'Food Log empty state',
    description: 'Open Food Log for a new user and confirm the empty history copy.',
    preconditions: 'The food user is signed in and has no logs.',
    steps: 'Open Food Log; wait for the empty-state message.',
    testData: {},
    expectedResult: 'No food entries yet is shown.',
    execute: async (context) => {
      await clickNavigation(context.driver, 'Food Log');
      await waitForText(context.driver, 'Food Log');
      await waitForText(context.driver, 'No food entries yet.');
      return 'Empty Food Log state displayed.';
    },
  }),
  ...meals.map((data, index) => defineCase({
    id: `FOOD${String(index + 2).padStart(3, '0')}`,
    module: 'Food and Nutrition',
    scenario: `Create ${data.meal_type} entry`,
    description: `Add ${data.food_name} as ${data.meal_type} and verify Flask persistence.`,
    preconditions: 'The Food Log form is available.',
    steps: 'Fill the form; click Add Entry; assert the history row and API record.',
    testData: data,
    expectedResult: 'The meal appears in the table and GET /food_logs.',
    execute: async (context) => {
      await clickNavigation(context.driver, 'Food Log');
      const log = await addFood(context, data);
      return `Created ${data.meal_type} log ${log.id} for ${data.food_name}.`;
    },
  })),
  defineCase({
    id: 'FOOD006',
    module: 'Food and Nutrition',
    scenario: 'Today calorie and macro totals',
    description: 'Read the Food Log daily summary after the four meals.',
    preconditions: 'Breakfast through snack entries exist for UTC today.',
    steps: 'Read calories-today and macros-today test ids.',
    testData: { calories: 1620, protein: 106, carbs: 100, fat: 54 },
    expectedResult: 'Daily totals match the sum of created meals.',
    dependsOn: ['FOOD002', 'FOOD003', 'FOOD004', 'FOOD005'],
    execute: async (context) => {
      const calories = await context.driver.findElement(By.css('[data-testid="calories-today"]')).getText();
      const macros = await context.driver.findElement(By.css('[data-testid="macros-today"]')).getText();
      assert.equal(Number(calories), 1620);
      assert.match(macros, /Protein 106g/);
      assert.match(macros, /Carbs 100g/);
      assert.match(macros, /Fat 54g/);
      return `Today totals: ${calories} kcal; ${macros}.`;
    },
  }),
  defineCase({
    id: 'FOOD007',
    module: 'Food and Nutrition',
    scenario: 'Edit a food entry',
    description: 'Change Greek Yogurt calories and name through the UI.',
    preconditions: 'The snack entry exists.',
    steps: 'Click edit; update name and calories; save; verify API.',
    testData: { food_name: 'Protein Yogurt', calories: 180 },
    expectedResult: 'The row and Flask record show the updated values.',
    dependsOn: ['FOOD005'],
    execute: async (context) => {
      const original = await findFood(context, 'Greek Yogurt');
      await clickTestId(context.driver, `food-edit-${original.id}`);
      await waitForText(context.driver, 'Edit Food Entry');
      await fillTestId(context.driver, 'food-name', 'Protein Yogurt');
      await fillTestId(context.driver, 'food-calories', 180);
      await clickTestId(context.driver, 'food-save');
      await waitForText(context.driver, 'Food entry updated.');
      const updated = await findFood(context, 'Protein Yogurt');
      assert.equal(updated.id, original.id);
      assert.equal(updated.calories, 180);
      await findTextInRow(context.driver, `food-row-${updated.id}`, 'Protein Yogurt');
      return `Updated food log ${updated.id} to Protein Yogurt / 180 kcal.`;
    },
  }),
  defineCase({
    id: 'FOOD008',
    module: 'Food and Nutrition',
    scenario: 'Delete a food entry',
    description: 'Remove the edited snack and confirm it is gone from UI and API.',
    preconditions: 'Protein Yogurt exists.',
    steps: 'Click delete; wait for notice; assert row and API absence.',
    testData: { food_name: 'Protein Yogurt' },
    expectedResult: 'The food record is removed.',
    dependsOn: ['FOOD007'],
    execute: async (context) => {
      const log = await findFood(context, 'Protein Yogurt');
      await clickTestId(context.driver, `food-delete-${log.id}`);
      await waitForText(context.driver, 'Food entry deleted.');
      await waitForAbsent(context.driver, `[data-testid="food-row-${log.id}"]`);
      assert.equal(await findFood(context, 'Protein Yogurt'), undefined);
      return `Deleted food log ${log.id}.`;
    },
  }),
];

export const foodNutritionSuite = {
  name: 'Food and Nutrition',
  report: '03-food-nutrition-report.xlsx',
  cases,
  before: async (context) => {
    context.foodUser = await createApiUser(context, 'food');
    await loginThroughUi(context, context.foodUser);
    await clickNavigation(context.driver, 'Food Log');
    await waitForText(context.driver, 'Food Log');
  },
  after: async () => {},
};
