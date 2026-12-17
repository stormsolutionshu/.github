#!/usr/bin/env node
/**
 * Checks the repository before the profile is published, and exits with 1 on any finding:
 * - every file under profile/: only the files the profile has (ALLOWED), regular files of at most 1 MiB each;
 * - every file under profile/ and every file git tracks: no name or content containing the name or the
 *   description of a private repository.
 *
 * The workflow runs it in both jobs, last in the one that commits, which never runs code from outside this
 * repository, so what it checks is exactly what gets published. Findings name the file, never the value, and
 * withhold the file's name when the name itself leaks.
 *
 *   node scripts/check-leaks.mjs
 */

import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORGS, listRepos, secretRepos } from './github.mjs';
import { checkFiles } from './leaks.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Every entry under `dir` but directories; `file` is false for a link or anything else that is not a file. */
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return walk(path);
    return [{ path: relative(ROOT, path), file: e.isFile() }];
  });

/** Every file git tracks that is still there, by its path relative to the repository root. */
function tracked() {
  let out;
  try {
    out = execFileSync('git', ['-C', ROOT, 'ls-files', '-z'], { encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    throw new Error('could not list the tracked files');
  }
  return out.split('\0').flatMap((path) => {
    if (!path) return [];
    try {
      return [{ path, file: lstatSync(join(ROOT, path)).isFile() }];
    } catch {
      return []; // deleted in the working tree: nothing to publish
    }
  });
}

const secret = ORGS.flatMap((org) => {
  const repos = secretRepos(listRepos(org));
  // No private repository at all means the App lost access, and the check would pass without checking.
  if (repos.length === 0) throw new Error(`no private repository visible in ${org}: check the App's installation`);
  return repos;
});

const inProfile = walk(join(ROOT, 'profile'));
const profileNames = new Set(inProfile.map((e) => e.path));
const entries = [
  ...inProfile.map((e) => ({ ...e, profile: true })),
  ...tracked()
    .filter((e) => !profileNames.has(e.path))
    .map((e) => ({ ...e, profile: false })),
];

const problems = checkFiles(
  entries.map(({ path, file, profile }) => ({ path, profile, bytes: file ? readFileSync(join(ROOT, path)) : null })),
  secret,
);
for (const problem of problems) console.error(`refused: ${problem}`);
if (problems.length) process.exit(1);
console.log(`checked ${inProfile.length} files under profile/ and ${entries.length - inProfile.length} other tracked files: nothing private, nothing unexpected`);
