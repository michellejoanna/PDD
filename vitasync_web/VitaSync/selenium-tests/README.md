# VitaSync Selenium E2E

Node.js Selenium WebDriver tests for the complete VitaSync web application live in this folder. They drive Chrome against the real Vite frontend and Flask backend, then write Excel analysis workbooks.

## Layout

```
selenium-tests/
  run-all.js                 # starts Flask + Vite, runs suites, writes Excel
  tests/
    authentication/          # splash/login/signup/logout
    dashboard/               # Home, Nutrition, Food Log, Fitness, Activity, Profile, About, Security, AI
    food-nutrition/          # create / edit / delete meals and daily totals
    activity-health/         # steps, sleep, workout create / edit / delete
    integration-e2e/         # cross-page persistence, user isolation, session recovery
  utils/                     # browser helpers, API helpers, Excel reports
  reports/                   # generated .xlsx (gitignored)
  logs/                      # generated .log (gitignored)
  screenshots/               # failure screenshots (gitignored)
```

## Run

From `vitasync_web/VitaSync` (Chrome and a matching ChromeDriver required):

```sh
npm run test:e2e              # full application
npm run test:e2e:auth
npm run test:e2e:dashboard
npm run test:e2e:food
npm run test:e2e:activity
npm run test:e2e:integration
```

Local runs use an isolated SQLite file at `reports/selenium-e2e.sqlite`. Set `DATABASE_URL` to use MySQL instead. Selenium and ExcelJS are frontend `devDependencies`.

## Excel reports

Each suite writes a workbook under `reports/`:

- `01-authentication-report.xlsx`
- `02-dashboard-navigation-report.xlsx`
- `03-food-nutrition-report.xlsx`
- `04-activity-health-report.xlsx`
- `05-integration-e2e-report.xlsx`

A combined analysis workbook is also written:

- `00-complete-e2e-analysis.xlsx`

Sheets include Test Cases, Execution Summary, Failed Tests, Module Analysis, Suite Analysis, Duration Analysis, and pass/fail charts.

The tests create uniquely namespaced accounts and delete them through Flask's account-cleanup route. They do not call the external Gemini food-image analysis service.
