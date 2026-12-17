// Tests for the profile generator and the technology detection, with made-up repositories only.
// Run: node --test 'scripts/*.test.mjs'
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ContentError, compute, generate, loadContent, render, resolveDate, statsJson, writeProfile } from './profile.mjs';
import { LANGUAGES, TECH, allTech, badgeFile, detect, topicOf } from './tech.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = readFileSync(join(ROOT, 'profile', 'content.json'), 'utf8');

/** A made-up organization: three plugins, a web app, a bot, an infrastructure project and what is not counted. */
function repos({ javaBytes = 600_000, extraWeb = false } = {}) {
  const repo = (name, extra = {}) => ({ org: 'example-org', name, fork: false, archived: false, private: true, topics: [], ...extra });
  return [
    repo('mc-alpha', { topics: ['paper', 'gradle'], languages: { Java: javaBytes } }),
    repo('mc-beta', { topics: ['velocity'], languages: { Java: 200_000, Kotlin: 1_000 } }),
    repo('mc-gamma', { languages: { Java: 100_000 } }),
    repo('web-delta', { topics: ['nodejs', 'react', 'not-a-known-topic'], languages: { TypeScript: 300_000, CSS: 20_000, HTML: 5_000 } }),
    ...(extraWeb ? [repo('web-epsilon', { languages: { TypeScript: 1 } })] : []),
    repo('dc-zeta', { topics: ['discord-js'], languages: { JavaScript: 40_000 } }),
    repo('infra-eta', { topics: ['ansible', 'letsencrypt', 'calagopus', 'pelican'], languages: { Python: 30_000, Shell: 9_000, Jinja: 4_000 } }),
    repo('misc-theta', { languages: {} }),
    // Not counted: a profile repository, an archived project and a fork, whatever they carry.
    repo('.github', { private: false, topics: ['redis'], languages: { JavaScript: 50_000 } }),
    repo('mc-old', { archived: true, topics: ['mysql'] }),
    repo('mc-upstream-fork', { fork: true, private: false, topics: ['sqlite'] }),
  ];
}

const run = (today, previous, options) => generate({ repos: repos(options), contentText: CONTENT, previous, today });

const filesUnder = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(join(dir, e.name)) : [join(dir, e.name)]));

// ------------------------------------------------------------------ snapshot and determinism

test('stats.json holds only what the page shows', () => {
  const stats = JSON.parse(run('2026-01-05', null).files['assets/stats.json']);
  assert.deepEqual(Object.keys(stats), ['date', 'projects', 'kinds', 'public_forks', 'languages', 'language_count', 'without_code', 'tech']);
  assert.equal(stats.date, '2026-01-05');
  assert.equal(stats.projects, 7);
  assert.equal(stats.public_forks, 1);
  assert.equal(stats.without_code, 1);
  assert.deepEqual(stats.kinds, [
    { name: 'Minecraft plugins', projects: 3 },
    { name: 'Web apps', projects: 1 },
    { name: 'Bots', projects: 1 },
  ]);
  for (const language of stats.languages) assert.deepEqual(Object.keys(language), ['name', 'percent', 'includes']);
  assert.ok(!/bytes/.test(JSON.stringify(stats)), 'no byte counts');
});

test('a rerun on another day with the same shown values writes byte-identical files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'profile-test-'));
  try {
    writeProfile(dir, run('2026-01-05', null).files);
    const first = Object.fromEntries(filesUnder(dir).map((f) => [relative(dir, f), readFileSync(f)]));
    // A day later, with a few more bytes of Java: every rounded share stays the same.
    const previous = readFileSync(join(dir, 'assets', 'stats.json'), 'utf8');
    const later = run('2026-01-06', previous, { javaBytes: 600_050 });
    writeProfile(dir, later.files);
    const second = Object.fromEntries(filesUnder(dir).map((f) => [relative(dir, f), readFileSync(f)]));
    assert.deepEqual(Object.keys(second).sort(), Object.keys(first).sort());
    for (const [name, bytes] of Object.entries(first)) assert.ok(bytes.equals(second[name]), `${name} changed`);
    assert.equal(later.stats.date, '2026-01-05');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the snapshot date changes when a shown value changes', () => {
  const previous = run('2026-01-05', null).files['assets/stats.json'];
  // Twice the Java: the shares change.
  assert.equal(run('2026-01-06', previous, { javaBytes: 1_200_000 }).stats.date, '2026-01-06');
  // One more web app: a tile changes.
  assert.equal(run('2026-01-06', previous, { extraWeb: true }).stats.date, '2026-01-06');
});

test('an unreadable or old-format snapshot counts as new', () => {
  const stats = compute(repos());
  assert.equal(resolveDate(stats, 'not json', '2026-01-06').date, '2026-01-06');
  const old = JSON.stringify({ date: '2026-01-01', projects: 7, languages: [{ name: 'Java', bytes: 900000, percent: 75 }] });
  assert.equal(resolveDate(stats, old, '2026-01-06').date, '2026-01-06');
});

test('the language bar is drawn from the stored shares', () => {
  const { files } = run('2026-01-05', null);
  const shares = JSON.parse(files['assets/stats.json']).languages;
  assert.equal(shares.at(-1).name, 'Other');
  assert.deepEqual(shares.at(-1).includes, ['Shell', 'HTML', 'Jinja', 'Kotlin']);
  for (const share of shares) assert.ok(files['assets/languages.svg'].includes(`${share.name} ${share.percent.toFixed(1)}%`));
  // Rendering from the parsed snapshot gives the same files: nothing outside stats.json reaches the page.
  assert.deepEqual(render(JSON.parse(files['assets/stats.json']), loadContent(CONTENT)), files);
});

// ------------------------------------------------------------------ technologies

test('every technology has the topic of its name, with the BlockStorm exceptions', () => {
  const topics = Object.fromEntries(allTech().map((t) => [t.name, topicOf(t)]));
  assert.deepEqual(topics, {
    Java: 'java', TypeScript: 'typescript', Rust: 'rust', Python: 'python',
    Purpur: 'purpur', Folia: 'folia', Paper: 'paper', Carbon: 'carbon', Velocity: 'velocity', PacketEvents: 'packetevents',
    'Node.js': 'nodejs', Fastify: 'fastify', React: 'react', Angular: 'angular', Vite: 'vite', Axum: 'axum', WebRTC: 'webrtc',
    'discord.js': 'discord-js',
    MySQL: 'mysql', MariaDB: 'mariadb', Redis: 'redis', SQLite: 'sqlite',
    Gradle: 'gradle', Maven: 'maven', Docker: 'docker', 'GitHub Actions': 'github-actions', Reposilite: 'reposilite',
    Ansible: 'ansible', Pelican: 'pelican', Calagopus: 'calagopus', Nginx: 'nginx', WireGuard: 'wireguard',
    nftables: 'nftables', Restic: 'restic', Zabbix: 'zabbix', Cloudflare: 'cloudflare', "Let's Encrypt": 'letsencrypt', Debian: 'debian',
  });
});

test('every technology has a committed badge', () => {
  for (const t of allTech()) assert.ok(existsSync(join(ROOT, 'profile', 'assets', 'badges', badgeFile(t.name))), t.name);
});

test('a language shows by its code or its topic; anything else only by its topic', () => {
  assert.deepEqual(detect(['Java', 'Redis', 'Dockerfile'], []), [{ category: LANGUAGES, items: ['Java'] }]);
  assert.deepEqual(detect([], ['rust', 'redis']), [
    { category: LANGUAGES, items: ['Rust'] },
    { category: 'Data stores', items: ['Redis'] },
  ]);
});

test('unknown topics are ignored and empty categories dropped, in TECH order', () => {
  assert.deepEqual(detect([], ['zabbix', 'made-up-tool', 'Paper', 'paper']), [
    { category: 'Minecraft platform', items: ['Paper'] },
    { category: 'Infrastructure & operations', items: ['Zabbix'] },
  ]);
  assert.deepEqual(detect([], ['made-up-tool']), []);
  assert.deepEqual(detect([], ['node-js', 'let-s-encrypt']), [], 'only the exception slugs count');
});

test('only active first-party repositories count towards the technologies', () => {
  const tech = compute(repos()).tech;
  const names = tech.flatMap((c) => c.items);
  assert.deepEqual(tech.map((c) => c.category), TECH.map((c) => c.category).filter((c) => c !== 'Data stores'));
  for (const name of ['Java', 'TypeScript', 'Python', 'Paper', 'Velocity', 'Node.js', 'React', 'discord.js', 'Gradle', 'Ansible', "Let's Encrypt"]) assert.ok(names.includes(name), name);
  // The profile repository's, the archived project's and the fork's topics do not count.
  for (const name of ['Redis', 'MySQL', 'SQLite']) assert.ok(!names.includes(name), name);
});

// ------------------------------------------------------------------ content.json

test('the committed content.json is valid', () => {
  const content = loadContent(CONTENT);
  assert.equal(content.projects.items[0].name, 'BlockStorm');
});

test('content.json is refused with every problem listed', () => {
  const content = JSON.parse(CONTENT);
  delete content.tech;
  content.extra = 'x';
  content.hero.lead = '  ';
  content.projects.items[0].url = 'http://example.test';
  content.what_we_do.items.operations = { title: 'Ops' };
  assert.throws(() => loadContent(JSON.stringify(content)), (error) => {
    assert.ok(error instanceof ContentError);
    for (const part of ['missing tech', 'unknown keys extra', 'hero.lead must be a non-empty string', 'projects.items[0].url must be an https:// URL', 'what_we_do.items.operations is missing text']) {
      assert.ok(error.message.includes(part), part);
    }
    return true;
  });
  assert.throws(() => loadContent('{'), ContentError);
  assert.throws(() => loadContent('[]'), /content.json must be an object/);
});

test('content.json collapses whitespace', () => {
  const content = JSON.parse(CONTENT);
  content.tech.intro = '  Our   tools\n  in use. ';
  assert.equal(loadContent(JSON.stringify(content)).tech.intro, 'Our tools in use.');
});

// ------------------------------------------------------------------ the README

/** The README of a snapshot that shows every technology. */
function fullReadme() {
  const stats = { ...compute(repos()), date: '2026-01-05', tech: TECH.map((c) => ({ category: c.category, items: c.items.map((t) => t.name) })) };
  return render(stats, loadContent(CONTENT))['README.md'];
}

test('no product is named outside "What we build with"', () => {
  const readme = fullReadme();
  const start = readme.indexOf('## What we build with');
  const end = readme.indexOf('\n## ', start + 1);
  assert.ok(start > 0 && end > start);
  const outside = readme.slice(0, start) + readme.slice(end);
  assert.ok(readme.slice(start, end).includes('Calagopus'), 'the technology section names them');
  assert.doesNotMatch(outside, /panel|pelican|calagopus|discord/i);
  const languages = new Set(TECH.find((c) => c.category === LANGUAGES).items.map((t) => t.name));
  for (const t of allTech().filter((t) => !languages.has(t.name))) {
    assert.ok(!new RegExp(`(?<![\\w-])${t.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(outside), `${t.name} named outside the technology section`);
  }
});

test('the other organization is written BlockStorm and links to its GitHub organization', () => {
  const readme = fullReadme();
  assert.ok(!readme.includes('BlockStormHU'));
  assert.ok(!CONTENT.includes('BlockStormHU'));
  assert.ok(readme.includes('<a href="https://github.com/blockstormhu">BlockStorm</a>'));
  assert.ok(readme.includes('<a href="https://github.com/blockstormhu"><b>BlockStorm on GitHub ↗</b></a>'));
});

test('the README shows the tiles and the generic bots label', () => {
  const readme = fullReadme();
  assert.ok(readme.includes('<sub>BOTS</sub>'));
  assert.ok(readme.includes('A snapshot of the code we write and run, 2026-01-05.'));
  assert.ok(readme.includes('(1 more has no language data yet)'));
});

test('a snapshot with no technology drops the technology card', () => {
  const stats = { ...compute(repos()), date: '2026-01-05', tech: [] };
  const files = render(stats, loadContent(CONTENT));
  assert.ok(!('assets/tech-light.svg' in files) && !('assets/tech-dark.svg' in files));
  assert.ok(files['README.md'].includes('Nothing detected yet.'));
});

test('statsJson writes the keys in one order whatever the input order', () => {
  const stats = compute(repos());
  const shuffled = Object.fromEntries(Object.entries(stats).reverse());
  assert.equal(statsJson(shuffled), statsJson(stats));
});
