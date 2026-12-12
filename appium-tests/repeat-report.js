// Writes one Excel workbook for a single test case repeated many times.
// The same file is copied into load-tests, security-tests and appium-tests so each folder runs on its own.
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import ExcelJS from 'exceljs';

function header(sheet) {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF263238' } };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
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

export async function writeRepeatReport({ file, section, testCase, results, startedAt, durationMs, extraSummary = [], extraColumns = [] }) {
  await mkdir(dirname(file), { recursive: true });
  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.length - passed;
  const stats = durationStats(results.map((r) => r.durationMs));
  const wb = new ExcelJS.Workbook();
  wb.creator = `VitaSync ${section}`;

  const summary = wb.addWorksheet('Summary');
  summary.columns = [{ header: 'Metric', key: 'metric', width: 36 }, { header: 'Result', key: 'result', width: 48 }];
  summary.addRows([
    { metric: 'Section', result: section },
    { metric: 'Test case', result: `${testCase.id} - ${testCase.scenario}` },
    { metric: 'Started', result: startedAt.toISOString() },
    { metric: 'Total time (seconds)', result: Number((durationMs / 1000).toFixed(2)) },
    { metric: 'Repetitions', result: results.length },
    { metric: 'Passed', result: passed },
    { metric: 'Failed', result: failed },
    { metric: 'Pass rate', result: `${results.length ? ((passed / results.length) * 100).toFixed(2) : 0}%` },
    { metric: 'Min duration (ms)', result: stats.min },
    { metric: 'Average duration (ms)', result: stats.avg },
    { metric: 'Median duration (ms)', result: stats.p50 },
    { metric: 'P95 duration (ms)', result: stats.p95 },
    { metric: 'Max duration (ms)', result: stats.max },
    ...extraSummary,
  ]);
  header(summary);

  const tc = wb.addWorksheet('Test Case');
  tc.columns = [{ header: 'Field', key: 'field', width: 22 }, { header: 'Value', key: 'value', width: 90 }];
  tc.addRows(['id', 'module', 'scenario', 'description', 'preconditions', 'steps', 'testData', 'expectedResult']
    .map((field) => ({ field, value: typeof testCase[field] === 'object' ? JSON.stringify(testCase[field]) : testCase[field] ?? '' })));
  tc.getColumn('value').alignment = { wrapText: true, vertical: 'top' };
  header(tc);

  const columns = [
    { header: 'Iteration', key: 'iteration', width: 12 },
    { header: 'Status', key: 'status', width: 10 },
    { header: 'Duration (ms)', key: 'durationMs', width: 15 },
    ...extraColumns,
    { header: 'Actual Result', key: 'actual', width: 60 },
    { header: 'Error', key: 'error', width: 70 },
  ];
  for (const [name, rows] of [['Iterations', results], ['Failed', results.filter((r) => r.status !== 'PASS')]]) {
    const sheet = wb.addWorksheet(name);
    sheet.columns = columns;
    sheet.addRows(rows);
    if (!rows.length) sheet.addRow({ actual: 'No failed iterations.' });
    header(sheet);
    sheet.autoFilter = { from: 'A1', to: { row: 1, column: columns.length } };
    sheet.eachRow((row, n) => {
      if (n === 1) return;
      const cell = row.getCell('status');
      if (cell.value) cell.font = { bold: true, color: { argb: cell.value === 'PASS' ? 'FF138A62' : 'FFC74440' } };
    });
  }

  await wb.xlsx.writeFile(file);
  return { passed, failed, stats };
}
