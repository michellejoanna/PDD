// Runs a catalogue of distinct test scenarios and writes one Excel workbook for them.
// The same file is copied into load-tests, security-tests and appium-tests so each folder runs on its own.
import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import ExcelJS from 'exceljs';

const STATUS_FILL = { PASS: 'FFE8F5E9', FAIL: 'FFFDECEA', 'NOT EXECUTED': 'FFF5F5F5' };

function styleHeader(sheet) {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF263238' } };
  row.alignment = { vertical: 'middle' };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } };
}

export function durationStats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return { min: 0, avg: 0, p50: 0, p95: 0, max: 0 };
  const pick = (p) => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
  return {
    min: sorted[0],
    avg: Math.round(sorted.reduce((sum, v) => sum + v, 0) / sorted.length),
    p50: pick(0.5),
    p95: pick(0.95),
    max: sorted[sorted.length - 1],
  };
}

function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(timer)),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} took longer than ${ms / 1000}s`)), ms); }),
  ]);
}

/**
 * Runs each scenario once, in order. A scenario is
 * { id, module, scenario, description, preconditions, steps, testData, expectedResult, run(ctx) -> actual }.
 * run() throws (for example with assert) when the result is not what was expected.
 */
export async function runScenarios(scenarios, context, { timeoutMs = 60000, deadline = 0, progressEvery = 25, onFail } = {}) {
  const ids = new Set();
  for (const s of scenarios) {
    if (ids.has(s.id)) throw new Error(`Duplicate scenario id ${s.id}`);
    ids.add(s.id);
  }
  const results = [];
  let stopReason = '';
  for (const s of scenarios) {
    if (!stopReason && deadline && Date.now() > deadline) stopReason = 'Time budget used up';
    if (!stopReason && context?.stopReason) stopReason = context.stopReason; // set by the caller, e.g. too many failures in a row
    if (stopReason) {
      results.push({ ...s, status: 'NOT EXECUTED', durationMs: 0, actual: '', error: stopReason });
      continue;
    }
    const start = performance.now();
    try {
      const actual = await withTimeout(s.run(context), s.timeoutMs || timeoutMs, s.id);
      results.push({ ...s, status: 'PASS', durationMs: Math.round(performance.now() - start), actual: String(actual ?? 'As expected'), error: '' });
    } catch (error) {
      const durationMs = Math.round(performance.now() - start);
      results.push({ ...s, status: 'FAIL', durationMs, actual: 'Did not match the expected result.', error: error.message });
      console.error(`[FAIL] ${s.id} ${s.scenario}: ${error.message.split('\n')[0]}`);
      if (onFail) await onFail(s, error).catch(() => {});
    }
    if (progressEvery && results.length % progressEvery === 0) {
      const passed = results.filter((r) => r.status === 'PASS').length;
      console.log(`[PROGRESS] ${results.length}/${scenarios.length} done, ${passed} passed`);
    }
  }
  return { results, stopReason };
}

export async function writeScenarioReport({ file, section, results, startedAt, durationMs, extraSummary = [], extraSheets = [] }) {
  await mkdir(dirname(file), { recursive: true });
  const count = (status) => results.filter((r) => r.status === status).length;
  const passed = count('PASS');
  const failed = count('FAIL');
  const notExecuted = count('NOT EXECUTED');
  const executed = passed + failed;
  const stats = durationStats(results.filter((r) => r.status !== 'NOT EXECUTED').map((r) => r.durationMs));
  const modules = [...new Set(results.map((r) => r.module))];
  const wb = new ExcelJS.Workbook();
  wb.creator = `VitaSync ${section}`;

  const tc = wb.addWorksheet('Test Cases');
  tc.columns = [
    { header: 'Test Case ID', key: 'id', width: 14 },
    { header: 'Module', key: 'module', width: 24 },
    { header: 'Test Scenario', key: 'scenario', width: 44 },
    { header: 'Test Description', key: 'description', width: 60 },
    { header: 'Preconditions', key: 'preconditions', width: 40 },
    { header: 'Test Steps', key: 'steps', width: 56 },
    { header: 'Test Data', key: 'testData', width: 40 },
    { header: 'Expected Result', key: 'expectedResult', width: 50 },
    { header: 'Actual Result', key: 'actual', width: 50 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Duration (ms)', key: 'durationMs', width: 14 },
    { header: 'Error', key: 'error', width: 50 },
  ];
  for (const r of results) {
    const row = tc.addRow({ ...r, testData: typeof r.testData === 'string' ? r.testData : JSON.stringify(r.testData ?? {}) });
    row.getCell('status').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STATUS_FILL[r.status] || 'FFFFFFFF' } };
    row.alignment = { vertical: 'top', wrapText: true };
  }
  styleHeader(tc);

  const summary = wb.addWorksheet('Execution Summary');
  summary.columns = [{ header: 'Metric', key: 'metric', width: 34 }, { header: 'Result', key: 'result', width: 60 }];
  summary.addRows([
    { metric: 'Section', result: section },
    { metric: 'Started', result: startedAt.toISOString() },
    { metric: 'Total time (seconds)', result: Number((durationMs / 1000).toFixed(2)) },
    { metric: 'Distinct test scenarios', result: results.length },
    { metric: 'Modules covered', result: modules.length },
    { metric: 'Passed', result: passed },
    { metric: 'Failed', result: failed },
    { metric: 'Not executed', result: notExecuted },
    { metric: 'Pass rate (executed)', result: executed ? `${((passed / executed) * 100).toFixed(2)}%` : '0.00%' },
    { metric: 'Min duration (ms)', result: stats.min },
    { metric: 'Average duration (ms)', result: stats.avg },
    { metric: 'P95 duration (ms)', result: stats.p95 },
    { metric: 'Max duration (ms)', result: stats.max },
    ...extraSummary,
  ]);
  styleHeader(summary);

  const failedSheet = wb.addWorksheet('Failed Tests');
  failedSheet.columns = [
    { header: 'Test Case ID', key: 'id', width: 14 },
    { header: 'Module', key: 'module', width: 24 },
    { header: 'Test Scenario', key: 'scenario', width: 44 },
    { header: 'Expected Result', key: 'expectedResult', width: 50 },
    { header: 'Error', key: 'error', width: 70 },
  ];
  results.filter((r) => r.status !== 'PASS').forEach((r) => failedSheet.addRow(r));
  if (!failed && !notExecuted) failedSheet.addRow({ id: '-', scenario: 'No failed tests' });
  styleHeader(failedSheet);

  const moduleSheet = wb.addWorksheet('Module Analysis');
  moduleSheet.columns = [
    { header: 'Module', key: 'module', width: 30 },
    { header: 'Scenarios', key: 'total', width: 12 },
    { header: 'Passed', key: 'passed', width: 10 },
    { header: 'Failed', key: 'failed', width: 10 },
    { header: 'Pass rate', key: 'rate', width: 12 },
    { header: 'Average duration (ms)', key: 'avg', width: 22 },
  ];
  for (const module of modules) {
    const rows = results.filter((r) => r.module === module);
    const ok = rows.filter((r) => r.status === 'PASS').length;
    moduleSheet.addRow({
      module, total: rows.length, passed: ok, failed: rows.filter((r) => r.status === 'FAIL').length,
      rate: `${((ok / rows.length) * 100).toFixed(1)}%`, avg: durationStats(rows.map((r) => r.durationMs)).avg,
    });
  }
  styleHeader(moduleSheet);

  for (const { name, columns, rows } of extraSheets) {
    const sheet = wb.addWorksheet(name);
    sheet.columns = columns;
    rows.forEach((row) => sheet.addRow(row));
    styleHeader(sheet);
  }

  await wb.xlsx.writeFile(file);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = [`### ${section}`, `${results.length} distinct scenarios: ${passed} passed, ${failed} failed, ${notExecuted} not executed`, '', '| Module | Scenarios | Passed |', '|---|---|---|'];
    for (const module of modules) {
      const rows = results.filter((r) => r.module === module);
      lines.push(`| ${module} | ${rows.length} | ${rows.filter((r) => r.status === 'PASS').length} |`);
    }
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
  }
  return { passed, failed, notExecuted, stats };
}
