// Tests for the leak check, with made-up repositories only. Run: node --test scripts/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findLeaks } from './leaks.mjs';

const secret = [
  { name: 'web-secret-panel', description: 'Internal dashboard for the night shift' },
  { name: 'stats', description: 'Bot' },
];

test('finds a private name as a whole token, in any case', () => {
  assert.deepEqual(findLeaks({ 'README.md': 'See WEB-SECRET-PANEL for details.' }, secret), ['README.md contains a private repository name']);
});

test('ignores a private name inside a longer word', () => {
  const texts = { 'README.md': 'statistics, web-secret-panel-fork, my-stats and stats_2' };
  assert.deepEqual(findLeaks(texts, secret), []);
});

test('finds a private name before a period, as in a sentence or a clone URL', () => {
  assert.deepEqual(findLeaks({ a: 'See web-secret-panel.' }, secret), ['a contains a private repository name']);
  assert.deepEqual(findLeaks({ b: 'https://github.com/org/web-secret-panel.git' }, secret), ['b contains a private repository name']);
  assert.deepEqual(findLeaks({ c: 'see .stats for more' }, secret), ['c contains a private repository name']);
});

test('finds a description of 12 characters or more', () => {
  assert.deepEqual(findLeaks({ 'assets/a.svg': '<title>internal dashboard for the night shift</title>' }, secret), [
    'assets/a.svg contains a private repository description',
  ]);
});

test('ignores a short description', () => {
  assert.deepEqual(findLeaks({ 'README.md': 'A Discord Bot we run.' }, secret), []);
});

test('reports each output and kind once, without the value', () => {
  const findings = findLeaks({ a: 'stats and stats', b: 'nothing here' }, secret);
  assert.deepEqual(findings, ['a contains a private repository name']);
  assert.ok(findings.every((f) => !f.includes('stats ') && !f.includes('web-secret-panel')));
});

test('escapes names that contain regular expression characters', () => {
  // Unescaped, "a+b" would match "aab".
  assert.deepEqual(findLeaks({ x: 'aab and ab' }, [{ name: 'a+b', description: '' }]), []);
  assert.deepEqual(findLeaks({ x: 'use a+b now' }, [{ name: 'a+b', description: '' }]), ['x contains a private repository name']);
});
