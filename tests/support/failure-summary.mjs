/** Publish only fixed error categories and test locations, never raw child logs. */
export function summarizeTestFailure(stage, stderr) {
  const safeStage = /^[a-z][a-z0-9-]{0,79}$/.test(stage) ? stage : 'unknown';
  const text = String(stderr ?? '').replaceAll('\\', '/');
  const error = ['AssertionError', 'TimeoutError', 'TypeError', 'ReferenceError', 'SyntaxError']
    .find((name) => new RegExp(`\\b${name}\\b`).test(text)) ?? 'UnknownError';
  const operation = text.match(/(?:^|\n)((?:locator|page)\.(?:waitFor|waitForURL|waitForFunction|click|fill|selectOption|setInputFiles|goto)):/)?.[1] ?? null;
  const files = safeStage === 'public-ui'
    ? ['beranda', 'font-loading', 'active-navigation', 'contact-section', 'section-viewport', 'hero-section']
    : [safeStage];
  const pattern = new RegExp(`tests/(integration|browser)/(${files.join('|')})\\.mjs:(\\d{1,6}):(\\d{1,6})`, 'g');
  const frames = [...text.matchAll(pattern)].slice(0, 4).map((match) => ({
    file: `tests/${match[1]}/${match[2]}.mjs`, line: Number(match[3]), column: Number(match[4]),
  }));
  return { stage: safeStage, error, operation, frames };
}
