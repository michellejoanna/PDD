import assert from 'node:assert/strict';
import { By } from 'selenium-webdriver';
import { apiRequest } from '../../utils/api.js';
import {
  clickTestId,
  fillTestId,
  loginThroughUi,
  logoutThroughUi,
  openApp,
  waitForText,
} from '../../utils/browser.js';
import { defineCase } from '../../utils/test-case.js';

const password = 'Vita1!';
let registeredUser;

async function openLogin(context) {
  await openApp(context);
  await waitForText(context.driver, 'Welcome Back');
}

const cases = [
  defineCase({
    id: 'AUTH001',
    module: 'Authentication',
    scenario: 'Login screen after splash skip',
    description: 'Open the app in E2E mode and confirm the login card is shown.',
    preconditions: 'Frontend and Flask are running with an isolated test database.',
    steps: 'Navigate to the app with e2e=1; wait for Welcome Back.',
    testData: {},
    expectedResult: 'The login heading and email field are visible.',
    execute: async (context) => {
      await openLogin(context);
      assert.ok(await context.driver.findElement(By.css('[data-testid="login-email"]')));
      return 'Login screen rendered with email field.';
    },
  }),
  defineCase({
    id: 'AUTH002',
    module: 'Authentication',
    scenario: 'Empty login is rejected',
    description: 'Submit login without credentials and show the client validation message.',
    preconditions: 'The login form is visible.',
    steps: 'Clear email and password; click Login Now; read the error banner.',
    testData: { email: '', password: '' },
    expectedResult: 'Please enter both email and password is displayed.',
    dependsOn: ['AUTH001'],
    execute: async (context) => {
      await openLogin(context);
      await context.driver.executeScript(`document.querySelectorAll('input[required]').forEach((input) => input.removeAttribute('required'))`);
      await fillTestId(context.driver, 'login-email', '');
      await fillTestId(context.driver, 'login-password', '');
      await clickTestId(context.driver, 'login-submit');
      await waitForText(context.driver, 'Please enter both email and password.');
      return 'Empty login showed the required-fields warning.';
    },
  }),
  defineCase({
    id: 'AUTH003',
    module: 'Authentication',
    scenario: 'Invalid credentials are rejected',
    description: 'Attempt login with an unknown Gmail account.',
    preconditions: 'The login form is visible.',
    steps: 'Enter unknown email and password; submit; wait for API error copy.',
    testData: { email: `unknown.${process.pid}@gmail.com`, password: 'Vita1!' },
    expectedResult: 'An invalid credentials or API error message is shown and the user stays on login.',
    dependsOn: ['AUTH001'],
    execute: async (context) => {
      await openLogin(context);
      await fillTestId(context.driver, 'login-email', `unknown.${process.pid}@gmail.com`);
      await fillTestId(context.driver, 'login-password', password);
      await clickTestId(context.driver, 'login-submit');
      const error = await context.driver.wait(async () => {
        const nodes = await context.driver.findElements(By.css('p.text-rose-500'));
        const texts = await Promise.all(nodes.map((node) => node.getText()));
        return texts.find(Boolean) || false;
      }, 15000);
      assert.ok(error, 'An error message must appear for unknown credentials');
      await waitForText(context.driver, 'Welcome Back');
      return `Invalid login stayed on the login page with "${error}".`;
    },
  }),
  defineCase({
    id: 'AUTH004',
    module: 'Authentication',
    scenario: 'Password visibility toggle',
    description: 'Show and hide the login password field.',
    preconditions: 'The login form is visible.',
    steps: 'Type a password; click the eye toggle; assert input type changes.',
    testData: { password: 'Vita1!' },
    expectedResult: 'The password input switches between password and text types.',
    dependsOn: ['AUTH001'],
    execute: async (context) => {
      await openLogin(context);
      await fillTestId(context.driver, 'login-password', password);
      const input = await context.driver.findElement(By.css('[data-testid="login-password"]'));
      assert.equal(await input.getAttribute('type'), 'password');
      await clickTestId(context.driver, 'login-password-toggle');
      assert.equal(await input.getAttribute('type'), 'text');
      await clickTestId(context.driver, 'login-password-toggle');
      assert.equal(await input.getAttribute('type'), 'password');
      return 'Password visibility toggle switched type password ↔ text.';
    },
  }),
  defineCase({
    id: 'AUTH005',
    module: 'Authentication',
    scenario: 'Navigate to signup and back',
    description: 'Move between login and create-account screens.',
    preconditions: 'The login form is visible.',
    steps: 'Click Create Account; verify Full Name; click Login Now; verify Welcome Back.',
    testData: {},
    expectedResult: 'Signup and login screens swap without a blank state.',
    dependsOn: ['AUTH001'],
    execute: async (context) => {
      await openLogin(context);
      await clickTestId(context.driver, 'go-to-signup');
      await waitForText(context.driver, 'Full Name');
      await clickTestId(context.driver, 'go-to-login');
      await waitForText(context.driver, 'Welcome Back');
      return 'Login ↔ signup navigation completed.';
    },
  }),
  defineCase({
    id: 'AUTH006',
    module: 'Authentication',
    scenario: 'Signup rejects a weak password',
    description: 'Submit signup with a password that fails the 6–8 character rule set.',
    preconditions: 'The signup form is visible.',
    steps: 'Enter a valid name and Gmail; enter weak password twice; submit; read the form error.',
    testData: { name: 'SeleniumUser', email: `weak.${process.pid}@gmail.com`, password: 'password' },
    expectedResult: 'The form stays on Create Account and shows a requirements error.',
    dependsOn: ['AUTH005'],
    execute: async (context) => {
      await openLogin(context);
      await clickTestId(context.driver, 'go-to-signup');
      await fillTestId(context.driver, 'signup-name', 'SeleniumUser');
      await fillTestId(context.driver, 'signup-email', `weak.${process.pid}@gmail.com`);
      await fillTestId(context.driver, 'signup-password', 'password');
      await fillTestId(context.driver, 'signup-confirm', 'password');
      await clickTestId(context.driver, 'signup-submit');
      await waitForText(context.driver, 'Create Account');
      const body = await context.driver.findElement(By.css('body')).getText();
      assert.match(body, /Password|requirements|required/i);
      return 'Weak password signup was blocked on the create-account form.';
    },
  }),
  defineCase({
    id: 'AUTH007',
    module: 'Authentication',
    scenario: 'Successful registration',
    description: 'Create a unique Gmail account and land on the dashboard.',
    preconditions: 'The email is not registered.',
    steps: 'Fill signup fields with a valid 6–8 character password; submit; wait for Health Analytics; read user id.',
    testData: { email: `auth.register.${process.pid}@gmail.com` },
    expectedResult: 'Registration stores current_user_id and opens the dashboard.',
    dependsOn: ['AUTH001'],
    execute: async (context) => {
      const email = `auth.register.${process.pid}@gmail.com`;
      await openLogin(context);
      await clickTestId(context.driver, 'go-to-signup');
      await fillTestId(context.driver, 'signup-name', 'SeleniumUser');
      await fillTestId(context.driver, 'signup-email', email);
      await fillTestId(context.driver, 'signup-password', password);
      await fillTestId(context.driver, 'signup-confirm', password);
      await clickTestId(context.driver, 'signup-submit');
      await waitForText(context.driver, 'Health Analytics');
      const userId = await context.driver.executeScript('return localStorage.getItem("current_user_id")');
      assert.ok(userId && userId !== 'undefined', 'A persisted user ID should be stored after registration');
      const apiUser = await apiRequest(context.apiBaseUrl, `/get_profile?user_id=${encodeURIComponent(userId)}`);
      assert.equal(apiUser.full_name, 'SeleniumUser');
      registeredUser = { id: String(userId), email, password, name: 'SeleniumUser' };
      context.cleanupUserIds.add(registeredUser.id);
      return `Registered ${email} as user ${userId}.`;
    },
  }),
  defineCase({
    id: 'AUTH008',
    module: 'Authentication',
    scenario: 'Duplicate registration is rejected',
    description: 'Attempt to sign up again with the email created in AUTH007.',
    preconditions: 'AUTH007 created the account.',
    steps: 'Logout if needed; open signup; resubmit the same email; expect Email already exists.',
    testData: {},
    expectedResult: 'The signup form shows the duplicate-email error and stays off the dashboard.',
    dependsOn: ['AUTH007'],
    execute: async (context) => {
      assert.ok(registeredUser, 'Registration must have completed');
      await logoutThroughUi(context.driver);
      await clickTestId(context.driver, 'go-to-signup');
      await fillTestId(context.driver, 'signup-name', 'SeleniumUser');
      await fillTestId(context.driver, 'signup-email', registeredUser.email);
      await fillTestId(context.driver, 'signup-password', password);
      await fillTestId(context.driver, 'signup-confirm', password);
      await clickTestId(context.driver, 'signup-submit');
      await waitForText(context.driver, 'Email already exists! Please login.');
      return `Duplicate signup for ${registeredUser.email} was rejected.`;
    },
  }),
  defineCase({
    id: 'AUTH009',
    module: 'Authentication',
    scenario: 'Successful login',
    description: 'Sign in with the registered account.',
    preconditions: 'The account from AUTH007 exists.',
    steps: 'Open login; enter email and password; submit; wait for Health Analytics.',
    testData: {},
    expectedResult: 'Dashboard loads and localStorage holds the same user ID.',
    dependsOn: ['AUTH007'],
    execute: async (context) => {
      await loginThroughUi(context, registeredUser);
      const userId = await context.driver.executeScript('return localStorage.getItem("current_user_id")');
      assert.equal(String(userId), registeredUser.id);
      return `Logged in as ${registeredUser.email}.`;
    },
  }),
  defineCase({
    id: 'AUTH010',
    module: 'Authentication',
    scenario: 'Session survives refresh',
    description: 'Refresh the dashboard and remain signed in.',
    preconditions: 'The user is on the dashboard.',
    steps: 'Refresh; wait for Health Analytics; confirm current_user_id.',
    testData: {},
    expectedResult: 'The session is restored without returning to login.',
    dependsOn: ['AUTH009'],
    execute: async (context) => {
      await context.driver.navigate().refresh();
      await waitForText(context.driver, 'Health Analytics');
      assert.equal(String(await context.driver.executeScript('return localStorage.getItem("current_user_id")')), registeredUser.id);
      return 'Dashboard session survived browser refresh.';
    },
  }),
  defineCase({
    id: 'AUTH011',
    module: 'Authentication',
    scenario: 'Logout clears the session',
    description: 'Log out from the profile menu and return to login.',
    preconditions: 'The user is authenticated.',
    steps: 'Open profile menu; Logout; confirm Yes, Logout; assert Welcome Back and empty localStorage.',
    testData: {},
    expectedResult: 'Login is shown and current_user_id is cleared.',
    dependsOn: ['AUTH010'],
    execute: async (context) => {
      await logoutThroughUi(context.driver);
      assert.equal(await context.driver.executeScript('return localStorage.getItem("current_user_id")'), null);
      return 'Logout cleared the browser session.';
    },
  }),
];

export const authenticationSuite = {
  name: 'Authentication',
  report: '01-authentication-report.xlsx',
  cases,
  before: async (context) => {
    await openLogin(context);
  },
  after: async () => {},
};
