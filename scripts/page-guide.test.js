import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pageGuide } from '../src/lib/page-guide.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('user routes and settings sections have separate Persian and English guides', () => {
  const routes = ['Diary', 'Foods', 'Goals', 'Statistics', 'Wellness', 'FoodEditor',
    'MealEditor', 'Profile', 'Login', 'Wizard', 'ForgotPassword', 'ResetPassword', 'AcceptInvite'];
  const topics = routes.map(route => {
    const match = read('src/routes/' + route + '.svelte').match(/<PageGuide topic="([^"]+)"/);
    assert.ok(match, route + ' has a guide');
    return match[1];
  });
  const settings = read('src/routes/Settings.svelte');
  const sections = settings.split('const SECTION_META = {')[1].split('};')[0];
  const settingsTopics = [...sections.matchAll(/^\s+(\w+):\s+\{ titleKey:/gm)]
    .map(match => 'settings.' + match[1]);
  assert.ok(settingsTopics.length >= 20);
  assert.match(settings, /<PageGuide topic=\{currentSection \?/);
  for (const topic of new Set([...topics, ...settingsTopics])) {
    const fa = pageGuide(topic, 'fa');
    const en = pageGuide(topic, 'en');
    assert.match(fa.title, /[\u0600-\u06ff]/u, topic);
    assert.match(en.title, /[A-Za-z]/, topic);
    assert.notEqual(fa.title, en.title, topic);
    assert.notEqual(fa.title, pageGuide('settings', 'fa').title, topic);
    assert.notEqual(en.title, pageGuide('settings', 'en').title, topic);
    assert.ok(fa.steps.length >= 2 && fa.steps.length === en.steps.length, topic);
  }
  assert.deepEqual(pageGuide('settings.notFound', 'fa'), pageGuide('settings', 'fa'));
});
