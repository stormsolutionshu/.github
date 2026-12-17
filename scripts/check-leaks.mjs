#!/usr/bin/env node
/**
 * Checks every file under profile/ for the name or description of a private repository, and exits with 1
 * if one is found. The workflow runs it in the job that commits, which never runs code from outside this
 * repository, so what it checks is exactly what gets published. Findings name the file, never the value.
 *
 *   node scripts/check-leaks.mjs
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORGS, listRepos, secretRepos } from './github.mjs';
import { findLeaks } from './leaks.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROFILE = join(ROOT, 'profile');

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));

// latin1 keeps every byte, so text inside images (an SVG, a PNG's text chunks) is checked as well.
const texts = Object.fromEntries(files(PROFILE).map((f) => [relative(ROOT, f), readFileSync(f, 'latin1')]));
const leaks = findLeaks(texts, ORGS.flatMap((org) => secretRepos(listRepos(org))));
for (const leak of leaks) console.error(`leak: ${leak}`);
if (leaks.length) process.exit(1);
console.log(`no private repository named in ${Object.keys(texts).length} files under profile/`);
