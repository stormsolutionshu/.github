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

/** A sanity bound on one listing: reaching it fails rather than reading without end. */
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

/**
 * Every repository of `org`, with the fields the profile and the leak check use. Read from the REST listing, whose
 * entries carry the topics too (Metadata: read is enough).
 *
 * @returns {{ name: string, description: string, fork: boolean, archived: boolean, private: boolean, topics: string[] }[]}
 */
export function listRepos(org) {
  const pages = ghJson(org, 'api', '--paginate', '--slurp', `orgs/${org}/repos?type=all&per_page=100`);
  if (!Array.isArray(pages) || !pages.every(Array.isArray)) throw new Error(`a GitHub request for ${org} returned an unexpected answer`);
  const repos = pages.flat().map((r) => ({
    name: String(r.name),
    description: String(r.description ?? ''),
    fork: Boolean(r.fork),
    archived: Boolean(r.archived),
    // Internal repositories are not public either.
    private: Boolean(r.private) || r.visibility !== 'public',
    topics: Array.isArray(r.topics) ? r.topics.map(String) : [],
  }));
  if (repos.length >= LIMIT) throw new Error(`${org} has ${LIMIT} or more repositories: raise LIMIT in scripts/github.mjs`);
  return repos;
}

/** The repositories nobody outside may see, for the leak check: never written anywhere. */
export const secretRepos = (repos) => repos.filter((r) => r.private).map((r) => ({ name: r.name, description: r.description }));
