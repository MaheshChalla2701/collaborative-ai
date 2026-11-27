import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

// Render real components with synthetic props; never connect to authentication or AI providers.
globalThis.window = { matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {} };
globalThis.document = { documentElement: { dataset: {} } };
globalThis.localStorage = { getItem: () => null };

const result = await build({
  stdin: {
    contents: `
      import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import Chat from './src/components/ChatInterface.jsx';
      import Sidebar from './src/components/Sidebar.jsx';
      import Settings from './src/components/SettingsModal.jsx';
      import Auth from './src/components/AuthPage.jsx';
      import FigureGallery from './src/components/FigureGallery.jsx';
      const views = { Chat, Sidebar, Settings, Auth, FigureGallery };
      export const render = (name, props) => renderToStaticMarkup(React.createElement(views[name], props));
    `,
    resolveDir: fileURLToPath(new URL('../', import.meta.url)),
  },
  bundle: true, write: false, format: 'cjs', platform: 'node', jsx: 'automatic',
  define: { 'import.meta.env': '{}' },
  plugins: [{ name: 'omit-styles', setup(builder) { builder.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'text' })); } }],
});
const compiled = { exports: {} };
new Function('require', 'module', 'exports', result.outputFiles[0].text)(createRequire(import.meta.url), compiled, compiled.exports);
const { render } = compiled.exports;

test('new conversation contains four prompts and an accessible composer', () => {
  const html = render('Chat', { conversation: null, modelCount: 3 });
  assert.match(html, /Good questions deserve/);
  assert.equal((html.match(/class="suggestion-chip"/g) || []).length, 4);
  assert.match(html, /aria-label="Message your council"/);
  assert.match(html, /class="message-input-wrap/);
  assert.match(html, /aria-label="Enhance prompt" disabled/);
  assert.match(html, /aria-label="Send message" disabled/);
});

test('prompt enhancement shimmer respects reduced-motion preferences', async () => {
  const css = await readFile(new URL('../src/components/ChatInterface.css', import.meta.url), 'utf8');
  assert.match(css, /\.message-input-wrap\.is-enhancing::after/);
  assert.match(css, /@keyframes prompt-shimmer/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test('active stage loading does not duplicate the council fallback', () => {
  const html = render('Chat', {
    isLoading: true,
    conversation: { messages: [
      { role: 'user', content: 'A sample question' },
      { role: 'assistant', loading: { stage1: true } },
    ] },
  });
  assert.equal((html.match(/class="stage-loading(?: [^"]+)?"/g) || []).length, 1);
  assert.match(html, /Collecting individual responses/);
  assert.doesNotMatch(html, /Consulting the council/);
});

test('conversation renders all three stages, markdown, rankings and loading status', () => {
  const html = render('Chat', {
    isLoading: true,
    conversation: { messages: [
      { role: 'user', content: 'A sample question' },
      { role: 'assistant', stage1: [{ model: 'test/model', response: '**Perspective**' }],
        stage2: [{ model: 'test/model', parsed_ranking: ['A'] }],
        metadata: { label_to_model: { A: 'test/model' }, aggregate_rankings: [{ model: 'test/model', average_rank: 1 }] },
        stage3: { model: 'test/model', response: 'A considered answer', quality: {
          overall: 88, level: 'High', relevance: 94, factual_consistency: 82, completeness: 86, council_agreement: 100,
        } }, loading: { stage3: true } },
    ] },
  });
  for (const text of ['Individual perspectives', 'Peer review', 'Council answer', '<strong>Perspective</strong>', 'avg 1.0', 'A considered answer', 'Answer quality estimate', '88%', 'Relevance', 'Factual consistency', 'Completeness', 'Council agreement', 'Verify critical facts independently', 'role="status"']) assert.ok(html.includes(text), text);
});

test('answer appears while its quality evaluation is still running', () => {
  const html = render('Chat', {
    isLoading: true,
    conversation: { messages: [
      { role: 'user', content: 'A sample question' },
      { role: 'assistant', stage3: { model: 'test/model', response: 'A considered answer' }, loading: { quality: true } },
    ] },
  });

  assert.match(html, /A considered answer/);
  assert.match(html, /Evaluating answer quality/);
  assert.doesNotMatch(html, /Consulting the council/);
});

test('sidebar supports keyboard navigation, active conversation and all theme choices', () => {
  const html = render('Sidebar', { conversations: [{ id: 'sample', title: 'Sample conversation' }], currentConversationId: 'sample', currentUser: { displayName: 'Test user' } });
  assert.match(html, /aria-current="page"/);
  assert.match(html, /aria-label="Delete Sample conversation"/);
  assert.match(html, /aria-label="Sign out"/);
  assert.doesNotMatch(html, /Figure library|sidebar-count/);
  for (const theme of ['Light theme', 'Dark theme', 'System theme']) assert.ok(html.includes(theme));
});

test('completed council answer hides stale stage loading indicators', () => {
  const html = render('Chat', {
    conversation: { messages: [
      { role: 'user', content: 'A sample question' },
      { role: 'assistant', stage3: { model: 'test/model', response: 'A considered answer' }, loading: { stage2: true, stage3: false } },
    ] },
  });
  assert.match(html, /A considered answer/);
  assert.doesNotMatch(html, /Running peer rankings/);
});

test('settings has a named dialog, labelled secret fields and accurate storage description', () => {
  const html = render('Settings', {
    isOpen: true,
    initialConfig: {
      keys: { groq: 'test-key', gemini: 'test-key', cerebras: 'test-key', openrouter: 'test-key' },
    },
  });
  assert.match(html, /<dialog[^>]*aria-labelledby="settings-title"/);
  assert.match(html, /aria-label="Close settings"/);
  assert.equal((html.match(/type="password"/g) || []).length, 4);
  assert.match(html, /saved to your account/);
  assert.doesNotMatch(html, /never sent to our servers/);
  assert.match(html, /Changes save automatically/);
  assert.match(html, />Done</);
  assert.doesNotMatch(html, /Save changes/);
});

test('settings offers secure workspace defaults without rendering key fields or markers', () => {
  const providers = ['groq', 'gemini', 'cerebras', 'openrouter'];
  const html = render('Settings', {
    isOpen: true,
    initialConfig: {
      keys: Object.fromEntries(providers.map(provider => [provider, '__workspace_default__'])),
      workspace_defaults: Object.fromEntries(providers.map(provider => [provider, true])),
    },
  });

  assert.equal((html.match(/role="radio" aria-checked="true"/g) || []).length, 4);
  assert.equal((html.match(/role="radio" aria-checked="false"/g) || []).length, 4);
  assert.equal((html.match(/type="password"/g) || []).length, 0);
  assert.equal((html.match(/The secret key stays on the server/g) || []).length, 4);
  assert.doesNotMatch(html, /__workspace_default__/);
});

test('model catalog uses the current Gemini default', async () => {
  const source = await readFile(new URL('../src/councilConfig.js', import.meta.url), 'utf8');
  assert.match(source, /id: 'gemini-3\.5-flash-lite'/);
  assert.doesNotMatch(source, /id: 'gemini-2\.5-flash',/);
});

test('sign-in has labelled email and password inputs plus theme controls', () => {
  const html = render('Auth', {});
  assert.match(html, /Welcome back/);
  assert.match(html, /for="auth-field-1"/);
  assert.match(html, /id="auth-field-1"/);
  assert.match(html, /aria-label="Show password"/);
  assert.match(html, /autocomplete="current-password"/i);
  assert.match(html, /aria-label="Appearance"/);
});

test('figure library exposes all thirty-three Hairline figures', () => {
  const html = render('FigureGallery', { isOpen: true });
  assert.equal((html.match(/class="figure-card"/g) || []).length, 33);
  assert.match(html, /Interactive library/);
  assert.match(html, /Riffle/);
  assert.match(html, /Stack/);
});
