# VitaSync Selenium E2E

Run the end-to-end browser suite from `vitasync_web/VitaSync`:

```sh
npm run test:e2e
```

The runner starts the Vite frontend and an isolated in-memory API fixture, then drives headless Google Chrome with Selenium. It does not create or modify records in the Flask application's database. Selenium and ExcelJS are already included in the frontend project's development dependencies; Chrome must be installed for Selenium Manager to launch the browser.

The suite covers signup validation and completion, dashboard/profile navigation, nutrition and fitness entry flows, AI chat, account information/security pages, logout, and login failure/success. It writes `reports/selenium-e2e-report.xlsx` with a summary and detailed result rows. Screenshots for failed scenarios are saved in the same folder.

The fixture intentionally supplies deterministic responses for browser testing. To test the live Flask backend as well, run a separate integration environment with disposable test data and point Vite's `API_PROXY_TARGET` at that backend; do not use production accounts or data for automated tests.