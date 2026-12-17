// Tests for the leak check, with made-up repositories only. Run: node --test 'scripts/*.test.mjs'
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_BYTES, checkFiles, findLeaks } from './leaks.mjs';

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

test('finds a description written with accents, character references or other line breaks', () => {
  const hungarian = [{ name: 'x-private', description: 'Belső eszköz a csapat számára' }];
  assert.deepEqual(findLeaks({ a: '<p>Belső eszköz a csapat számára</p>' }, hungarian), ['a contains a private repository description']);
  assert.deepEqual(findLeaks({ b: 'Bels&#337; eszk&#xF6;z a\n  csapat sz&aacute;m&aacute;ra' }, hungarian).length, 0, 'unknown named references stay as they are');
  assert.deepEqual(findLeaks({ c: 'Bels&#337; eszk&#xF6;z a\n  csapat számára' }, hungarian), ['c contains a private repository description']);
  const escaped = [{ name: 'y-private', description: 'Tools & scripts for "ops"' }];
  assert.deepEqual(findLeaks({ d: '<title>Tools &amp; scripts for &quot;ops&quot;</title>' }, escaped), ['d contains a private repository description']);
});

test('treats accented letters as part of a name', () => {
  assert.deepEqual(findLeaks({ a: 'statsé' }, secret), []);
});


const file = (path, text, profile = path.startsWith('profile/')) => ({ path, profile, bytes: Buffer.from(text) });

test('checkFiles accepts the files the profile has, content.json too', () => {
  const files = [
    file('profile/README.md', 'Hello'),
    file('profile/content.json', '{}'),
    file('profile/assets/stats.json', '{}'),
    file('profile/assets/hero.svg', '<svg/>'),
    file('profile/assets/swatch-3.svg', '<svg/>'),
    file('profile/assets/icon-openSource.svg', '<svg/>'),
    file('profile/assets/tech-dark.svg', '<svg/>'),
    file('profile/assets/badges/node-js.svg', '<svg/>'),
    file('profile/logos/purpur.png', 'PNG'),
    file('scripts/anything-else.mjs', 'code'),
  ];
  // Without "stats", whose name the "." of stats.json would end (a private repository named so stops every run).
  assert.deepEqual(checkFiles(files, secret.filter((r) => r.name !== 'stats')), []);
});

test('checkFiles refuses a file the profile does not have, a link and an oversized file', () => {
  const problems = checkFiles(
    [
      file('profile/notes.txt', 'x'),
      file('profile/assets/extra.js', 'x'),
      { path: 'profile/assets/hero.svg', profile: true, bytes: null },
      { path: 'profile/README.md', profile: true, bytes: Buffer.alloc(MAX_BYTES + 1) },
    ],
    secret,
  );
  assert.deepEqual(problems, [
    'profile/notes.txt: a file the profile does not have',
    'profile/assets/extra.js: a file the profile does not have',
    'profile/assets/hero.svg: not a regular file',
    `profile/README.md: larger than ${MAX_BYTES} bytes`,
  ]);
});

test('checkFiles refuses a private name in any file, under profile/ or tracked elsewhere', () => {
  assert.deepEqual(checkFiles([file('profile/content.json', '{"intro": "Try web-secret-panel"}')], secret), [
    'profile/content.json contains a private repository name',
  ]);
  assert.deepEqual(checkFiles([file('AGENTS.md', 'internal dashboard for the night shift')], secret), [
    'AGENTS.md contains a private repository description',
  ]);
});

test('checkFiles withholds a file name that leaks, and keeps two such files apart', () => {
  const problems = checkFiles([file('docs/web-secret-panel.md', 'web-secret-panel'), file('stats.txt', 'stats')], secret);
  assert.ok(problems.every((p) => !p.includes('web-secret-panel') && !/\bstats\b/.test(p.replace('stats.txt', ''))));
  assert.deepEqual(problems, [
    'a file name contains a private repository name',
    'a file name contains a private repository name',
    'a file whose name is withheld (1) contains a private repository name',
    'a file whose name is withheld (2) contains a private repository name',
  ]);
});
