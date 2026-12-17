/**
 * The outputs that contain a private repository's name or description: the profile is public, so nothing
 * that names one may be published.
 *
 * Text and values are compared normalized: XML/HTML character references decoded (an output writes "&" as
 * "&amp;"), Unicode in one form (NFC), whitespace collapsed and case ignored.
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
  const patterns = secret.flatMap(({ name, description }) => {
    const desc = normalize(description);
    return [
      ['name', new RegExp(`(?<![\\p{L}\\p{N}_-])${escape(normalize(name))}(?![\\p{L}\\p{N}_-])`, 'iu')],
      ...(desc.length >= 12 ? [['description', new RegExp(escape(desc), 'iu')]] : []),
    ];
  });
  return Object.entries(texts).flatMap(([file, text]) => {
    const plain = normalize(text);
    return [...new Set(patterns.filter(([, re]) => re.test(plain)).map(([kind]) => kind))].map((kind) => `${file} contains a private repository ${kind}`);
  });
}

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Decodes character references, puts Unicode in NFC and collapses whitespace. */
export function normalize(text) {
  return text
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, dec, hex, name) => {
      if (dec || hex) {
        const code = parseInt(dec ?? hex, dec ? 10 : 16);
        return code <= 0x10ffff ? String.fromCodePoint(code) : all;
      }
      return NAMED[name.toLowerCase()] ?? all;
    })
    .normalize('NFC')
    .replace(/\s+/g, ' ');
}
