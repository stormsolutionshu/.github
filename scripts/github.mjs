/**
 * The GitHub CLI calls shared by the profile generator and the leak check.
 *
 * Each organization is read with its own token when one is set (PROFILE_TOKEN_<ORG>, as in CI); otherwise gh
 * uses its signed-in account. Output and errors are captured and never repeated, because they can name private
 * repositories and the CI logs of this repository are public.
 */

import { execFileSync } from 'node:child_process';

/** The organizations the profile counts. */
export const ORGS = ['stormsolutionshu', 'blockstormhu'];

/** The most repositories one listing may return; reaching it fails rather than silently counting fewer. */
const LIMIT = 1000;

/** Runs `gh` against `org` and parses its JSON output. */
export function ghJson(org, ...args) {
  const token = process.env[`PROFILE_TOKEN_${org.toUpperCase()}`];
  try {
    const out = execFileSync('gh', args, {
      encoding: 'utf8',
      timeout: 60_000,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: token ? { ...process.env, GH_TOKEN: token } : process.env,
    });
    return JSON.parse(out);
  } catch {
    throw new Error(`a GitHub request for ${org} failed`);
  }
}

/** Every repository of `org`, with the fields the profile and the leak check use. */
export function listRepos(org) {
  const repos = ghJson(org, 'repo', 'list', org, '--limit', String(LIMIT), '--json', 'name,description,isFork,isArchived,visibility');
  if (repos.length >= LIMIT) throw new Error(`${org} has ${LIMIT} or more repositories: raise LIMIT in scripts/github.mjs`);
  return repos;
}

/** The repositories nobody outside may see, for the leak check: never written anywhere. */
export const secretRepos = (repos) => repos.filter((r) => r.visibility !== 'PUBLIC').map((r) => ({ name: r.name, description: r.description ?? '' }));
