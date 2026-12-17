#!/usr/bin/env node
/**
 * Writes the organization profile (profile/README.md and the images in profile/assets/) in the design of
 * the StormSolutions landing page.
 *
 * GitHub strips CSS, scripts and inline SVG from READMEs, so every word is real Markdown/HTML text
 * (selectable, with real links) and the site's look and motion live in images without words: the hero
 * chip with its circuit, small chips with pins for icons, traces with flowing current between sections
 * and the language bar. The one exception is the technology card (tech-light.svg, tech-dark.svg), which
 * shows the badges in one image like the BlockStorm profile; its alt text names every technology. The logo comes from the landing page's own code (src/logo.mjs, saved by --logo), the text from its
 * translations and technologies; the colours, traces and icons below are copied from its site.css and
 * page.mjs: keep them in step when the site changes.
 *
 * The numbers are read with the GitHub CLI (`gh`, signed in with read access to the private
 * repositories) and count first-party code only: forks, archived repositories and the `.github` and
 * `.github-private` profile repositories are left out. Never edit the README or the images by hand.
 * .github/workflows/profile.yml runs this every day and commits what changed (see AGENTS.md).
 *
 *   node scripts/profile.mjs [--web <path to StormSolutions-Web>] [--badges] [--logo]
 *   --web     default: ../../Webs/StormSolutions-Web from this repository, as in ~/Projects/StormSolutions
 *   --badges  redraw the badges with shields.io (after changing TECH); otherwise the committed ones are used
 *   --logo    redraw the hero logo with the landing page's src/logo.mjs; otherwise the committed copy is used
 *
 * In CI each organization is read with its own token, PROFILE_TOKEN_<ORG> (e.g. PROFILE_TOKEN_BLOCKSTORMHU);
 * without one, gh uses its signed-in account. Nothing is published if an output contains the name or the
 * description of a private repository, and no message ever names one: CI logs of this repository are public.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ORGS, ghJson, listRepos, secretRepos } from './github.mjs';
import { findLeaks } from './leaks.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'profile', 'assets');
const README = join(ROOT, 'profile', 'README.md');
const TOP_LANGUAGES = 5;
const WIDTH = 960;

const BADGES = process.argv.includes('--badges');
const webArg = process.argv.indexOf('--web');
if (webArg > 0 && !process.argv[webArg + 1]) throw new Error('--web needs the path of the landing page');
const WEB = resolve(webArg > 0 ? process.argv[webArg + 1] : join(ROOT, '..', '..', 'Webs', 'StormSolutions-Web'));
/**
 * The landing page's data, read as JSON only: no code from the landing page runs here, because in CI this
 * runs next to the App keys. Errors say which file, never its content.
 */
function landingJson(...path) {
  try {
    return JSON.parse(readFileSync(join(WEB, ...path), 'utf8'));
  } catch {
    throw new Error(`could not read ${path.join('/')} of the landing page`);
  }
}
const SITE = landingJson('src', 'site.config.json');
const TEXT = landingJson('src', 'i18n', 'en.json');

/**
 * The logo in the hero, drawn by the landing page's own code (src/logo.mjs). That code runs only with --logo,
 * by hand; every other run, CI's too, uses the committed copy.
 */
const HERO_LOGO = join(ROOT, 'profile', 'logos', 'stormsolutions-hero.svg');
if (process.argv.includes('--logo')) {
  const { logoSvg } = await import(pathToFileURL(join(WEB, 'src', 'logo.mjs')).href);
  writeFileSync(HERO_LOGO, `${logoSvg({ id: 'hero-logo', animated: true })}\n`);
}
if (!existsSync(HERO_LOGO)) throw new Error('there is no hero logo: run with --logo');
const heroLogo = readFileSync(HERO_LOGO, 'utf8').trim();

// ------------------------------------------------------------------ design tokens (site.css)

const C = {
  bg: '#0d1626',
  bgAlt: '#0a1220',
  surface: '#13213a',
  border: '#233a5c',
  borderStrong: '#2f4f7a',
  text: '#e8f1fa',
  muted: '#a9bbd0',
  accent: '#19e3f2',
  trace: '#0e98b2',
  traceDim: 'rgb(14 152 178 / 0.38)',
  hole: 'rgb(14 152 178 / 0.75)',
};

// Validated with the dataviz skill's validate_palette.js against #0d1626 (all checks pass).
const SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'];
const OTHER = '#5f7089';

/** Icons of the site (page.mjs ICONS), 24px grid, stroked. */
const ICONS = {
  operations:
    '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01M11 7.5h6M11 16.5h6"/>',
  development: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16"/>',
  infrastructure:
    '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><path d="M12 7.5V12m0 0-5.3 5M12 12l5.3 5"/>',
  openSource:
    '<circle cx="6" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="8" r="2.5"/><path d="M6 7.5v9M18 10.5c0 4-5 4-10.5 7"/>',
  secure: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6L12 3Z"/><path d="m9 12 2 2 4-4"/>',
  automated: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16m0 4v-4h-4"/>',
  lasting: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  external: '<path d="M7 17 17 7M9 7h8v8"/>',
  bolt: '<path d="M14 2 5 14h6l-1 8 9-12h-6l1-8Z" fill="currentColor" stroke="none"/>',
};

/** The circuit around the hero logo (page.mjs CIRCUIT_TRACES): a 1000-unit box, the logo covers 250–750. */
const CIRCUIT_TRACES = [
  'M410 250V190L350 130V0',
  'M482 250V60',
  'M589 250V200L649 140H860',
  'M750 410H820L880 350H1000',
  'M750 518H960',
  'M750 625H800L860 685V860',
  'M446 750V820L386 880V1000',
  'M553 750V940',
  'M625 750V780L665 820H760',
  'M250 375H180L120 315H0',
  'M250 482H40',
  'M250 589H200L140 649V800',
];
const CIRCUIT_PADS = [[482, 60], [860, 140], [960, 518], [860, 860], [553, 940], [760, 820], [40, 482], [140, 800]];
const CIRCUIT_VIAS = [[350, 130], [880, 350], [386, 880], [120, 315]];

// ------------------------------------------------------------------ SVG helpers

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v) => String(Math.round(v * 10) / 10);

/** A rectangle with chamfered corners: the frame of every chip on the site. */
const chamfer = (x, y, w, h, cut) =>
  `M${n(x + cut)} ${n(y)}H${n(x + w - cut)}L${n(x + w)} ${n(y + cut)}V${n(y + h - cut)}L${n(x + w - cut)} ${n(y + h)}H${n(x + cut)}L${n(x)} ${n(y + h - cut)}V${n(y + cut)}Z`;

/** A small chip with pins on four sides holding an icon (.mini-chip), centred on (cx, cy). */
function miniChip(cx, cy, icon, { size = 44, accent = false } = {}) {
  const x = cx - size / 2;
  const y = cy - size / 2;
  const pinLen = 6;
  const pinW = 3;
  const pitch = 7;
  const span = size * 0.45;
  const count = Math.floor((span - pinW) / pitch) + 1;
  const start = -((count - 1) * pitch + pinW) / 2;
  let pins = '';
  for (let i = 0; i < count; i++) {
    const o = start + i * pitch;
    pins += `<rect x="${n(cx + o)}" y="${n(y - pinLen)}" width="${pinW}" height="${pinLen}"/>`;
    pins += `<rect x="${n(cx + o)}" y="${n(y + size)}" width="${pinW}" height="${pinLen}"/>`;
    pins += `<rect x="${n(x - pinLen)}" y="${n(cy + o)}" width="${pinLen}" height="${pinW}"/>`;
    pins += `<rect x="${n(x + size)}" y="${n(cy + o)}" width="${pinLen}" height="${pinW}"/>`;
  }
  const iconSize = size * 0.5;
  return (
    `<g fill="${C.trace}">${pins}</g>` +
    `<path d="${chamfer(x + 0.5, y + 0.5, size - 1, size - 1, 10)}" fill="${C.bgAlt}" stroke="${accent ? C.accent : C.trace}"/>` +
    `<svg x="${n(cx - iconSize / 2)}" y="${n(cy - iconSize / 2)}" width="${n(iconSize)}" height="${n(iconSize)}" viewBox="0 0 24 24" fill="none" stroke="${C.accent}" color="${C.accent}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</svg>`
  );
}

/** The site's background pattern (circuit-tile.svg) as an SVG pattern. */
const TILE =
  `<pattern id="tile" width="240" height="240" patternUnits="userSpaceOnUse"><g fill="none" stroke="${C.accent}" stroke-opacity="0.05" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
  '<path d="M28 36h64l40 40h76M28 120h36l32 32v60M168 20v28M150 132h62M132 176l28 28h52"/><g stroke-opacity="0.08"><circle cx="24" cy="36" r="4"/><circle cx="212" cy="76" r="4"/><circle cx="24" cy="120" r="4"/><circle cx="96" cy="216" r="4"/><circle cx="168" cy="16" r="4"/><circle cx="168" cy="52" r="4"/><circle cx="146" cy="132" r="4"/><circle cx="216" cy="132" r="4"/><circle cx="129" cy="173" r="4"/><circle cx="216" cy="204" r="4"/></g></g></pattern>';

/**
 * The site's animations (site.css), as far as an image can have them: the hero chip powers on once and
 * glows, current pulses run along its traces, current flows along the dividers like the site's principles
 * line, the icon chips power on one after another and their frames glow like a hovered card, and the
 * language bar grows in. Readers who ask for less motion get none of it, with nothing left hidden.
 */
const EASE = 'cubic-bezier(.2,.7,.2,1)';
const STAGGER = 120;
const MOTION = `<style>
.power{transform-box:fill-box;transform-origin:center;animation:power-on 980ms ${EASE} ${STAGGER}ms backwards}
.glow{opacity:.55;animation:glow 3.2s ease-in-out infinite alternate}
.pulse{fill:none;stroke:${C.accent};stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:70 2000;stroke-dashoffset:70;animation:current 5s steps(150) infinite}
.pulse.d1{animation-delay:-1.65s}.pulse.d2{animation-delay:-3.3s}.pulse.slow{animation-duration:7s}
.logo-pulses path{fill:none;stroke:${C.accent};stroke-width:10;stroke-linecap:round;stroke-dasharray:70 2000;stroke-dashoffset:70;animation:current 5s steps(150) infinite}
.logo-pulses path:nth-child(2){animation-delay:-2.5s}.logo-pulses path:nth-child(3){animation-delay:-1.25s}.logo-pulses path:nth-child(4){animation-delay:-3.75s}
.flow{animation:flow 4.5s linear infinite}
.grow{transform-box:fill-box;transform-origin:left;animation:grow 900ms ${EASE} backwards}
.glow-frame{opacity:0;animation:glow-frame 3.2s ease-in-out infinite alternate}
.rise{animation:rise 600ms ${EASE} backwards}
@keyframes power-on{from{opacity:0;transform:scale(.94)}}
@keyframes glow{from{opacity:.55}to{opacity:1}}
@keyframes grow{from{transform:scaleX(0)}}
@keyframes glow-frame{from{opacity:0}to{opacity:.85}}
@keyframes rise{from{opacity:0;transform:translateY(8px)}}
@keyframes current{from{stroke-dashoffset:70}to{stroke-dashoffset:-1000}}
@keyframes flow{0%{transform:translateX(0);opacity:0}10%,90%{opacity:1}100%{transform:translateX(var(--d));opacity:0}}
@media (prefers-reduced-motion:reduce){.power,.glow,.pulse,.logo-pulses path,.flow,.grow,.glow-frame,.rise{animation:none}.flow,.glow-frame{opacity:0}}
</style>`;

// ------------------------------------------------------------------ data

function collect() {
  const firstParty = [];
  const forks = [];
  const secret = [];
  for (const org of ORGS) {
    const repos = listRepos(org);
    secret.push(...secretRepos(repos));
    for (const repo of repos) {
      // .github and .github-private hold organization profiles, not projects.
      if (repo.isArchived || repo.name === '.github' || repo.name === '.github-private') continue;
      if (repo.isFork) {
        if (repo.visibility === 'PUBLIC') forks.push(`${org}/${repo.name}`);
        continue;
      }
      firstParty.push([org, repo.name]);
    }
  }
  const KINDS = [
    ['Minecraft plugins', (r) => r.startsWith('mc-') || r.startsWith('Storm')],
    ['Web apps', (r) => r.startsWith('web-')],
    // No tile for the panel's extensions (calagopus-*): the profile names no specific tool outside "What we build with".
    ['Discord bots', (r) => r.startsWith('dc-')],
    ['Infrastructure', (r) => r.startsWith('infra-')],
  ];
  const kinds = Object.fromEntries(KINDS.map(([label]) => [label, 0]));
  const languages = new Map();
  let withoutCode = 0;
  for (const [org, name] of firstParty) {
    const kind = KINDS.find(([, match]) => match(name));
    if (kind) kinds[kind[0]] += 1;
    const repoLanguages = ghJson(org, 'api', `repos/${org}/${name}/languages`);
    if (Object.keys(repoLanguages).length === 0) withoutCode += 1;
    for (const [language, size] of Object.entries(repoLanguages)) languages.set(language, (languages.get(language) ?? 0) + size);
  }
  const total = [...languages.values()].reduce((a, b) => a + b, 0);
  const ranked = [...languages.entries()].sort((a, b) => b[1] - a[1]);
  const shares = ranked.slice(0, TOP_LANGUAGES).map(([name, bytes]) => ({ name, bytes }));
  const rest = ranked.slice(TOP_LANGUAGES);
  if (rest.length) shares.push({ name: 'Other', bytes: rest.reduce((a, [, b]) => a + b, 0), includes: rest.map(([name]) => name) });
  for (const share of shares) share.percent = Math.round((1000 * share.bytes) / total) / 10;
  const stats = {
    date: new Date().toISOString().slice(0, 10),
    projects: firstParty.length,
    kinds,
    forks: forks.sort(),
    languages: shares,
    language_count: languages.size,
    // Only the count: the names of private repositories stay out of this public repository.
    without_code: withoutCode,
  };
  return { stats, secret };
}

// ------------------------------------------------------------------ art (images with no words)

/** Wraps wordless art into an SVG document; decorative art gets no role. */
function art(width, height, body, label) {
  const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${n(height)}" viewBox="0 0 ${width} ${n(height)}" ${a11y}>\n<defs>${TILE}</defs>${MOTION}\n${body}\n</svg>\n`;
}

/** The hero: the chip with its circuit on the navy board, powering on, glowing, with current pulses. */
function heroArt() {
  const H = 260;
  const L = 180;
  const cx = WIDTH / 2;
  const lx = cx - L / 2;
  const ly = H / 2 - L / 2;
  const box = `translate(${n(lx - L / 2)} ${n(ly - L / 2)}) scale(${n((2 * L) / 1000)})`;
  const traces = CIRCUIT_TRACES.map((d) => `<path d="${d}"/>`).join('');
  const pulses = CIRCUIT_TRACES.map((d, i) => `<path class="pulse${i % 3 === 1 ? ' d1' : i % 3 === 2 ? ' d2' : ''}${i % 4 === 3 ? ' slow' : ''}" d="${d}" pathLength="1000" stroke-width="5"/>`).join('');
  const pads = CIRCUIT_PADS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('');
  // Longer traces out to both edges of the wide board, routed with 45° bends like the site's.
  const left = [
    [[cx - L, H / 2 - 52], [cx - L - 70, H / 2 - 52], [cx - L - 100, H / 2 - 82], [70, H / 2 - 82]],
    [[cx - L + 14, H / 2 + 8], [110, H / 2 + 8]],
    [[cx - L - 40, H / 2 + 60], [cx - L - 120, H / 2 + 60], [cx - L - 150, H / 2 + 90], [40, H / 2 + 90]],
  ];
  const mirror = (pts) => pts.map(([x, y]) => [WIDTH - x, y]);
  const wide = [...left, ...left.map(mirror)];
  const widePath = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');
  const wideTraces = wide.map((pts) => `<path d="${widePath(pts)}"/>`).join('');
  const widePulses = wide.map((pts, i) => `<path class="pulse${i % 2 ? ' d1' : ' d2'}${i % 3 === 0 ? ' slow' : ''}" d="${widePath(pts)}" pathLength="1000" stroke-width="2"/>`).join('');
  const widePads = wide.map((pts) => { const [x, y] = pts[pts.length - 1]; return `<circle cx="${n(x)}" cy="${n(y)}" r="3.5"/>`; }).join('');
  const halo = `<radialGradient id="halo"><stop offset="0" stop-color="${C.accent}" stop-opacity="0.24"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></radialGradient>`;
  const logo = heroLogo.replace('<svg ', `<svg x="${lx}" y="${ly}" width="${L}" height="${L}" `);
  const body =
    `<defs><clipPath id="board"><path d="${chamfer(1, 1, WIDTH - 2, H - 2, 20)}"/></clipPath>${halo}</defs>` +
    `<path d="${chamfer(0.5, 0.5, WIDTH - 1, H - 1, 20)}" fill="${C.bg}" stroke="${C.border}"/>` +
    `<path d="${chamfer(0.5, 0.5, WIDTH - 1, H - 1, 20)}" fill="url(#tile)"/>` +
    `<g clip-path="url(#board)">` +
    `<g fill="none" stroke="${C.traceDim}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${wideTraces}</g><g>${widePulses}</g><g fill="${C.traceDim}">${widePads}</g>` +
    `<g class="power"><g transform="${box}"><g fill="none" stroke="${C.traceDim}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${traces}</g><g>${pulses}</g><g fill="${C.traceDim}">${pads}</g></g>` +
    `<circle class="glow" cx="${cx}" cy="${H / 2}" r="170" fill="url(#halo)"/>${logo}</g></g>`;
  return art(WIDTH, H, body, 'The StormSolutions logo: a circuit chip with a lightning bolt, with current running along its traces');
}

/** A small chip with pins holding an icon: powers on, then its frame glows like a hovered card on the site. */
function iconArt(icon, step, { accent = false } = {}) {
  const S = 64;
  const c = S / 2;
  const frame = chamfer(c - 22 + 0.5, c - 22 + 0.5, 43, 43, 10);
  const body =
    `<g class="power" style="animation-delay:${step * STAGGER}ms">${miniChip(c, c, icon, { accent })}` +
    `<path class="glow-frame" style="animation-delay:${step * 400}ms" d="${frame}" fill="none" stroke="${C.accent}" stroke-width="1.5"/></g>`;
  return art(S, S, body);
}

/** A trace between sections: pads at both ends, vias, and the site's current flowing along it. */
function dividerArt() {
  const H = 24;
  const y = H / 2;
  const x0 = 24;
  const x1 = WIDTH - 24;
  const len = x1 - x0;
  const seg = len * 0.18;
  const vias = [0.25, 0.5, 0.75].map((f) => `<circle cx="${n(x0 + len * f)}" cy="${y}" r="3" fill="none" stroke="${C.traceDim}" stroke-width="1.5"/>`).join('');
  const body =
    `<linearGradient id="current"><stop offset="0" stop-color="${C.accent}" stop-opacity="0"/><stop offset=".5" stop-color="${C.accent}"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></linearGradient>` +
    `<path d="M${x0} ${y}H${x1}" stroke="${C.traceDim}" stroke-width="2"/>${vias}` +
    `<circle cx="${x0}" cy="${y}" r="4.5" fill="${C.trace}"/><circle cx="${x1}" cy="${y}" r="4.5" fill="${C.trace}"/>` +
    `<rect class="flow" style="--d:${n(len - seg)}px" x="${x0}" y="${y - 1.5}" width="${n(seg)}" height="3" fill="url(#current)"/>`;
  return art(WIDTH, H, body);
}

/** The language share: a 100% stacked bar whose segments grow in, one after another. */
function languagesArt(data) {
  const H = 14;
  const total = data.languages.reduce((a, s) => a + s.bytes, 0);
  let x = 0;
  let segs = '';
  data.languages.forEach((s, i) => {
    const w = (WIDTH * s.bytes) / total;
    segs += `<rect class="grow" style="animation-delay:${i * STAGGER}ms" x="${n(x)}" y="1" width="${n(Math.max(w - 2, 1))}" height="12" fill="${s.colour}"/>`;
    x += w;
  });
  const shares = data.languages.map((s) => `${s.name} ${s.percent.toFixed(1)}%`).join(', ');
  return art(WIDTH, H, `<clipPath id="bar"><rect x="0" y="1" width="${WIDTH}" height="12" rx="4"/></clipPath><g clip-path="url(#bar)">${segs}</g>`, `First-party code by language: ${shares}`);
}

/**
 * An empty, invisible image as wide as the page art. GitHub sizes README tables to their content, so a table of
 * short tiles stays narrow; one of these sized in % in each tile makes the table fill the page, and it still
 * shrinks on narrow screens (an image sized in % adds nothing to a table's minimum width). Floated (align="left"),
 * it takes no line of its own, so the tiles stay low; at 90%, because GitHub pads a floated image by 20px and
 * at 100% the table would overflow.
 */
const spacerArt = () => `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="1" viewBox="0 0 ${WIDTH} 1" aria-hidden="true"/>\n`;

const swatchArt = (colour) => `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect width="12" height="12" rx="2.5" fill="${colour}"/></svg>\n`;

// ------------------------------------------------------------------ README (real text)

/**
 * Every technology as its official name and logo on a badge, shown on the technology card (techArt).
 * `logo` is a Simple Icons slug; `file` is the project's own logo in profile/logos/, where
 * Simple Icons has none or has another project under that name (its "pelican" is the static site generator).
 * Axum has no logo of its own and shows Tokio's, the project it belongs to; PacketEvents has none at all.
 * Sources of the files: PaperMC/website (paper, folia, velocity), pelican-dev/panel (pelican), calagopus.com
 * (calagopus), reposilite.com (reposilite), netfilter.org (nftables, the emblem cropped from the netfilter
 * logo), RefineDev (carbon) and the projects' GitHub organization avatars (purpur, restic, zabbix).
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
const TECH = {
  Java: { color: '000000', logo: 'openjdk' },
  TypeScript: { color: '3178C6', logo: 'typescript' },
  Rust: { color: '000000', logo: 'rust' },
  Python: { color: '3776AB', logo: 'python' },
  Purpur: { color: '392955', file: 'purpur.png' },
  Folia: { color: '428EDA', file: 'folia.svg' },
  Paper: { color: '428EDA', file: 'paper.svg' },
  Carbon: { color: 'F14F64', file: 'carbon.png' },
  Velocity: { color: '428EDA', file: 'velocity.svg' },
  PacketEvents: { color: '18181B' },
  'Node.js': { color: '5FA04E', logo: 'nodedotjs' },
  Fastify: { color: '000000', logo: 'fastify' },
  React: { color: '61DAFB', logo: 'react' },
  Angular: { color: '0F0F11', logo: 'angular' },
  Vite: { color: '9135FF', logo: 'vite' },
  Axum: { color: '000000', logo: 'tokio' },
  WebRTC: { color: '333333', logo: 'webrtc' },
  'discord.js': { color: '5865F2', logo: 'discorddotjs' },
  MySQL: { color: '4479A1', logo: 'mysql' },
  MariaDB: { color: '003545', logo: 'mariadb' },
  Redis: { color: 'FF4438', logo: 'redis' },
  SQLite: { color: '003B57', logo: 'sqlite' },
  Gradle: { color: '02303A', logo: 'gradle' },
  Maven: { color: 'C71A36', logo: 'apachemaven' },
  Docker: { color: '6172FF', logo: 'docker' },
  'GitHub Actions': { color: '2088FF', logo: 'githubactions' },
  Reposilite: { color: '553C9A', file: 'reposilite.png' },
  Ansible: { color: 'EE0000', logo: 'ansible' },
  Pelican: { color: '0E2132', file: 'pelican.svg' },
  Calagopus: { color: '228BE6', file: 'calagopus.svg' },
  Nginx: { color: '009639', logo: 'nginx' },
  WireGuard: { color: '88171A', logo: 'wireguard' },
  nftables: { color: '204A87', file: 'nftables.png' },
  Restic: { color: '202020', file: 'restic.png' },
  Zabbix: { color: 'D40000', file: 'zabbix.png' },
  Cloudflare: { color: 'F38020', logo: 'cloudflare' },
  "Let's Encrypt": { color: '003A70', logo: 'letsencrypt' },
  Debian: { color: 'A81D33', logo: 'debian' },
};

/** WCAG 2.1 contrast ratio of two `RRGGBB` colours. */
function contrast(a, b) {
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
function badgeInk(name, color) {
  if (contrast('FFFFFF', color) >= AA) return { svg: '#fff', logo: 'white' };
  if (contrast('000000', color) >= AA) return { svg: '#000', logo: 'black' };
  throw new Error(`badge for ${name}: neither white nor black text passes WCAG AA on #${color}`);
}

const badgeFile = (name) => `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.svg`;

/** Draws each technology's badge with shields.io and keeps it in the repository, so the page needs no service. */
async function writeBadges(dir) {
  mkdirSync(dir, { recursive: true });
  for (const [name, t] of Object.entries(TECH)) {
    const ink = badgeInk(name, t.color);
    const label = encodeURIComponent(name.replace(/-/g, '--').replace(/_/g, '__'));
    const params = new URLSearchParams({ style: 'flat-square' });
    if (t.logo) {
      params.set('logo', t.logo);
      params.set('logoColor', ink.logo);
    } else if (t.file) {
      const bytes = readFileSync(join(ROOT, 'profile', 'logos', t.file));
      const type = t.file.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
      params.set('logo', `data:${type};base64,${bytes.toString('base64')}`);
    }
    const url = `https://img.shields.io/badge/${label}-${t.color}?${params}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    let svg = await res.text();
    if (!res.ok || !svg.startsWith('<svg') || /<script|<foreignObject/i.test(svg)) throw new Error(`badge for ${name}: HTTP ${res.status}`);
    if ((t.logo || t.file) && !svg.includes('<image')) throw new Error(`badge for ${name} came back without its logo`);
    // shields.io has no text colour setting and picks its own: set ours on the one text group of the badge.
    const textGroup = /<g fill="#[0-9a-f]{3,6}" text-anchor="middle"/g;
    if ((svg.match(textGroup) ?? []).length !== 1) throw new Error(`badge for ${name}: unexpected SVG layout from shields.io`);
    svg = svg.replace(textGroup, `<g fill="${ink.svg}" text-anchor="middle"`);
    if (!svg.includes(`fill="#${t.color.toLowerCase()}"`)) throw new Error(`badge for ${name} came back without #${t.color}`);
    writeFileSync(join(dir, badgeFile(name)), svg);
  }
}

const FONT = "system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

/** The technologies by group, as named in the README: [group label, technology names]. */
const techGroups = () => SITE.technologies.map((g) => [TEXT.technologies.groups[g.id], g.items]);

/** The README's description of the technology card: every technology, by group. */
const techLabel = () =>
  `The technologies we use, by category: ${techGroups()
    .map(([label, items]) => `${label}: ${items.join(', ')}`)
    .join('; ')}.`;

/**
 * GitHub's own colours for README text and tables (Primer's fgColor-default, borderColor-default and
 * bgColor-muted, read from github.com's light and dark stylesheets on 2026-12-17), so the technology card
 * looks like the tables around it in either theme.
 */
const GH = {
  light: { fg: '#1f2328', border: '#d1d9e0', stripe: '#f6f8fa' },
  dark: { fg: '#f0f6fc', border: '#3d444d', stripe: '#151b23' },
};

/**
 * The technology card: every badge in one image, one row per group, like the BlockStorm profile's tech card.
 * It is drawn as a GitHub table (transparent, bordered, every second row striped, the group label in bold
 * capitals) in GitHub's colours for `theme`, so it blends in with the profile's other tables; the README
 * shows the light or dark card to match the reader's theme. The rows rise in one after another. The badges
 * are the committed files, embedded, so the card loads nothing. Run after writeBadges().
 */
function techArt(theme) {
  const c = GH[theme];
  const PAD = 14;
  const LABEL_W = 230;
  const BADGE_H = 24;
  const SCALE = BADGE_H / 20;
  const CELL_Y = 9;
  const ROW_GAP = 6;
  const GAP = 6;
  const right = WIDTH - PAD;
  const badgesX = LABEL_W + PAD;
  let y = 0.5;
  const rows = techGroups().map(([label, items], i) => {
    let x = badgesX;
    let line = y + CELL_Y;
    let images = '';
    for (const item of items) {
      const svg = readFileSync(join(ASSETS, 'badges', badgeFile(item)), 'utf8');
      const w = Number(/^<svg[^>]*?\swidth="([0-9.]+)"/.exec(svg)?.[1]) * SCALE;
      if (!w) throw new Error(`badge for ${item} has no width`);
      if (x + w > right && x > badgesX) {
        x = badgesX;
        line += BADGE_H + ROW_GAP;
      }
      images += `<image x="${n(x)}" y="${n(line)}" width="${n(w)}" height="${BADGE_H}" href="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"><title>${esc(item)}</title></image>`;
      x += w + GAP;
    }
    const h = line + BADGE_H + CELL_Y - y;
    const stripe = i % 2 === 1 ? `<rect x="0.5" y="${n(y)}" width="${WIDTH - 1}" height="${n(h)}" fill="${c.stripe}"/>` : '';
    const row =
      `<g class="rise" style="animation-delay:${150 + i * 90}ms">${stripe}` +
      `<text x="${PAD}" y="${n(y + h / 2 + 4)}" font-size="12" font-weight="700" fill="${c.fg}">${esc(label.toUpperCase())}</text>` +
      `${images}</g>`;
    const top = y;
    y += h;
    return { row, top };
  });
  const H = y + 0.5;
  const lines =
    `<g fill="none" stroke="${c.border}" shape-rendering="crispEdges">` +
    `<rect x="0.5" y="0.5" width="${WIDTH - 1}" height="${n(H - 1)}"/>` +
    `<path d="M${LABEL_W + 0.5} 0.5V${n(H - 0.5)}${rows.slice(1).map((r) => `M0.5 ${n(r.top)}H${WIDTH - 0.5}`).join('')}"/></g>`;
  const body = `<g font-family="${FONT}">${rows.map((r) => r.row).join('')}</g>${lines}`;
  return art(WIDTH, H, body, techLabel());
}

const PROJECTS = [
  {
    icon: 'bolt',
    name: 'BlockStorm',
    url: SITE.links.blockstorm,
    text: TEXT.projects.blockstorm.text,
    links: [
      ['blockstorm.hu', SITE.links.blockstorm],
      ['BlockStorm on GitHub', 'https://github.com/BlockStormHU'],
    ],
  },
];

/**
 * The profile names specific tools only in "What we build with", so these landing-page texts lose theirs here
 * (the site keeps its own wording). Fails when the site's text no longer contains the phrase, so a change there
 * is noticed instead of slipping a tool name back in.
 */
const SERVICE_WORDING = {
  operations: ['the Pelican panel that manages them', 'the panel that manages them'],
  infrastructure: ['managed as code with Ansible,', 'managed as code,'],
};

function serviceText(key) {
  const text = TEXT.services.items[key].text;
  if (!SERVICE_WORDING[key]) return text;
  const [from, to] = SERVICE_WORDING[key];
  if (!text.includes(from)) throw new Error(`services.items.${key}.text no longer contains "${from}": update SERVICE_WORDING`);
  return text.replace(from, to);
}

/**
 * GitHub links every image that is not already in a link to the image file itself; inside <picture> it does
 * not, so the page's own art is not clickable. The badges keep their links to the technologies' sites.
 */
const still = (img) => `<picture>${img}</picture>`;

/** The By the numbers tiles: [label, value], the three biggest kinds of project among them. */
function statTiles(data) {
  const biggest = Object.entries(data.kinds).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return [['Projects', data.projects], ...biggest, ['Languages', data.language_count], ['Public forks', data.forks.length]];
}

function readme(data) {
  const T = TEXT;
  const divider = still('<img src="assets/divider.svg" width="100%" alt="">');
  const tiles = statTiles(data);
  const legend = data.languages
    .map((s, i) => `${still(`<img src="assets/swatch-${i}.svg" width="12" height="12" alt="">`)} ${esc(s.name === 'Other' ? `Other (${s.includes.join(', ')})` : s.name)} <b>${s.percent.toFixed(1)}%</b>`)
    .join(' &nbsp; ');
  let note = `Language bytes from GitHub across ${data.projects - data.without_code} first-party repositories in this organization and in BlockStormHU, forks and archives excluded`;
  if (data.without_code) note += ` (${data.without_code} more ${data.without_code === 1 ? 'has' : 'have'} no language data yet)`;

  const services = ['operations', 'development', 'infrastructure', 'openSource'];
  const principles = ['secure', 'automated', 'lasting'];

  return [
    '<!-- Generated by scripts/profile.mjs from the StormSolutions landing page: edit the script, not this file. -->',
    '',
    '<div align="center">',
    '',
    still('<img src="assets/hero.svg" width="100%" alt="The StormSolutions logo: a circuit chip with a lightning bolt">'),
    '',
    `<h1>We design it, build it and <a href="#what-we-do">keep it running</a>.</h1>`,
    '',
    `<p>${esc(T.hero.lead)}</p>`,
    '',
    '</div>',
    '',
    divider,
    '',
    '## By the numbers',
    '',
    `A snapshot of the code we write and run, ${data.date}.`,
    '',
    '<table><tr>',
    ...tiles.map(
      ([label, value]) =>
        `<td align="center" width="${Math.floor(100 / tiles.length)}%">${still('<img src="assets/spacer.svg" width="90%" height="1" alt="" align="left">')}<b>${value}</b><br><sub>${esc(label.toUpperCase())}</sub></td>`,
    ),
    '</tr></table>',
    '',
    still('<img src="assets/languages.svg" width="100%" alt="">'),
    '',
    legend,
    '',
    `<sub>${esc(note)}.</sub>`,
    '',
    divider,
    '',
    `## ${T.services.title}`,
    '',
    T.services.intro,
    '',
    '<table><tr>',
    ...services.map((key) => {
      const it = T.services.items[key];
      return `<td valign="top" width="25%">${still(`<img src="assets/icon-${key}.svg" width="56" height="56" alt="">`)}<br><b>${esc(it.title)}</b><p>${esc(serviceText(key))}</p></td>`;
    }),
    '</tr></table>',
    '',
    divider,
    '',
    `## ${T.projects.title}`,
    '',
    T.projects.intro,
    '',
    '<table>',
    ...PROJECTS.map((p) => {
      const name = p.url ? `<a href="${p.url}">${esc(p.name)}</a>` : esc(p.name);
      const links = p.links ? `<p>${p.links.map(([label, url]) => `<a href="${url}"><b>${esc(label)} ↗</b></a>`).join(' &nbsp;·&nbsp; ')}</p>` : '';
      return `<tr><td width="72" align="center">${still(`<img src="assets/icon-${p.icon}.svg" width="56" height="56" alt="">`)}</td><td><h3>${name}</h3><p>${esc(p.text)}</p>${links}</td></tr>`;
    }),
    '</table>',
    '',
    divider,
    '',
    `## ${T.technologies.title}`,
    '',
    T.technologies.intro,
    '',
    `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tech-dark.svg"><source media="(prefers-color-scheme: light)" srcset="assets/tech-light.svg"><img src="assets/tech-light.svg" width="100%" alt="${esc(techLabel())}"></picture>`,
    '',
    divider,
    '',
    `## ${T.approach.title}`,
    '',
    '<table><tr>',
    ...principles.map((key) => {
      const it = T.approach.items[key];
      return `<td align="center" valign="top" width="33%">${still(`<img src="assets/icon-${key}.svg" width="56" height="56" alt="">`)}<br><b>${esc(it.title)}</b><p>${esc(it.text)}</p></td>`;
    }),
    '</tr></table>',
    '',
  ].join('\n');
}

// ------------------------------------------------------------------ write

const STATS = join(ASSETS, 'stats.json');
const statsJson = (d) => `${JSON.stringify({ ...d, languages: d.languages.map(({ colour, ...s }) => s) }, null, 2)}\n`;

const { stats: data, secret } = collect();
data.languages.forEach((s, i) => (s.colour = s.name === 'Other' ? OTHER : SERIES[i]));

// The snapshot keeps its date while the numbers stay the same, so a run that changes nothing commits nothing.
if (existsSync(STATS)) {
  const previous = JSON.parse(readFileSync(STATS, 'utf8'));
  if (statsJson({ ...previous, date: '' }) === statsJson({ ...data, date: '' })) data.date = previous.date;
}

mkdirSync(ASSETS, { recursive: true });
if (BADGES) {
  // Drawn into a new folder that replaces the old one only when every badge succeeded.
  const fresh = join(ASSETS, 'badges.new');
  rmSync(fresh, { recursive: true, force: true });
  await writeBadges(fresh);
  rmSync(join(ASSETS, 'badges'), { recursive: true, force: true });
  renameSync(fresh, join(ASSETS, 'badges'));
}
for (const [, items] of techGroups()) {
  for (const name of items) {
    if (!TECH[name]) throw new Error(`the landing page lists ${name}, which TECH does not have: add it, then run with --badges`);
    if (!existsSync(join(ASSETS, 'badges', badgeFile(name)))) throw new Error(`there is no badge for ${name}: run with --badges`);
  }
}

const files = {
  'hero.svg': heroArt(),
  'divider.svg': dividerArt(),
  'spacer.svg': spacerArt(),
  'languages.svg': languagesArt(data),
  ...Object.fromEntries(data.languages.map((s, i) => [`swatch-${i}.svg`, swatchArt(s.colour)])),
  ...Object.fromEntries(['operations', 'development', 'infrastructure', 'openSource'].map((k, i) => [`icon-${k}.svg`, iconArt(k, i + 1)])),
  ...Object.fromEntries(['secure', 'automated', 'lasting'].map((k, i) => [`icon-${k}.svg`, iconArt(k, i + 1)])),
  ...Object.fromEntries(PROJECTS.map((p, i) => [`icon-${p.icon}.svg`, iconArt(p.icon, i + 1, { accent: i === 0 })])),
  ...Object.fromEntries(Object.keys(GH).map((theme) => [`tech-${theme}.svg`, techArt(theme)])),
  'stats.json': statsJson(data),
};
const outputs = { 'README.md': readme(data), ...Object.fromEntries(Object.entries(files).map(([name, text]) => [`assets/${name}`, text])) };
const leaks = findLeaks(outputs, secret);
if (leaks.length) {
  for (const leak of leaks) console.error(`leak: ${leak}`);
  throw new Error('not written: an output names a private repository');
}
// Only now are the old files replaced, so a failed run leaves the last good profile in place.
for (const entry of readdirSync(ASSETS)) if (entry !== 'badges') rmSync(join(ASSETS, entry), { recursive: true, force: true });
for (const [name, text] of Object.entries(files)) writeFileSync(join(ASSETS, name), text);
writeFileSync(README, outputs['README.md']);
console.log(`wrote README.md, ${Object.keys(files).length - 1} images and stats.json${BADGES ? `, ${Object.keys(TECH).length} badges` : ''}; ${data.projects} projects`);
