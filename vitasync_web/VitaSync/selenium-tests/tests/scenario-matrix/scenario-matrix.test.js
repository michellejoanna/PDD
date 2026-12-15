// 252 distinct UI scenarios that, with the 48 cases of the other suites, make 300.
// Each case drives the real web app with its own input and checks the exact outcome.
import assert from 'node:assert/strict';
import { apiRequest, createApiUser } from '../../utils/api.js';
import {
  clickNavigation, clickTestId, fillTestId, findTextInRow, loginThroughUi, openApp, pageTitle, selectTestId, setViewport, waitForText,
} from '../../utils/browser.js';
import { defineCase, localIsoDate } from '../../utils/test-case.js';

const PASSWORD = 'Vita1!ab';
const RED = 'Please ensure all fields meet the requirements shown in red.';
let seq = 0;
const freshEmail = (tag) => `matrix.${tag}.${seq++}.${process.pid}@gmail.com`;

async function openLogin(context) {
  try { await context.driver.executeScript('localStorage.clear(); sessionStorage.clear();'); } catch { /* not on the app origin yet */ }
  await openApp(context);
  await waitForText(context.driver, 'Welcome Back');
}

async function submitSignup(context, { name, email, password, confirm = password }) {
  await openLogin(context);
  await clickTestId(context.driver, 'go-to-signup');
  await waitForText(context.driver, 'Create Account');
  await fillTestId(context.driver, 'signup-name', name);
  await fillTestId(context.driver, 'signup-email', email);
  await fillTestId(context.driver, 'signup-password', password);
  await fillTestId(context.driver, 'signup-confirm', confirm);
  await clickTestId(context.driver, 'signup-submit');
}

async function expectSignupError(context, data, message) {
  await submitSignup(context, data);
  await waitForText(context.driver, message);
  await waitForText(context.driver, 'Create Account');
  const userId = await context.driver.executeScript('return localStorage.getItem("current_user_id")');
  assert.ok(!userId, 'No account may be signed in after a rejected signup');
  return `Stayed on Create Account with "${message}"`;
}

async function submitLogin(context, email, password) {
  await openLogin(context);
  await fillTestId(context.driver, 'login-email', email);
  await fillTestId(context.driver, 'login-password', password);
  await clickTestId(context.driver, 'login-submit');
}

async function ensureMatrixLogin(context) {
  const current = await context.driver.executeScript('return localStorage.getItem("current_user_id")').catch(() => null);
  if (current !== context.matrixUser.id) await loginThroughUi(context, context.matrixUser);
}

const preconditions = 'Frontend and Flask are running with an isolated test database.';
const cases = [];
const add = (prefix, fields) => {
  const count = cases.filter((c) => c.id.startsWith(prefix)).length + 1;
  cases.push(defineCase({ id: `${prefix}${String(count).padStart(3, '0')}`, preconditions, ...fields }));
};

// ---- Signup: names the form rejects --------------------------------------------------------
['Ann1', 'J0hn', 'Mary_Ann', "O'Neil", 'Anne-Marie', 'Dr.Who', 'Ravi@', 'Ana#', '李明', 'José', 'Zoë', '12345', 'Name!', 'A.B',
  'Sam$', 'Tom&Jerry', 'Raj%', 'X+Y', 'Emoji😀', 'Neha*'].forEach((name) => add('SGN', {
  module: 'Signup validation', scenario: `Name "${name}" is rejected`,
  description: 'Register with a name that contains characters other than letters.',
  steps: 'Open Create Account; enter the name, a valid Gmail and password twice; submit.',
  testData: { name }, expectedResult: RED,
  execute: (context) => expectSignupError(context, { name, email: freshEmail('name'), password: PASSWORD }, RED),
}));

// ---- Signup: email formats the form rejects ------------------------------------------------
['plainaddress', 'no-at.gmail.com', '@gmail.com', 'user@', 'user@gmail', 'user@.com', 'user@gmail.c', 'user name@gmail.com',
  'user@@gmail.com', 'user@gm ail.com', 'user!@gmail.com', 'user@gmail.com.', 'user#x@gmail.com', '"quoted"@gmail.com',
  'user@gmail.1com', 'user@gmail.co1', 'user,a@gmail.com', 'user;a@gmail.com', 'user@gmail,com', 'user(at)gmail.com'].forEach((email) => add('SGN', {
  module: 'Signup validation', scenario: `Email "${email}" is rejected`,
  description: 'Register with a badly formed email address.',
  steps: 'Open Create Account; enter a valid name, the email and a valid password twice; submit.',
  testData: { email }, expectedResult: RED,
  execute: (context) => expectSignupError(context, { name: 'Matrix', email, password: PASSWORD }, RED),
}));

// ---- Signup: passwords the form rejects ----------------------------------------------------
[['Aa1!a', '5 characters'], ['Aa1!aaaaa', '9 characters'], ['aa1!aa', 'no uppercase'], ['AA1!AA', 'no lowercase'], ['Aaa!aa', 'no digit'],
  ['Aa1aaa', 'no symbol'], ['Aa1~aa', 'unsupported symbol ~'], ['Aa1! aa', 'a space'], ['Aa1-aa', 'unsupported symbol -'],
  ['Aa1_aa', 'unsupported symbol _'], ['Aa1+aa', 'unsupported symbol +'], ['Aa1=aa', 'unsupported symbol ='], ['Aa1/aa', 'unsupported symbol /'],
  ['Aa1;aa', 'unsupported symbol ;'], ['Aa1[aa', 'unsupported symbol ['], ["Aa1'aa", 'unsupported symbol \''], ['Aa1`aa', 'unsupported symbol `'],
  ['abcdef', 'lowercase only'], ['ABCDEF', 'uppercase only'], ['123456', 'digits only']].forEach(([password, label]) => add('SGN', {
  module: 'Signup validation', scenario: `Password with ${label} is rejected`,
  description: 'Register with a password that breaks the 6–8 character, upper, lower, digit and symbol rule.',
  steps: 'Open Create Account; enter a valid name and Gmail; enter the password twice; submit.',
  testData: { password }, expectedResult: RED,
  execute: (context) => expectSignupError(context, { name: 'Matrix', email: freshEmail('pw'), password }, RED),
}));

// ---- Signup: required fields and confirmation -----------------------------------------------
[[{ name: '', email: 'x@gmail.com', password: PASSWORD }, 'Full Name is required.', 'empty name'],
  [{ name: '   ', email: 'x@gmail.com', password: PASSWORD }, 'Full Name is required.', 'name of spaces only'],
  [{ name: 'Matrix', email: '', password: PASSWORD }, 'Email address is required.', 'empty email'],
  [{ name: 'Matrix', email: 'x@gmail.com', password: '' }, 'Password is required.', 'empty password'],
  [{ name: 'Matrix', email: 'x@gmail.com', password: PASSWORD, confirm: '' }, 'Please confirm your password.', 'empty confirmation'],
  ...[['Vita1!ab', 'Vita1!ac'], ['Vita1!ab', 'vita1!ab'], ['Vita1!ab', 'Vita1!a'], ['Vita1!ab', 'Vita1!ab '], ['Vita1!ab', ' Vita1!ab'],
    ['Aa1!aa', 'Aa1!ab'], ['Qw2@qw', 'Qw2@qW'], ['Zx3#zx', 'Zx3#zxx'], ['Pk9$pk', 'Pk9%pk']].map(([password, confirm]) => (
    [{ name: 'Matrix', email: 'x@gmail.com', password, confirm }, 'Passwords do not match.', `confirmation "${confirm}" for "${password}"`]))]
  .forEach(([data, message, label]) => add('SGN', {
    module: 'Signup validation', scenario: `Signup with ${label}`,
    description: 'Submit the signup form with a missing or mismatched field.',
    steps: 'Open Create Account; fill the other fields; submit.',
    testData: data, expectedResult: message,
    execute: (context) => expectSignupError(context, data, message),
  }));

// ---- Signup: rules the server enforces --------------------------------------------------------
['Anna Maria', 'Priya Devi', 'Ravi Kumar', 'Lee Ann', 'Mary Jane Watson', 'Sam  Lee', 'Ana Lu', 'Kofi Annan'].forEach((name) => add('SGN', {
  module: 'Signup server rules', scenario: `Name with a space "${name}" is refused by the server`,
  description: 'The form allows spaces; the API accepts letters only and its message is shown.',
  steps: 'Open Create Account; enter the name, a valid Gmail and password; submit.',
  testData: { name }, expectedResult: 'Name must contain only letters, no spaces.',
  execute: (context) => expectSignupError(context, { name, email: freshEmail('space'), password: PASSWORD }, 'Name must contain only letters, no spaces.'),
}));
['yahoo.com', 'outlook.com', 'hotmail.com', 'gmail.co', 'example.com', 'gmail.com.evil.com', 'saveetha.edu', 'mail.org'].forEach((domain) => add('SGN', {
  module: 'Signup server rules', scenario: `Email domain ${domain} is refused by the server`,
  description: 'Only gmail.com, saveetha.com and mail.com addresses may register.',
  steps: 'Open Create Account; enter a valid name, an address at the domain and a valid password; submit.',
  testData: { domain }, expectedResult: 'Invalid email domain.',
  execute: (context) => expectSignupError(context, { name: 'Matrix', email: `matrix.${process.pid}@${domain}`, password: PASSWORD }, 'Invalid email domain.'),
}));
add('SGN', {
  module: 'Signup server rules', scenario: 'Registered email cannot sign up again',
  description: 'Register with the email of an existing account.',
  steps: 'Open Create Account; enter the existing email; submit.',
  testData: {}, expectedResult: 'Email already exists! Please login.',
  execute: (context) => expectSignupError(context, { name: 'Matrix', email: context.matrixUser.email, password: PASSWORD }, 'Email already exists! Please login.'),
});

// ---- Signup: successful registrations ------------------------------------------------------
[['Kavya', 'gmail.com', 'Kav1!ya'], ['Arjun', 'saveetha.com', 'Arj2@un'], ['Meena', 'mail.com', 'Mee3#na'],
  ['Rahul', 'gmail.com', 'Rah4$ul!'], ['Divya', 'saveetha.com', 'Div5%ya'], ['Karthik', 'mail.com', 'Kar6&ti']].forEach(([name, domain, password]) => add('SGN', {
  module: 'Signup success', scenario: `${name} registers with a ${domain} address`,
  description: 'Register a new account and land on the dashboard.',
  steps: 'Open Create Account; fill all fields; submit; wait for Health Analytics; read the profile from the API.',
  testData: { name, domain, password }, expectedResult: 'The dashboard opens and the API profile has the same name.',
  execute: async (context) => {
    const email = `matrix.${name.toLowerCase()}.${process.pid}@${domain}`;
    await submitSignup(context, { name, email, password });
    await waitForText(context.driver, 'Health Analytics');
    const userId = await context.driver.executeScript('return localStorage.getItem("current_user_id")');
    context.cleanupUserIds.add(String(userId));
    const profile = await apiRequest(context.apiBaseUrl, `/get_profile?user_id=${encodeURIComponent(userId)}`);
    assert.equal(profile.full_name, name);
    return `Registered ${email} as user ${userId}`;
  },
}));

// ---- Login: rejected credentials -----------------------------------------------------------
['Vita1!ac', 'vita1!ab', 'VITA1!AB', 'Vita1!a', 'Vita1!abc', ' Vita1!ab', 'Vita2!ab', 'Vita1@ab', "' OR '1'='1", 'password', '123456', 'Vita1!ab!'].forEach((password) => add('LGN', {
  module: 'Login validation', scenario: `Wrong password "${password}"`,
  description: 'Log in to an existing account with a wrong password.',
  steps: 'Open the login page; enter the account email and the password; submit.',
  testData: { password }, expectedResult: 'Invalid email or password.',
  execute: async (context) => {
    await submitLogin(context, context.matrixUser.email, password);
    await waitForText(context.driver, 'Invalid email or password.');
    return 'Login refused with "Invalid email or password."';
  },
}));
['nobody@gmail.com', 'ghost@saveetha.com', 'missing@mail.com', 'random.user@gmail.com', 'a@gmail.com', 'test@test.com', 'admin@gmail.com',
  'root@mail.com', 'user+tag@gmail.com', 'first.last@saveetha.com', 'x123@gmail.com', 'unknown@yahoo.com'].forEach((email) => add('LGN', {
  module: 'Login validation', scenario: `Unknown account ${email}`,
  description: 'Log in with an email that has no account; the message must not reveal that.',
  steps: 'Open the login page; enter the email and a valid-looking password; submit.',
  testData: { email }, expectedResult: 'Invalid email or password.',
  execute: async (context) => {
    await submitLogin(context, email.replace('@', `.${process.pid}@`), PASSWORD);
    await waitForText(context.driver, 'Invalid email or password.');
    return 'Login refused with the same message as a wrong password';
  },
}));
[['', PASSWORD, 'empty email', 'login-email'], ['x@gmail.com', '', 'empty password', 'login-password'], ['', '', 'both empty', 'login-email']].forEach(([email, password, label, field]) => add('LGN', {
  module: 'Login validation', scenario: `Login with ${label}`,
  description: 'Submit the login form with a missing field.',
  steps: 'Open the login page; leave the field empty; submit; read the browser validation state.',
  testData: { email, password }, expectedResult: 'The browser blocks the submit, flags the empty field as required and stays on Welcome Back.',
  execute: async (context) => {
    await submitLogin(context, email, password);
    const message = await context.driver.executeScript(`const el = document.querySelector('[data-testid="${field}"]'); return el.validity.valueMissing ? el.validationMessage : '';`);
    assert.ok(message, `${field} should be flagged as required`);
    await waitForText(context.driver, 'Welcome Back');
    const userId = await context.driver.executeScript('return localStorage.getItem("current_user_id")');
    assert.ok(!userId, 'Nobody may be signed in');
    return `Blocked by the browser: "${message}"`;
  },
}));

// ---- Navigation at desktop and laptop sizes -------------------------------------------------
const pages = [['Home', 'Health Analytics'], ['Nutrition', 'Profile Incomplete'], ['Food Log', 'Food Log'], ['Fitness', 'Profile Incomplete'],
  ['Activity', 'Activity & Health'], ['Profile', 'My Profile']];
[[1024, 768], [1152, 864], [1280, 720], [1280, 800], [1366, 768], [1440, 900], [1536, 864], [1600, 900], [1920, 1080], [2560, 1440]].forEach(([width, height]) => {
  pages.forEach(([nav, heading]) => add('NAV', {
    module: 'Navigation by screen size', scenario: `Open ${nav} at ${width}×${height}`,
    description: `Use the sidebar to open ${nav} on a ${width}×${height} screen.`,
    steps: `Sign in; resize to ${width}×${height}; click ${nav}; read the page heading; check for sideways scrolling.`,
    testData: { width, height, page: nav }, expectedResult: `${heading} is shown and the page fits the width.`,
    execute: async (context) => {
      await ensureMatrixLogin(context);
      await setViewport(context.driver, width, height);
      await clickNavigation(context.driver, nav);
      await waitForText(context.driver, heading);
      assert.equal(await pageTitle(context.driver), heading);
      const overflow = await context.driver.executeScript('return document.documentElement.scrollWidth - window.innerWidth');
      assert.ok(overflow <= 1, `Page is ${overflow}px wider than the screen`);
      return `${heading} shown, no sideways scroll`;
    },
  }));
});

// ---- Food Log entries ------------------------------------------------------------------------
const foods = [
  ['Masala Dosa', 387, 'breakfast'], ['Idli Sambar', 270, 'breakfast'], ['Poha', 250, 'breakfast'], ['Upma', 240, 'breakfast'], ['Aloo Paratha', 330, 'breakfast'],
  ['Pongal', 310, 'breakfast'], ['Banana Smoothie', 210, 'breakfast'], ['Boiled Eggs', 155, 'breakfast'], ['Paneer Butter Masala', 450, 'lunch'], ['Chicken Biryani', 620, 'lunch'],
  ['Rajma Chawal', 480, 'lunch'], ['Curd Rice', 330, 'lunch'], ['Veg Pulao', 390, 'lunch'], ['Fish Curry', 410, 'lunch'], ['Chole Bhature', 650, 'lunch'],
  ['Lemon Rice', 360, 'lunch'], ['Dal Tadka', 260, 'dinner'], ['Chapati and Sabzi', 340, 'dinner'], ['Palak Paneer', 380, 'dinner'], ['Egg Curry', 300, 'dinner'],
  ['Grilled Fish', 350, 'dinner'], ['Mushroom Soup', 180, 'dinner'], ['Vegetable Khichdi', 320, 'dinner'], ['Tandoori Chicken', 420, 'dinner'], ['Roasted Peanuts', 160, 'snack'],
  ['Fruit Chaat', 120, 'snack'], ['Sprouts Salad', 140, 'snack'], ['Masala Chai', 90, 'snack'], ['Samosa', 260, 'snack'], ['Almonds', 170, 'snack'],
  ['Ragi Mudde', 290, 'lunch'], ['Appam with Stew', 360, 'breakfast'], ['Sambar Rice', 400, 'lunch'], ['Vada Pav', 290, 'snack'],
  ['Methi Thepla', 230, 'breakfast'], ['Prawn Fry', 330, 'dinner'], ['Coconut Water', 45, 'snack'], ['Bisi Bele Bath', 420, 'dinner'],
];
foods.forEach(([foodName, calories, mealType], i) => {
  const date = localIsoDate(-(i % 6));
  const macros = { protein_g: 5 + (i % 20), carbs_g: 10 + i, fats_g: 2 + (i % 9) };
  add('FDL', {
    module: 'Food Log entries', scenario: `Log ${foodName} for ${mealType}`,
    description: `Add ${foodName} (${calories} kcal) as ${mealType} dated ${date}.`,
    steps: 'Open Food Log; fill name, calories, macros, meal and date; save; check the API and the history row.',
    testData: { food_name: foodName, calories, meal_type: mealType, date, ...macros },
    expectedResult: 'Food entry added. The API stores the same values and the row appears in history.',
    execute: async (context) => {
      await ensureMatrixLogin(context);
      await setViewport(context.driver, 1440, 900);
      await clickNavigation(context.driver, 'Food Log');
      await waitForText(context.driver, 'Food Log');
      await fillTestId(context.driver, 'food-name', foodName);
      await fillTestId(context.driver, 'food-calories', calories);
      await fillTestId(context.driver, 'food-protein', macros.protein_g);
      await fillTestId(context.driver, 'food-carbs', macros.carbs_g);
      await fillTestId(context.driver, 'food-fat', macros.fats_g);
      await selectTestId(context.driver, 'food-meal-type', mealType);
      await fillTestId(context.driver, 'food-date', date);
      await clickTestId(context.driver, 'food-save');
      await waitForText(context.driver, 'Food entry added.');
      const { food_logs: logs } = await apiRequest(context.apiBaseUrl, `/food_logs?user_id=${context.matrixUser.id}`);
      const log = logs.find((entry) => entry.food_name === foodName);
      assert.ok(log, `${foodName} should be stored`);
      assert.equal(log.calories, calories);
      assert.equal(log.meal_type, mealType);
      assert.equal(log.date, date);
      await findTextInRow(context.driver, `food-row-${log.id}`, foodName);
      return `Stored food log ${log.id}: ${foodName}, ${calories} kcal, ${mealType}, ${date}`;
    },
  });
});

// ---- Activity entries ------------------------------------------------------------------------
const activities = [
  ...[1200, 3500, 5000, 6400, 7500, 8800, 10000, 12500, 15000, 20000].map((value) => ['steps', value]),
  ...[300, 360, 390, 420, 450, 480, 510, 540, 240, 600].map((value) => ['sleep_mins', value]),
  ...[10, 15, 20, 25, 30, 45, 60, 75, 90, 120].map((value) => ['workout_mins', value]),
];
activities.forEach(([metric, value], i) => {
  const date = localIsoDate(-(i % 6));
  const label = { steps: 'steps', sleep_mins: 'minutes of sleep', workout_mins: 'workout minutes' }[metric];
  add('ACL', {
    module: 'Activity entries', scenario: `Log ${value} ${label} on ${date}`,
    description: `Add a ${metric} entry of ${value} dated ${date}.`,
    steps: 'Open Activity; choose the metric; enter value and date; save; check the API and the history row.',
    testData: { metric, value, date }, expectedResult: 'Activity entry added. The API stores it and the row appears in history.',
    execute: async (context) => {
      await ensureMatrixLogin(context);
      await setViewport(context.driver, 1440, 900);
      await clickNavigation(context.driver, 'Activity');
      await waitForText(context.driver, 'Activity & Health');
      await selectTestId(context.driver, 'activity-metric', metric);
      await fillTestId(context.driver, 'activity-value', value);
      await fillTestId(context.driver, 'activity-date', date);
      await clickTestId(context.driver, 'activity-save');
      await waitForText(context.driver, 'Activity entry added.');
      const { health_logs: logs } = await apiRequest(context.apiBaseUrl, `/health_logs?user_id=${context.matrixUser.id}`);
      const log = logs.find((entry) => entry.metric === metric && entry.value === value && entry.date === date);
      assert.ok(log, `${metric}=${value} on ${date} should be stored`);
      await findTextInRow(context.driver, `activity-row-${log.id}`, String(value));
      return `Stored activity log ${log.id}: ${metric} ${value} on ${date}`;
    },
  });
});

export const scenarioMatrixSuite = {
  name: 'Scenario Matrix',
  report: '06-scenario-matrix-report.xlsx',
  cases,
  before: async (context) => {
    context.matrixUser = await createApiUser(context, 'matrix');
  },
  after: async (context) => {
    await setViewport(context.driver, 1440, 900).catch(() => {});
  },
};
