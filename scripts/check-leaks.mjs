#!/usr/bin/env node
/**
 * Checks everything under profile/ before it is published, and exits with 1 on any finding:
 * - only the files the generator makes (or the committed logos), of the expected types and at most 1 MiB each;
 * - no file name or content containing the name or the description of a private repository.
 *
 * The workflow runs it in both jobs, last in the one that commits, which never runs code from outside this
 * repository, so what it checks is exactly what gets published. Findings name the file, never the value.
 *
 *   node scripts/check-leaks.mjs
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORGS, listRepos, secretRepos } from './github.mjs';
import { findLeaks } from './leaks.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROFILE = join(ROOT, 'profile');
const MAX_BYTES = 1024 * 1024;
const ALLOWED = [
  /^profile\/README\.md$/,
  /^profile\/assets\/[A-Za-z0-9-]+\.svg$/,
  /^profile\/assets\/stats\.json$/,
  /^profile\/assets\/badges\/[a-z0-9-]+\.svg$/,
  /^profile\/logos\/[a-z0-9-]+\.(svg|png)$/,
];
const TEXT = /\.(md|svg|json)$/;

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return walk(path);
    return [{ path, file: e.isFile() }];
  });

const problems = [];
const texts = {};
for (const { path, file } of walk(PROFILE)) {
  const name = relative(ROOT, path);
  if (!file || !ALLOWED.some((re) => re.test(name))) {
    problems.push(`${name.split('/').slice(0, 2).join('/')}/…: a file the profile does not have`);
    continue;
  }
  if (statSync(path).size > MAX_BYTES) problems.push(`${name}: larger than ${MAX_BYTES} bytes`);
  // Text as UTF-8; anything else (a PNG) byte for byte, so its text chunks are checked too.
  texts[name] = readFileSync(path, TEXT.test(name) ? 'utf8' : 'latin1');
  texts[`${name} (file name)`] = name;
}

const secret = ORGS.flatMap((org) => {
  const repos = secretRepos(listRepos(org));
  // No private repository at all means the App lost access, and the check would pass without checking.
  if (repos.length === 0) throw new Error(`no private repository visible in ${org}: check the App's installation`);
  return repos;
});
problems.push(...findLeaks(texts, secret));
for (const problem of problems) console.error(`refused: ${problem}`);
if (problems.length) process.exit(1);
console.log(`checked ${Object.keys(texts).length / 2} files under profile/: nothing private, nothing unexpected`);
