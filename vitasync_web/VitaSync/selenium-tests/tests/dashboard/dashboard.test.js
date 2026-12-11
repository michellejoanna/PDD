import assert from 'node:assert/strict';
import { By } from 'selenium-webdriver';
import { apiRequest, createApiUser } from '../../utils/api.js';
import { clickNavigation, clickTestId, loginThroughUi, pageTitle, setViewport, waitForText } from '../../utils/browser.js';
import { defineCase, utcIsoDate } from '../../utils/test-case.js';

const pages = [
  { nav: 'Home', heading: 'Health Analytics' },
  { nav: 'Nutrition', heading: 'Profile Incomplete' },
  { nav: 'Food Log', heading: 'Food Log' },
  { nav: 'Fitness', heading: 'Profile Incomplete' },
  { nav: 'Activity', heading: 'Activity & Health' },
  { nav: 'Profile', heading: 'My Profile' },
];

const cases = [
  defineCase({
    id: 'DASH001',
    module: 'Dashboard and Navigation',
    scenario: 'Home dashboard heading',
    description: 'Confirm Health Analytics and empty daily metric cards for a new account.',
    preconditions: 'A dedicated dashboard user is signed in.',
    steps: 'Wait for Home; read heading and steps/sleep/workout cards.',
    testData: {},
    expectedResult: 'Home shows Health Analytics and zeroed daily metrics.',
    execute: async (context) => {
      await clickNavigation(context.driver, 'Home');
      await waitForText(context.driver, 'Health Analytics');
      assert.equal(await pageTitle(context.driver), 'Health Analytics');
      const steps = await context.driver.findElement(By.css('[data-testid="dashboard-steps"]')).getText();
      assert.equal(Number(steps.replaceAll(',', '')), 0);
      return 'Home dashboard rendered with Health Analytics.';
    },
  }),
  ...pages.map((page, index) => defineCase({
    id: `DASH${String(index + 2).padStart(3, '0')}`,
    module: 'Dashboard and Navigation',
    scenario: `Open ${page.nav}`,
    description: `Click ${page.nav} in the sidebar and verify the page heading and active nav state.`,
    preconditions: 'The dashboard shell is visible.',
    steps: `Click nav-${page.nav}; wait for ${page.heading}; check aria-current.`,
    testData: { destination: page.nav },
    expectedResult: `${page.heading} is visible and ${page.nav} is the current page.`,
    execute: async (context) => {
      await clickNavigation(context.driver, page.nav);
      await waitForText(context.driver, page.heading);
      assert.equal(await pageTitle(context.driver), page.heading);
      const active = await context.driver.findElement(By.css(`[data-testid="nav-${page.nav.toLowerCase().replace(/\s+/g, '-')}"]`));
      assert.equal(await active.getAttribute('aria-current'), 'page');
      return `${page.nav} opened with heading ${page.heading}.`;
    },
  })),
  defineCase({
    id: 'DASH008',
    module: 'Dashboard and Navigation',
    scenario: 'Nutrition incomplete-profile CTA',
    description: 'From Nutrition, use Update Profile to reach My Profile.',
    preconditions: 'The signed-in user has no height/weight.',
    steps: 'Open Nutrition; click Update Profile; wait for My Profile.',
    testData: {},
    expectedResult: 'Profile page opens from the Nutrition locked state.',
    execute: async (context) => {
      await clickNavigation(context.driver, 'Nutrition');
      await waitForText(context.driver, 'Profile Incomplete');
      await context.driver.findElement(By.xpath('//button[contains(normalize-space(.), "Update Profile")]')).click();
      await waitForText(context.driver, 'My Profile');
      return 'Nutrition locked state routed to Profile.';
    },
  }),
  defineCase({
    id: 'DASH009',
    module: 'Dashboard and Navigation',
    scenario: 'Fitness incomplete-profile CTA',
    description: 'From Fitness, use Update Profile to reach My Profile.',
    preconditions: 'The signed-in user has no complete profile.',
    steps: 'Open Fitness; click Update Profile; wait for My Profile.',
    testData: {},
    expectedResult: 'Profile page opens from the Fitness locked state.',
    execute: async (context) => {
      await clickNavigation(context.driver, 'Fitness');
      await waitForText(context.driver, 'Profile Incomplete');
      await context.driver.findElement(By.xpath('//button[contains(normalize-space(.), "Update Profile")]')).click();
      await waitForText(context.driver, 'My Profile');
      return 'Fitness locked state routed to Profile.';
    },
  }),
  defineCase({
    id: 'DASH010',
    module: 'Dashboard and Navigation',
    scenario: 'About page from profile menu',
    description: 'Open About from the header avatar menu.',
    preconditions: 'The dashboard header is visible.',
    steps: 'Open header menu; click About; wait for the companion copy.',
    testData: {},
    expectedResult: 'About page content is visible.',
    execute: async (context) => {
      await clickTestId(context.driver, 'header-profile-menu');
      await clickTestId(context.driver, 'header-about');
      await waitForText(context.driver, 'Developed by Michelle Joanna G. in 2026.');
      assert.ok(await context.driver.findElement(By.css('[data-testid="about-page"]')));
      return 'About page opened from the header menu.';
    },
  }),
  defineCase({
    id: 'DASH011',
    module: 'Dashboard and Navigation',
    scenario: 'Security page from profile menu',
    description: 'Open Change Password and verify the Security screen.',
    preconditions: 'The dashboard header is visible.',
    steps: 'Open header menu; click Change Password; wait for Security heading.',
    testData: {},
    expectedResult: 'Security / change-password page is visible.',
    execute: async (context) => {
      await clickTestId(context.driver, 'header-profile-menu');
      await clickTestId(context.driver, 'header-change-password');
      await waitForText(context.driver, 'Security');
      assert.ok(await context.driver.findElement(By.css('[data-testid="security-page"]')));
      return 'Security page opened from the header menu.';
    },
  }),
  defineCase({
    id: 'DASH012',
    module: 'Dashboard and Navigation',
    scenario: 'VitaSync AI drawer',
    description: 'Open the AI companion drawer from the header.',
    preconditions: 'The dashboard header is visible.',
    steps: 'Click VitaSync AI; wait for the drawer greeting.',
    testData: {},
    expectedResult: 'The AI drawer shows the companion heading.',
    execute: async (context) => {
      await clickTestId(context.driver, 'header-ai');
      await waitForText(context.driver, 'Your health companion');
      await clickTestId(context.driver, 'header-ai-close');
      return 'AI drawer opened and closed.';
    },
  }),
  defineCase({
    id: 'DASH013',
    module: 'Dashboard and Navigation',
    scenario: 'Dashboard metrics from persisted health logs',
    description: 'Create steps, sleep, and workout via Flask and verify Home cards.',
    preconditions: 'The dashboard user exists.',
    steps: 'POST three health logs for UTC today; refresh Home; compare card values.',
    testData: { steps: 4321, sleep: 420, workout: 45 },
    expectedResult: 'Home cards match the persisted daily totals.',
    execute: async (context) => {
      const values = { steps: 4321, sleep: 420, workout: 45 };
      const date = utcIsoDate();
      for (const record of [
        { metric: 'steps', value: values.steps },
        { metric: 'sleep_mins', value: values.sleep },
        { metric: 'workout_mins', value: values.workout },
      ]) {
        await apiRequest(context.apiBaseUrl, '/health_logs', {
          method: 'POST',
          body: JSON.stringify({ user_id: context.dashboardUser.id, date, ...record }),
        });
      }
      await clickNavigation(context.driver, 'Home');
      await context.driver.navigate().refresh();
      await waitForText(context.driver, 'Health Analytics');
      const displayed = {
        steps: await context.driver.findElement(By.css('[data-testid="dashboard-steps"]')).getText(),
        sleep: await context.driver.findElement(By.css('[data-testid="dashboard-sleep"]')).getText(),
        workout: await context.driver.findElement(By.css('[data-testid="dashboard-workout"]')).getText(),
      };
      assert.equal(Number(displayed.steps.replaceAll(',', '')), values.steps);
      assert.equal(displayed.sleep, `${Math.floor(values.sleep / 60)}h ${values.sleep % 60}m`);
      assert.equal(displayed.workout, `${values.workout} min`);
      return `Dashboard shows ${displayed.steps} steps, ${displayed.sleep} sleep, ${displayed.workout} workout.`;
    },
  }),
  defineCase({
    id: 'DASH014',
    module: 'Dashboard and Navigation',
    scenario: 'Desktop sidebar remains usable at 1280px',
    description: 'Set a desktop viewport and navigate Home.',
    preconditions: 'The user is authenticated.',
    steps: 'Set 1280x800; click Home; confirm Health Analytics.',
    testData: { width: 1280, height: 800 },
    expectedResult: 'Home remains reachable at desktop width.',
    execute: async (context) => {
      const viewport = await setViewport(context.driver, 1280, 800);
      await clickNavigation(context.driver, 'Home');
      await waitForText(context.driver, 'Health Analytics');
      assert.equal(viewport.width, 1280);
      return `Home rendered at ${viewport.width}x${viewport.height}.`;
    },
  }),
];

export const dashboardSuite = {
  name: 'Dashboard and Navigation',
  report: '02-dashboard-navigation-report.xlsx',
  cases,
  before: async (context) => {
    context.dashboardUser = await createApiUser(context, 'dashboard');
    await loginThroughUi(context, context.dashboardUser);
  },
  after: async () => {},
};
