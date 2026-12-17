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

/** Every file the profile may contain; add a pattern here with any new kind of file. */
export const ALLOWED = [
  /^profile\/README\.md$/,
  /^profile\/content\.json$/,
  /^profile\/assets\/stats\.json$/,
  /^profile\/assets\/(hero|divider|spacer|languages|tech-light|tech-dark)\.svg$/,
  /^profile\/assets\/swatch-[0-9]+\.svg$/,
  /^profile\/assets\/icon-[A-Za-z]+\.svg$/,
  /^profile\/assets\/badges\/[a-z0-9-]+\.svg$/,
  /^profile\/logos\/[a-z0-9-]+\.(svg|png)$/,
];
export const MAX_BYTES = 1024 * 1024;
const BINARY = /\.(png|jpg)$/;

/**
 * The problems with files about to be published: under profile/ (`profile: true`) only files the profile has
 * (ALLOWED), regular files (`bytes` not null) of at most MAX_BYTES; everywhere, no private repository's name in
 * a file name or its name or description in a file's content. A file whose name leaks is reported without it.
 *
 * @param {{ path: string, profile: boolean, bytes: Buffer | null }[]} files paths relative to the repository root
 * @param {{ name: string, description: string }[]} secret every repository that is not public
 * @returns {string[]}
 */
export function checkFiles(files, secret) {
  // Numbered, so two withheld files stay apart; the number says nothing about the name.
  const leakingNames = new Map(files.filter((f) => findLeaks({ name: f.path }, secret).length).map((f, i) => [f.path, i + 1]));
  const label = (path) => (leakingNames.has(path) ? `a file whose name is withheld (${leakingNames.get(path)})` : path);
  const problems = [...leakingNames.keys()].map(() => 'a file name contains a private repository name');
  const texts = {};
  for (const { path, profile, bytes } of files) {
    if (bytes === null) {
      problems.push(`${label(path)}: not a regular file`);
      continue;
    }
    if (profile && !ALLOWED.some((re) => re.test(path))) {
      problems.push(`${label(path)}: a file the profile does not have`);
      continue;
    }
    if (profile && bytes.length > MAX_BYTES) problems.push(`${label(path)}: larger than ${MAX_BYTES} bytes`);
    // Images byte for byte, so their text chunks are checked too; everything else as UTF-8.
    texts[label(path)] = bytes.toString(BINARY.test(path) ? 'latin1' : 'utf8');
  }
  return [...problems, ...findLeaks(texts, secret)];
}
