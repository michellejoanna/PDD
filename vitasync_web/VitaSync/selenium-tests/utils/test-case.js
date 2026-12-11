export function defineCase({
  id,
  module,
  scenario,
  description,
  preconditions,
  steps,
  testData,
  expectedResult,
  dependsOn = [],
  execute,
}) {
  return {
    id,
    module,
    scenario,
    description,
    preconditions,
    steps,
    testData,
    expectedResult,
    dependsOn,
    execute,
  };
}

export function alphaToken(number) {
  let value = number + 1;
  let token = '';
  while (value > 0) {
    value -= 1;
    token = String.fromCharCode(65 + (value % 26)) + token;
    value = Math.floor(value / 26);
  }
  return token;
}

export function localIsoDate(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function utcIsoDate(offsetDays = 0) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}