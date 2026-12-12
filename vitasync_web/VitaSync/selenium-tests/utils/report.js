import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import ExcelJS from 'exceljs';

const caseColumns = [
  { header: 'Test Case ID', key: 'id', width: 16 },
  { header: 'Module', key: 'module', width: 24 },
  { header: 'Test Scenario', key: 'scenario', width: 34 },
  { header: 'Test Description', key: 'description', width: 64 },
  { header: 'Preconditions', key: 'preconditions', width: 48 },
  { header: 'Test Steps', key: 'steps', width: 72 },
  { header: 'Test Data', key: 'testData', width: 54 },
  { header: 'Expected Result', key: 'expectedResult', width: 58 },
  { header: 'Actual Result', key: 'actualResult', width: 58 },
  { header: 'Execution Status', key: 'status', width: 18 },
  { header: 'Execution Duration (ms)', key: 'durationMs', width: 24 },
  { header: 'Error Details', key: 'errorDetails', width: 72 },
  { header: 'Screenshot Reference', key: 'screenshot', width: 64 },
];

const statusNames = ['PASS', 'FAIL', 'BLOCKED', 'NOT EXECUTED'];
const statusColors = ['#14804A', '#C0392B', '#B7791F', '#687386'];

function countsFor(results) {
  return Object.fromEntries(statusNames.map((status) => [status, results.filter((result) => result.status === status).length]));
}

function durationStats(results) {
  const times = results.filter((result) => result.status === 'PASS' || result.status === 'FAIL').map((result) => result.durationMs).sort((a, b) => a - b);
  if (!times.length) return [];
  const avg = times.reduce((sum, value) => sum + value, 0) / times.length;
  const p95 = times[Math.min(times.length - 1, Math.ceil(times.length * 0.95) - 1)];
  return [
    { metric: 'Min case duration (ms)', result: times[0] },
    { metric: 'Average case duration (ms)', result: Math.round(avg) },
    { metric: 'P95 case duration (ms)', result: p95 },
    { metric: 'Max case duration (ms)', result: times[times.length - 1] },
  ];
}

function styleHeader(sheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF263238' } };
  header.alignment = { vertical: 'middle', wrapText: true };
  header.height = 32;
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
}

// Charts are drawn in the browser; if it is broken or slow, the report is written without them.
async function renderCharts(driver, chartData) {
  try {
    return await Promise.race([
      drawCharts(driver, chartData),
      new Promise((resolve) => setTimeout(() => resolve([]), 15000)),
    ]);
  } catch (error) {
    console.error(`[REPORT] Charts skipped: ${error.message}`);
    return [];
  }
}

async function drawCharts(driver, chartData) {
  const images = await driver.executeAsyncScript((data, done) => {
    const palette = ['#138A62', '#C74440', '#D99818', '#738197'];
    const makeCanvas = (title) => {
      const canvas = document.createElement('canvas');
      canvas.width = 520;
      canvas.height = 260;
      const context = canvas.getContext('2d');
      context.fillStyle = '#FFFFFF';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#17212B';
      context.font = 'bold 18px sans-serif';
      context.fillText(title, 18, 30);
      return { canvas, context };
    };
    const barChart = (title, labels, values, colors) => {
      const { canvas, context } = makeCanvas(title);
      const max = Math.max(1, ...values);
      const baseline = 220;
      const chartHeight = 155;
      const slot = 440 / Math.max(1, labels.length);
      labels.forEach((label, index) => {
        const height = Math.max(values[index] ? 4 : 0, chartHeight * values[index] / max);
        const x = 50 + index * slot + slot * 0.2;
        context.fillStyle = colors[index % colors.length];
        context.fillRect(x, baseline - height, slot * 0.6, height);
        context.fillStyle = '#263238';
        context.font = '12px sans-serif';
        context.textAlign = 'center';
        context.fillText(String(values[index]), x + slot * 0.3, baseline - height - 7);
        context.fillText(label, x + slot * 0.3, 242);
      });
      context.strokeStyle = '#D8DEE5';
      context.beginPath();
      context.moveTo(38, baseline);
      context.lineTo(500, baseline);
      context.stroke();
      return canvas.toDataURL('image/png');
    };
    const pieChart = (title, labels, values, colors) => {
      const { canvas, context } = makeCanvas(title);
      const total = Math.max(1, values.reduce((sum, value) => sum + value, 0));
      let start = -Math.PI / 2;
      values.forEach((value, index) => {
        const end = start + Math.PI * 2 * value / total;
        context.beginPath();
        context.moveTo(145, 150);
        context.arc(145, 150, 88, start, end);
        context.closePath();
        context.fillStyle = colors[index % colors.length];
        context.fill();
        start = end;
      });
      labels.forEach((label, index) => {
        context.fillStyle = colors[index % colors.length];
        context.fillRect(275, 84 + index * 34, 15, 15);
        context.fillStyle = '#263238';
        context.font = '13px sans-serif';
        context.textAlign = 'left';
        context.fillText(`${label}: ${values[index]}`, 300, 97 + index * 34);
      });
      return canvas.toDataURL('image/png');
    };

    const charts = [
      barChart('Pass versus fail', ['Passed', 'Failed'], [data.counts.PASS, data.counts.FAIL], [palette[0], palette[1]]),
      barChart('Module-wise execution', data.modules.map((item) => item.name), data.modules.map((item) => item.total), data.modules.map((_, index) => palette[index % palette.length])),
      pieChart('Test status distribution', data.statuses.map((item) => item.name), data.statuses.map((item) => item.value), data.statuses.map((_, index) => palette[index % palette.length])),
    ];
    done(charts);
  }, chartData);
  return images.map((image) => Buffer.from(image.slice(image.indexOf(',') + 1), 'base64'));
}

export async function writeSuiteReport({ suite, results, startedAt, durationMs, reportDir, logPath, driver }) {
  await mkdir(reportDir, { recursive: true });
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'VitaSync Selenium E2E';
  workbook.created = new Date();
  workbook.subject = `${suite.name} Selenium execution results`;
  const counts = countsFor(results);
  const total = results.length;
  const passed = counts.PASS;
  const failed = counts.FAIL;
  const blocked = counts.BLOCKED;
  const notExecuted = counts['NOT EXECUTED'];
  const passPercent = total ? passed / total : 0;
  const failPercent = total ? failed / total : 0;

  const testCases = workbook.addWorksheet('Test Cases');
  testCases.columns = caseColumns;
  testCases.addRows(results.map((result) => ({
    id: result.id,
    module: result.module,
    scenario: result.scenario,
    description: result.description,
    preconditions: result.preconditions,
    steps: result.steps,
    testData: result.testData,
    expectedResult: result.expectedResult,
    actualResult: result.actualResult,
    status: result.status,
    durationMs: result.durationMs,
    errorDetails: result.errorDetails,
    screenshot: result.screenshot,
  })));
  styleHeader(testCases);
  testCases.autoFilter = { from: 'A1', to: 'M1' };
  testCases.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    row.alignment = { vertical: 'top', wrapText: true };
    const statusCell = row.getCell('status');
    const colorIndex = statusNames.indexOf(statusCell.value);
    statusCell.font = { bold: true, color: { argb: ['FF138A62', 'FFC74440', 'FFB7791F', 'FF738197'][colorIndex] || 'FF263238' } };
  });

  const summary = workbook.addWorksheet('Execution Summary');
  summary.columns = [{ header: 'Metric', key: 'metric', width: 34 }, { header: 'Result', key: 'result', width: 34 }];
  summary.addRows([
    { metric: 'Suite', result: suite.name },
    { metric: 'Execution started', result: startedAt.toISOString() },
    { metric: 'Execution completed', result: new Date().toISOString() },
    { metric: 'Total execution time (seconds)', result: (durationMs / 1000).toFixed(2) },
    { metric: 'Total test cases', result: total },
    { metric: 'Passed', result: passed },
    { metric: 'Failed', result: failed },
    { metric: 'Blocked', result: blocked },
    { metric: 'Not Executed', result: notExecuted },
    { metric: 'Pass percentage', result: `${(passPercent * 100).toFixed(2)}%` },
    { metric: 'Fail percentage', result: `${(failPercent * 100).toFixed(2)}%` },
    ...durationStats(results),
  ]);
  styleHeader(summary);

  const failedTests = workbook.addWorksheet('Failed Tests');
  failedTests.columns = caseColumns;
  const failures = results.filter((result) => result.status === 'FAIL');
  failedTests.addRows(failures.map((result) => ({ ...result })));
  styleHeader(failedTests);
  failedTests.autoFilter = { from: 'A1', to: 'M1' };
  if (!failures.length) failedTests.addRow({ id: 'No failed cases', actualResult: 'Every executed case passed or was blocked/not executed as recorded in Test Cases.' });

  const modules = new Map();
  for (const result of results) {
    const moduleCounts = modules.get(result.module) || { name: result.module, total: 0, PASS: 0, FAIL: 0, BLOCKED: 0, 'NOT EXECUTED': 0 };
    moduleCounts.total += 1;
    moduleCounts[result.status] += 1;
    modules.set(result.module, moduleCounts);
  }
  const moduleRows = [...modules.values()];
  const moduleAnalysis = workbook.addWorksheet('Module Analysis');
  moduleAnalysis.columns = [
    { header: 'Module', key: 'name', width: 34 },
    { header: 'Total', key: 'total', width: 14 },
    { header: 'Passed', key: 'PASS', width: 14 },
    { header: 'Failed', key: 'FAIL', width: 14 },
    { header: 'Blocked', key: 'BLOCKED', width: 14 },
    { header: 'Not Executed', key: 'NOT EXECUTED', width: 18 },
    { header: 'Pass %', key: 'passPercent', width: 14 },
  ];
  moduleAnalysis.addRows(moduleRows.map((row) => ({ ...row, passPercent: row.total ? `${((row.PASS / row.total) * 100).toFixed(2)}%` : '0%' })));
  styleHeader(moduleAnalysis);

  const chartBuffers = await renderCharts(driver, {
    counts,
    modules: moduleRows,
    statuses: statusNames.map((name) => ({ name, value: counts[name] })),
  });
  chartBuffers.forEach((buffer, index) => {
    const imageId = workbook.addImage({ buffer, extension: 'png' });
    summary.addImage(imageId, { tl: { col: 0, row: 17 + index * 17 }, ext: { width: 520, height: 260 } });
  });

  const reportPath = join(reportDir, suite.report);
  await workbook.xlsx.writeFile(reportPath);
  const logLines = [
    `${suite.name} Selenium E2E execution`,
    `Started: ${startedAt.toISOString()}`,
    `Duration: ${(durationMs / 1000).toFixed(2)} seconds`,
    `Total: ${total}; Passed: ${passed}; Failed: ${failed}; Blocked: ${blocked}; Not Executed: ${notExecuted}`,
    '',
    ...results.flatMap((result) => [
      `[${result.status}] ${result.id} ${result.scenario} (${result.durationMs} ms)`,
      `Description: ${result.description}`,
      `Expected: ${result.expectedResult}`,
      `Actual: ${result.actualResult}`,
      result.errorDetails ? `Error: ${result.errorDetails}` : '',
      result.screenshot ? `Screenshot: ${result.screenshot}` : '',
      '',
    ]),
  ];
  await writeFile(logPath, `${logLines.join('\n')}\n`, 'utf8');
  return { reportPath, counts, total };
}

export async function writeCombinedReport({ suiteRuns, startedAt, durationMs, reportDir, driver }) {
  await mkdir(reportDir, { recursive: true });
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'VitaSync Selenium E2E';
  workbook.created = new Date();
  workbook.subject = 'Complete application Selenium analysis';

  const allResults = suiteRuns.flatMap((run) => run.results.map((result) => ({ ...result, suite: run.suite })));
  const counts = countsFor(allResults);
  const total = allResults.length;
  const passed = counts.PASS;
  const failed = counts.FAIL;
  const blocked = counts.BLOCKED;
  const notExecuted = counts['NOT EXECUTED'];

  const analysis = workbook.addWorksheet('Excel Analysis');
  analysis.columns = [{ header: 'Metric', key: 'metric', width: 42 }, { header: 'Result', key: 'result', width: 42 }];
  analysis.addRows([
    { metric: 'Application', result: 'VitaSync web application' },
    { metric: 'Test type', result: 'Selenium WebDriver end-to-end' },
    { metric: 'Execution started', result: startedAt.toISOString() },
    { metric: 'Execution completed', result: new Date().toISOString() },
    { metric: 'Total execution time (seconds)', result: (durationMs / 1000).toFixed(2) },
    { metric: 'Suites executed', result: suiteRuns.length },
    { metric: 'Total test cases', result: total },
    { metric: 'Passed', result: passed },
    { metric: 'Failed', result: failed },
    { metric: 'Blocked', result: blocked },
    { metric: 'Not Executed', result: notExecuted },
    { metric: 'Pass percentage', result: `${total ? ((passed / total) * 100).toFixed(2) : '0.00'}%` },
    { metric: 'Fail percentage', result: `${total ? ((failed / total) * 100).toFixed(2) : '0.00'}%` },
    { metric: 'Average case duration (ms)', result: total ? Math.round(allResults.reduce((sum, result) => sum + result.durationMs, 0) / total) : 0 },
  ]);
  styleHeader(analysis);

  const suiteSheet = workbook.addWorksheet('Suite Analysis');
  suiteSheet.columns = [
    { header: 'Suite', key: 'suite', width: 34 },
    { header: 'Total', key: 'total', width: 12 },
    { header: 'Passed', key: 'PASS', width: 12 },
    { header: 'Failed', key: 'FAIL', width: 12 },
    { header: 'Blocked', key: 'BLOCKED', width: 12 },
    { header: 'Not Executed', key: 'NOT EXECUTED', width: 16 },
    { header: 'Pass %', key: 'passPercent', width: 12 },
    { header: 'Duration (s)', key: 'duration', width: 16 },
  ];
  const suiteRows = suiteRuns.map((run) => ({
    suite: run.suite,
    total: run.results.length,
    ...run.counts,
    passPercent: run.results.length ? `${((run.counts.PASS / run.results.length) * 100).toFixed(2)}%` : '0%',
    duration: (run.durationMs / 1000).toFixed(2),
  }));
  suiteSheet.addRows(suiteRows);
  styleHeader(suiteSheet);

  const modules = new Map();
  for (const result of allResults) {
    const moduleCounts = modules.get(result.module) || { name: result.module, total: 0, PASS: 0, FAIL: 0, BLOCKED: 0, 'NOT EXECUTED': 0, durationMs: 0 };
    moduleCounts.total += 1;
    moduleCounts[result.status] += 1;
    moduleCounts.durationMs += result.durationMs;
    modules.set(result.module, moduleCounts);
  }
  const moduleRows = [...modules.values()];
  const moduleAnalysis = workbook.addWorksheet('Module Analysis');
  moduleAnalysis.columns = [
    { header: 'Module', key: 'name', width: 34 },
    { header: 'Total', key: 'total', width: 12 },
    { header: 'Passed', key: 'PASS', width: 12 },
    { header: 'Failed', key: 'FAIL', width: 12 },
    { header: 'Blocked', key: 'BLOCKED', width: 12 },
    { header: 'Not Executed', key: 'NOT EXECUTED', width: 16 },
    { header: 'Pass %', key: 'passPercent', width: 12 },
    { header: 'Duration (s)', key: 'duration', width: 16 },
  ];
  moduleAnalysis.addRows(moduleRows.map((row) => ({
    ...row,
    passPercent: row.total ? `${((row.PASS / row.total) * 100).toFixed(2)}%` : '0%',
    duration: (row.durationMs / 1000).toFixed(2),
  })));
  styleHeader(moduleAnalysis);

  const allCases = workbook.addWorksheet('All Test Cases');
  allCases.columns = [{ header: 'Suite', key: 'suite', width: 28 }, ...caseColumns];
  allCases.addRows(allResults);
  styleHeader(allCases);
  allCases.autoFilter = { from: 'A1', to: 'N1' };
  allCases.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    row.alignment = { vertical: 'top', wrapText: true };
    const statusCell = row.getCell('status');
    const colorIndex = statusNames.indexOf(statusCell.value);
    statusCell.font = { bold: true, color: { argb: ['FF138A62', 'FFC74440', 'FFB7791F', 'FF738197'][colorIndex] || 'FF263238' } };
  });

  const failedTests = workbook.addWorksheet('Failed Tests');
  failedTests.columns = [{ header: 'Suite', key: 'suite', width: 28 }, ...caseColumns];
  const failures = allResults.filter((result) => result.status === 'FAIL');
  failedTests.addRows(failures);
  styleHeader(failedTests);
  if (!failures.length) failedTests.addRow({ suite: 'None', actualResult: 'Every executed case passed or was blocked as recorded in All Test Cases.' });

  const durationSheet = workbook.addWorksheet('Duration Analysis');
  durationSheet.columns = [
    { header: 'Test Case ID', key: 'id', width: 16 },
    { header: 'Suite', key: 'suite', width: 28 },
    { header: 'Scenario', key: 'scenario', width: 42 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Duration (ms)', key: 'durationMs', width: 18 },
  ];
  durationSheet.addRows([...allResults].sort((a, b) => b.durationMs - a.durationMs));
  styleHeader(durationSheet);

  if (driver) {
    const chartBuffers = await renderCharts(driver, {
      counts,
      modules: suiteRows.map((row) => ({ name: row.suite.replace(' and ', ' &\n'), total: row.total })),
      statuses: statusNames.map((name) => ({ name, value: counts[name] })),
    });
    chartBuffers.forEach((buffer, index) => {
      const imageId = workbook.addImage({ buffer, extension: 'png' });
      analysis.addImage(imageId, { tl: { col: 0, row: 16 + index * 17 }, ext: { width: 520, height: 260 } });
    });
  }

  const reportPath = join(reportDir, '00-complete-e2e-analysis.xlsx');
  await workbook.xlsx.writeFile(reportPath);
  return { reportPath, counts, total };
}