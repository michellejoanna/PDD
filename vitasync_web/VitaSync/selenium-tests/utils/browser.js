import { By, until } from 'selenium-webdriver';

const timeoutMs = 15000;
const cdpConnections = new WeakMap();

export function appUrl(baseUrl, path = '/') {
  const url = new URL(path, baseUrl);
  url.searchParams.set('e2e', '1');
  return url.toString();
}

async function getCdpConnection(driver) {
  if (cdpConnections.has(driver)) return cdpConnections.get(driver);
  const session = await driver.getSession();
  const address = session.getCapabilities().get('goog:chromeOptions')?.debuggerAddress;
  if (!address) throw new Error('ChromeDriver did not provide a DevTools debugger address.');
  const versionResponse = await fetch(`http://${address}/json/version`);
  if (!versionResponse.ok) throw new Error(`DevTools version endpoint returned ${versionResponse.status}.`);
  const { webSocketDebuggerUrl } = await versionResponse.json();
  const socket = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });

  let commandId = 0;
  const pending = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (!pending.has(message.id)) return;
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  });

  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++commandId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

  const targets = await send('Target.getTargets');
  const page = targets.targetInfos.find((target) => target.type === 'page');
  if (!page) throw new Error('Chrome DevTools did not expose a page target.');
  const attached = await send('Target.attachToTarget', { targetId: page.targetId, flatten: true });
  const connection = { send, sessionId: attached.sessionId, socket };
  cdpConnections.set(driver, connection);
  return connection;
}

export async function setViewport(driver, width, height) {
  const connection = await getCdpConnection(driver);
  await connection.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 768,
  }, connection.sessionId);
  const viewport = await driver.wait(async () => {
    const viewport = await driver.executeScript('return { width: window.innerWidth, height: window.innerHeight }');
    return viewport.width === width && viewport.height === height ? viewport : false;
  }, timeoutMs);
  await driver.executeAsyncScript('requestAnimationFrame(() => requestAnimationFrame(() => arguments[arguments.length - 1]()))');
  return viewport;
}

export async function closeCdpConnection(driver) {
  const connection = cdpConnections.get(driver);
  if (!connection) return;
  cdpConnections.delete(driver);
  connection.socket.close();
}

export async function waitForText(driver, text) {
  const element = await driver.wait(
    until.elementLocated(By.xpath(`//*[normalize-space()=${JSON.stringify(text)}]`)),
    timeoutMs,
  );
  await driver.wait(until.elementIsVisible(element), timeoutMs);
  return element;
}

export async function clickButton(driver, text) {
  const button = await driver.wait(
    until.elementLocated(By.xpath(`//button[normalize-space(.)=${JSON.stringify(text)}]`)),
    timeoutMs,
  );
  await driver.wait(until.elementIsVisible(button), timeoutMs);
  await driver.wait(until.elementIsEnabled(button), timeoutMs);
  await driver.executeScript('arguments[0].scrollIntoView({ block: "center", inline: "nearest" })', button);
  await button.click();
  return button;
}

export async function clickTestId(driver, testId) {
  const element = await driver.wait(until.elementLocated(By.css(`[data-testid="${testId}"]`)), timeoutMs);
  await driver.wait(until.elementIsVisible(element), timeoutMs);
  await driver.wait(until.elementIsEnabled(element), timeoutMs);
  await driver.executeScript('arguments[0].scrollIntoView({ block: "center", inline: "nearest" })', element);
  await element.click();
  return element;
}

async function setInputValue(driver, input, value) {
  await driver.executeScript('arguments[0].scrollIntoView({ block: "center", inline: "nearest" })', input);
  await driver.executeScript((element, nextValue) => {
    const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(element, nextValue);
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }, input, String(value));
  return input;
}

export async function fillTestId(driver, testId, value) {
  const input = await driver.wait(until.elementLocated(By.css(`[data-testid="${testId}"]`)), timeoutMs);
  return setInputValue(driver, input, value);
}

export async function fillLabel(driver, label, value) {
  const input = await driver.wait(
    until.elementLocated(By.xpath(`//label[contains(normalize-space(.), ${JSON.stringify(label)})]/following::input[1]`)),
    timeoutMs,
  );
  return setInputValue(driver, input, value);
}

export async function selectTestId(driver, testId, value) {
  const select = await driver.wait(until.elementLocated(By.css(`[data-testid="${testId}"]`)), timeoutMs);
  await driver.executeScript((element, nextValue) => {
    element.value = nextValue;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  }, select, String(value));
  return select;
}

export async function openApp(context) {
  await context.driver.get(appUrl(context.baseUrl));
}

export async function loginThroughUi(context, user) {
  const { driver } = context;
  try {
    await driver.executeScript('localStorage.clear(); sessionStorage.clear();');
  } catch {
    // The browser may not yet be on the application origin.
  }
  await openApp(context);
  await waitForText(driver, 'Welcome Back');
  await fillTestId(driver, 'login-email', user.email);
  await fillTestId(driver, 'login-password', user.password);
  await clickTestId(driver, 'login-submit');
  await waitForText(driver, 'Health Analytics');
}

export async function logoutThroughUi(driver) {
  await clickTestId(driver, 'header-profile-menu');
  await clickTestId(driver, 'header-logout');
  await clickTestId(driver, 'header-confirm-logout');
  await waitForText(driver, 'Welcome Back');
}

export async function clickNavigation(driver, label) {
  const button = await clickTestId(driver, `nav-${label.toLowerCase().replace(/\s+/g, '-')}`);
  await driver.wait(async () => (await button.getAttribute('aria-current')) === 'page', timeoutMs);
  return button;
}

export async function findTextInRow(driver, testId, text) {
  const row = await driver.wait(until.elementLocated(By.css(`[data-testid="${testId}"]`)), timeoutMs);
  await driver.wait(until.elementIsVisible(row), timeoutMs);
  const rowText = await row.getText();
  if (!rowText.includes(text)) throw new Error(`Expected row ${testId} to contain ${JSON.stringify(text)}, got ${JSON.stringify(rowText)}`);
  return row;
}

export async function waitForAbsent(driver, selector) {
  await driver.wait(async () => (await driver.findElements(By.css(selector))).length === 0, timeoutMs);
}

export async function pageTitle(driver) {
  const title = await driver.wait(until.elementLocated(By.xpath('//h1[not(normalize-space()="VitaSync")]')), timeoutMs);
  await driver.wait(until.elementIsVisible(title), timeoutMs);
  return title.getText();
}

export { By, until, timeoutMs };
