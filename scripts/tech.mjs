/**
 * The technologies "What we build with" may show, and their badges.
 *
 * TECH lists every technology the technology card may show, by category, in the order they are shown. The daily
 * profile job shows the ones our active first-party repositories use (in this organization and in BlockStorm's): a
 * language when GitHub counts code in it, anything at all when a repository carries its topic. A topic missing from
 * TECH is ignored, so free text from a repository never reaches the profile; an empty category is dropped.
 *
 * Topics are the slug of the name (`paper`, `github-actions`, `discord-js`), with the exceptions in `topic`
 * (`nodejs`, `letsencrypt`): the same slugs as the BlockStorm profile.
 *
 * Every technology has a badge: its official name and logo on its colour, drawn once with shields.io by
 * `node scripts/profile.mjs --badges` (by hand, never in CI) and committed in profile/assets/badges/, so the
 * profile needs no outside service.
 *
 * `logo` is a Simple Icons slug; `file` is the project's own logo in profile/logos/, where Simple Icons has none or
 * has another project under that name (its "pelican" is the static site generator). Axum has no logo of its own
 * and shows Tokio's, the project it belongs to; PacketEvents has none at all. Sources of the files:
 * PaperMC/website (paper, folia, velocity), pelican-dev/panel (pelican), calagopus.com (calagopus), reposilite.com
 * (reposilite), netfilter.org (nftables, the emblem cropped from the netfilter logo), RefineDev (carbon) and the
 * projects' GitHub organization avatars (purpur, restic, zabbix).
 *
 * `color` comes from the project itself, never a stand-in of ours (checked on 2026-12-17):
 * - Brand colours:
 *   - every `logo` badge: Simple Icons' official hex for that slug (data/simple-icons.json of release 16.41.0);
 *   - Pelican, Carbon (RefineDev), nftables and Zabbix: the colour of the logo file in profile/logos/;
 *   - Paper, Folia, Velocity: PaperMC gives them no colours of their own (their logos are white), so all three
 *     use the blue of the PaperMC logo (PaperMC/website src/assets/brand/logo.svg).
 * - Site colours, for projects that publish no brand colour:
 *   - Purpur: the purple end of the purpurmc.org background gradient (its logo is lost on the blue end);
 *   - PacketEvents: the theme-color of packetevents.com;
 *   - Reposilite: the purple accent of reposilite.com (Chakra purple 700);
 *   - Calagopus: the filled primary of calagopus.com (Mantine blue 6, the light theme's);
 *   - Restic: the sidebar of restic.net (hyde.css).
 * The text and Simple Icons logo are white, or black where white text would fall below WCAG AA (4.5:1) on that
 * colour; `writeBadges` checks it. The project's own logo files keep their colours.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** The category whose entries GitHub's language statistics can also detect. */
export const LANGUAGES = 'Languages';

/** @type {{ category: string, items: { name: string, color: string, logo?: string, file?: string, topic?: string }[] }[]} */
export const TECH = [
  {
    category: LANGUAGES,
    items: [
      { name: 'Java', color: '000000', logo: 'openjdk' },
      { name: 'TypeScript', color: '3178C6', logo: 'typescript' },
      { name: 'Rust', color: '000000', logo: 'rust' },
      { name: 'Python', color: '3776AB', logo: 'python' },
    ],
  },
  {
    category: 'Minecraft platform',
    items: [
      { name: 'Purpur', color: '392955', file: 'purpur.png' },
      { name: 'Folia', color: '428EDA', file: 'folia.svg' },
      { name: 'Paper', color: '428EDA', file: 'paper.svg' },
      { name: 'Carbon', color: 'F14F64', file: 'carbon.png' },
      { name: 'Velocity', color: '428EDA', file: 'velocity.svg' },
      { name: 'PacketEvents', color: '18181B' },
    ],
  },
  {
    category: 'Web & applications',
    items: [
      { name: 'Node.js', color: '5FA04E', logo: 'nodedotjs', topic: 'nodejs' },
      { name: 'Fastify', color: '000000', logo: 'fastify' },
      { name: 'React', color: '61DAFB', logo: 'react' },
      { name: 'Angular', color: '0F0F11', logo: 'angular' },
      { name: 'Vite', color: '9135FF', logo: 'vite' },
      { name: 'Axum', color: '000000', logo: 'tokio' },
      { name: 'WebRTC', color: '333333', logo: 'webrtc' },
      { name: 'discord.js', color: '5865F2', logo: 'discorddotjs' },
    ],
  },
  {
    category: 'Data stores',
    items: [
      { name: 'MySQL', color: '4479A1', logo: 'mysql' },
      { name: 'MariaDB', color: '003545', logo: 'mariadb' },
      { name: 'Redis', color: 'FF4438', logo: 'redis' },
      { name: 'SQLite', color: '003B57', logo: 'sqlite' },
    ],
  },
  {
    category: 'Build & CI/CD',
    items: [
      { name: 'Gradle', color: '02303A', logo: 'gradle' },
      { name: 'Maven', color: 'C71A36', logo: 'apachemaven' },
      { name: 'Docker', color: '6172FF', logo: 'docker' },
      { name: 'GitHub Actions', color: '2088FF', logo: 'githubactions' },
      { name: 'Reposilite', color: '553C9A', file: 'reposilite.png' },
    ],
  },
  {
    category: 'Infrastructure & operations',
    items: [
      { name: 'Ansible', color: 'EE0000', logo: 'ansible' },
      { name: 'Pelican', color: '0E2132', file: 'pelican.svg' },
      { name: 'Calagopus', color: '228BE6', file: 'calagopus.svg' },
      { name: 'Nginx', color: '009639', logo: 'nginx' },
      { name: 'WireGuard', color: '88171A', logo: 'wireguard' },
      { name: 'nftables', color: '204A87', file: 'nftables.png' },
      { name: 'Restic', color: '202020', file: 'restic.png' },
      { name: 'Zabbix', color: 'D40000', file: 'zabbix.png' },
      { name: 'Cloudflare', color: 'F38020', logo: 'cloudflare' },
      { name: "Let's Encrypt", color: '003A70', logo: 'letsencrypt', topic: 'letsencrypt' },
      { name: 'Debian', color: 'A81D33', logo: 'debian' },
    ],
  },
];

/** Every technology, in TECH order. */
export const allTech = () => TECH.flatMap(({ items }) => items);

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The repository topic that marks a repository as using `tech`. */
export const topicOf = (tech) => tech.topic ?? slug(tech.name);

/** The committed badge file of a technology, under profile/assets/badges/. */
export const badgeFile = (name) => `${slug(name)}.svg`;

/**
 * The categories and technologies to show, in TECH order: a language when GitHub counts code in it, anything when
 * a repository carries its topic. Empty categories are dropped.
 *
 * @param {Iterable<string>} languages the languages GitHub counts in active first-party repositories
 * @param {Iterable<string>} topics the topics those repositories carry
 * @returns {{ category: string, items: string[] }[]}
 */
export function detect(languages, topics) {
  const languageSet = new Set(languages);
  const topicSet = new Set(topics);
  return TECH.map(({ category, items }) => ({
    category,
    items: items.filter((t) => topicSet.has(topicOf(t)) || (category === LANGUAGES && languageSet.has(t.name))).map((t) => t.name),
  })).filter(({ items }) => items.length > 0);
}

/** WCAG 2.1 contrast ratio of two `RRGGBB` colours. */
export function contrast(a, b) {
  const lum = (hex) => {
    const [r, g, bl] = [0, 2, 4].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const AA = 4.5;

/** White text on the badge where it passes WCAG AA, black otherwise; fails if neither does. */
export function badgeInk(name, color) {
  if (contrast('FFFFFF', color) >= AA) return { svg: '#fff', logo: 'white' };
  if (contrast('000000', color) >= AA) return { svg: '#000', logo: 'black' };
  throw new Error(`badge for ${name}: neither white nor black text passes WCAG AA on #${color}`);
}

/**
 * Draws every technology's badge with shields.io into `dir`, so the page needs no service. `logos` is the folder
 * of the projects' own logo files.
 */
export async function writeBadges(dir, logos) {
  mkdirSync(dir, { recursive: true });
  for (const t of allTech()) {
    const ink = badgeInk(t.name, t.color);
    const label = encodeURIComponent(t.name.replace(/-/g, '--').replace(/_/g, '__'));
    const params = new URLSearchParams({ style: 'flat-square' });
    if (t.logo) {
      params.set('logo', t.logo);
      params.set('logoColor', ink.logo);
    } else if (t.file) {
      const bytes = readFileSync(join(logos, t.file));
      const type = t.file.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
      params.set('logo', `data:${type};base64,${bytes.toString('base64')}`);
    }
    const url = `https://img.shields.io/badge/${label}-${t.color}?${params}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    let svg = await res.text();
    if (!res.ok || !svg.startsWith('<svg') || /<script|<foreignObject/i.test(svg)) throw new Error(`badge for ${t.name}: HTTP ${res.status}`);
    if ((t.logo || t.file) && !svg.includes('<image')) throw new Error(`badge for ${t.name} came back without its logo`);
    // shields.io has no text colour setting and picks its own: set ours on the one text group of the badge.
    const textGroup = /<g fill="#[0-9a-f]{3,6}" text-anchor="middle"/g;
    if ((svg.match(textGroup) ?? []).length !== 1) throw new Error(`badge for ${t.name}: unexpected SVG layout from shields.io`);
    svg = svg.replace(textGroup, `<g fill="${ink.svg}" text-anchor="middle"`);
    if (!svg.includes(`fill="#${t.color.toLowerCase()}"`)) throw new Error(`badge for ${t.name} came back without #${t.color}`);
    writeFileSync(join(dir, badgeFile(t.name)), svg);
  }
}
