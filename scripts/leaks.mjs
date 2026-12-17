/**
 * The outputs that contain a private repository's name or description: the profile is public, so nothing
 * that names one may be published.
 *
 * A name counts as a whole token: letters, digits, "_" and "-" around it make it part of another word, so a
 * repository called "stats" does not match "statistics" or "web-stats". Anything else ends it, a "." too, so
 * "stats." and "stats.git" match; that can flag a harmless file name, which only stops the run. A
 * description counts from 12 characters, so a short one like "Bot" cannot match ordinary text. Findings name
 * the output and the kind of value, never the value, because they are printed to a public log.
 *
 * @param {Record<string, string>} texts output name → its text
 * @param {{ name: string, description: string }[]} secret every repository that is not public
 * @returns {string[]} one finding per output and kind
 */
export function findLeaks(texts, secret) {
  const escape = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = secret.flatMap(({ name, description }) => [
    ['name', new RegExp(`(?<![\\w-])${escape(name)}(?![\\w-])`, 'i')],
    ...(description.length >= 12 ? [['description', new RegExp(escape(description), 'i')]] : []),
  ]);
  return Object.entries(texts).flatMap(([file, text]) =>
    [...new Set(patterns.filter(([, re]) => re.test(text)).map(([kind]) => kind))].map((kind) => `${file} contains a private repository ${kind}`),
  );
}
