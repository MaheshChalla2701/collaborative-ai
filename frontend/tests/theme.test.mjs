import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

let instance = 0;
async function setup({ saved = null, dark = false, blocked = false } = {}) {
  const handlers = {};
  const media = { matches: dark, addEventListener: (_, callback) => { handlers.system = callback; } };
  let stored = saved;
  globalThis.document = { documentElement: { dataset: {} } };
  globalThis.localStorage = {
    getItem: () => { if (blocked) throw new Error('Storage blocked'); return stored; },
    setItem: (_, value) => { if (blocked) throw new Error('Storage blocked'); stored = value; },
  };
  globalThis.window = {
    matchMedia: () => media,
    addEventListener: (event, callback) => { handlers[event] = callback; },
  };
  const theme = await import(`../src/theme.js?test=${instance++}`);
  return {
    ...theme,
    current: () => document.documentElement.dataset.theme,
    stored: () => stored,
    system: value => { media.matches = value; handlers.system(); },
    otherTab: value => { stored = value; handlers.storage({ key: 'collaborative-ai-theme' }); },
  };
}

test('uses system preference initially and follows OS changes', async () => {
  const theme = await setup({ dark: true });
  assert.equal(theme.current(), 'dark');
  theme.system(false);
  assert.equal(theme.current(), 'light');
});

test('explicit choices persist and take precedence over system changes', async () => {
  const theme = await setup();
  theme.setTheme('dark');
  assert.equal(theme.current(), 'dark');
  assert.equal(theme.stored(), 'dark');
  theme.system(false);
  assert.equal(theme.current(), 'dark');
  theme.setTheme('light');
  theme.system(true);
  assert.equal(theme.current(), 'light');
  theme.setTheme('system');
  assert.equal(theme.current(), 'dark');
});

test('restores saved preference and synchronizes another tab', async () => {
  const theme = await setup({ saved: 'dark' });
  assert.equal(theme.current(), 'dark');
  theme.otherTab('light');
  assert.equal(theme.current(), 'light');
  theme.otherTab(null);
  theme.system(true);
  assert.equal(theme.current(), 'dark');
});

test('invalid preferences fall back safely and invalid updates are ignored', async () => {
  const theme = await setup({ saved: 'invalid', dark: true });
  assert.equal(theme.current(), 'dark');
  theme.setTheme('invalid');
  assert.equal(theme.current(), 'dark');
});

test('theme switching works even when local storage is blocked', async () => {
  const theme = await setup({ blocked: true });
  theme.setTheme('dark');
  assert.equal(theme.current(), 'dark');
  theme.setTheme('light');
  assert.equal(theme.current(), 'light');
});

test('pre-render theme matches saved and system preferences without a flash', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  for (const [saved, dark, expected] of [
    ['light', true, 'light'], ['dark', false, 'dark'],
    ['system', true, 'dark'], [null, false, 'light'], ['invalid', true, 'dark'],
  ]) {
    const document = { documentElement: { dataset: {} } };
    vm.runInNewContext(script, { document, localStorage: { getItem: () => saved }, matchMedia: () => ({ matches: dark }) });
    assert.equal(document.documentElement.dataset.theme, expected);
  }
});
