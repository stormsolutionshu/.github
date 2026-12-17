#!/usr/bin/env node
/**
 * Writes the organization profile (profile/README.md and the images in profile/assets/) in the design of
 * the StormSolutions landing page.
 *
 * GitHub strips CSS, scripts and inline SVG from READMEs, so every word is real Markdown/HTML text
 * (selectable, with real links) and the site's look and motion live in images without words: the hero
 * chip with its circuit, small chips with pins for icons, traces with flowing current between sections
 * and the language bar. The one exception is the technology card (tech-light.svg, tech-dark.svg), which
 * shows the badges in one image like the BlockStorm profile; its alt text names every technology. The colours,
 * traces and icons below are copied from the landing page's site.css and page.mjs: keep them in step when the
 * site changes.
 *
 * The output is deterministic: the README and every image are drawn only from stats.json (the snapshot, which
 * holds only what the page shows), profile/content.json (every text that is not data), TECH (scripts/tech.mjs),
 * the committed badges and the committed hero logo. The snapshot date changes only when a shown value changes, so
 * a run without a visible change writes the same bytes and commits nothing.
 *
 * The numbers are read with the GitHub CLI (`gh`, signed in with read access to the private repositories) and
 * count first-party code only: forks, archived repositories and the `.github` and `.github-private` profile
 * repositories are left out. Never edit the README or the images by hand. .github/workflows/profile.yml runs this
 * every day and commits what changed (see AGENTS.md).
 *
 *   node scripts/profile.mjs [--badges] [--logo [--web <path>]]
 *   --badges  redraw the badges with shields.io (after changing TECH); otherwise the committed ones are used
 *   --logo    redraw the hero logo (profile/logos/stormsolutions-hero.svg) with the landing page's src/logo.mjs;
 *             by hand only, never in CI. Every other run uses the committed copy.
 *   --web     where the landing page is checked out, for --logo; default ../../Webs/StormSolutions-Web from here
 *
 * In CI each organization is read with its own token, PROFILE_TOKEN_<ORG> (e.g. PROFILE_TOKEN_BLOCKSTORMHU);
 * without one, gh uses its signed-in account. Nothing is written if an output contains the name or the
 * description of a private repository, and no message ever names one: CI logs of this repository are public.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ORGS, ghJson, listRepos, secretRepos } from './github.mjs';
import { findLeaks } from './leaks.mjs';
import { allTech, badgeFile, detect, writeBadges } from './tech.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROFILE = join(ROOT, 'profile');
const BADGES = join(PROFILE, 'assets', 'badges');
const LOGOS = join(PROFILE, 'logos');
/** The logo in the hero, drawn by the landing page's own code (src/logo.mjs) when run with --logo. */
const HERO_LOGO = join(LOGOS, 'stormsolutions-hero.svg');
const TOP_LANGUAGES = 5;
const WIDTH = 960;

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

// ------------------------------------------------------------------ art (images with no words)

/** Wraps wordless art into an SVG document; decorative art gets no role. */
function art(width, height, body, label) {
  const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${n(height)}" viewBox="0 0 ${width} ${n(height)}" ${a11y}>\n<defs>${TILE}</defs>${MOTION}\n${body}\n</svg>\n`;
}

/** The hero: the chip with its circuit on the navy board, powering on, glowing, with current pulses. */
function heroArt(heroLogo) {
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


/**
 * The language share: a 100% stacked bar whose segments grow in, one after another. Drawn from the rounded
 * shares, normalised by their sum (rounded shares need not add up to exactly 100).
 */
function languagesArt(languages) {
  const H = 14;
  const total = languages.reduce((a, s) => a + s.percent, 0);
  let x = 0;
  let segs = '';
  languages.forEach((s, i) => {
    const w = (WIDTH * s.percent) / total;
    segs += `<rect class="grow" style="animation-delay:${i * STAGGER}ms" x="${n(x)}" y="1" width="${n(Math.max(w - 2, 1))}" height="12" fill="${s.colour}"/>`;
    x += w;
  });
  const shares = languages.map((s) => `${s.name} ${s.percent.toFixed(1)}%`).join(', ');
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

const FONT = "system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

/** The README's description of the technology card: every detected technology, by category. */
const techLabel = (tech) => `The technologies we use, by category: ${tech.map(({ category, items }) => `${category}: ${items.join(', ')}`).join('; ')}.`;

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
 * are the committed files, embedded, so the card loads nothing.
 */
function techArt(tech, theme) {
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
  const rows = tech.map(({ category: label, items }, i) => {
    let x = badgesX;
    let line = y + CELL_Y;
    let images = '';
    for (const item of items) {
      const svg = readFileSync(join(BADGES, badgeFile(item)), 'utf8');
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
  return art(WIDTH, H, body, techLabel(tech));
}


// ------------------------------------------------------------------ data

/**
 * The kinds of project, from the repository name. Labels stay generic: no panel, no product (the panel's extensions
 * get no kind of their own for that reason).
 */
const KINDS = [
  ['Minecraft plugins', (r) => r.startsWith('mc-') || r.startsWith('Storm')],
  ['Web apps', (r) => r.startsWith('web-')],
  ['Bots', (r) => r.startsWith('dc-')],
  ['Infrastructure', (r) => r.startsWith('infra-')],
];
const SHOWN_KINDS = 3;

/** .github and .github-private hold organization profiles, not projects. */
const PROFILE_REPOS = new Set(['.github', '.github-private']);

/**
 * The snapshot of what the page shows, without a date (see resolveDate). Only shown values go in, so a change
 * GitHub sees but the page does not (a few more bytes of code) changes nothing.
 *
 * @param {{ org: string, name: string, fork: boolean, archived: boolean, private: boolean, topics: string[],
 *   languages?: Record<string, number> }[]} repos every repository of every organization counted, with the
 *   languages of each active first-party one
 */
export function compute(repos) {
  const active = repos.filter((r) => !r.archived && !PROFILE_REPOS.has(r.name));
  const firstParty = active.filter((r) => !r.fork);
  const publicForks = active.filter((r) => r.fork && !r.private).length;

  const kindCounts = KINDS.map(([name, match]) => ({ name, projects: firstParty.filter((r) => match(r.name)).length }));
  // The biggest kinds, in KINDS order on a tie (the sort is stable).
  const kinds = kindCounts.sort((a, b) => b.projects - a.projects).slice(0, SHOWN_KINDS);

  const bytes = new Map();
  let withoutCode = 0;
  for (const repo of firstParty) {
    const entries = Object.entries(repo.languages ?? {}).filter(([, size]) => Number(size) > 0);
    if (entries.length === 0) withoutCode += 1;
    for (const [language, size] of entries) bytes.set(language, (bytes.get(language) ?? 0) + Number(size));
  }
  const total = [...bytes.values()].reduce((a, b) => a + b, 0);
  const ranked = [...bytes.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const percent = (size) => Math.round((1000 * size) / total) / 10;
  const languages = ranked.slice(0, TOP_LANGUAGES).map(([name, size]) => ({ name, percent: percent(size), includes: [] }));
  const rest = ranked.slice(TOP_LANGUAGES);
  if (rest.length) languages.push({ name: 'Other', percent: percent(rest.reduce((a, [, size]) => a + size, 0)), includes: rest.map(([name]) => name) });

  return {
    date: '',
    projects: firstParty.length,
    kinds,
    public_forks: publicForks,
    languages,
    language_count: bytes.size,
    // Only the count: the names of private repositories stay out of this public repository.
    without_code: withoutCode,
    tech: detect(bytes.keys(), firstParty.flatMap((r) => r.topics)),
  };
}

/** stats.json: the snapshot, with its keys in one fixed order. */
export function statsJson(s) {
  const data = {
    date: s.date,
    projects: s.projects,
    kinds: s.kinds.map((k) => ({ name: k.name, projects: k.projects })),
    public_forks: s.public_forks,
    languages: s.languages.map((l) => ({ name: l.name, percent: l.percent, includes: [...l.includes] })),
    language_count: s.language_count,
    without_code: s.without_code,
    tech: s.tech.map((t) => ({ category: t.category, items: [...t.items] })),
  };
  return `${JSON.stringify(data, null, 2)}\n`;
}

/**
 * The snapshot with its date: the previous date while every shown value stays the same, so an unchanged run
 * writes the same bytes; otherwise `today`.
 */
export function resolveDate(stats, previous, today) {
  if (previous != null) {
    try {
      const old = JSON.parse(previous);
      if (typeof old.date === 'string' && statsJson({ ...old, date: '' }) === statsJson({ ...stats, date: '' })) return { ...stats, date: old.date };
    } catch {
      // Unreadable or of another shape: this run's values count as new.
    }
  }
  return { ...stats, date: today };
}

// ------------------------------------------------------------------ content

/** content.json is not what the generator expects. Its text is public, so messages may quote keys. */
export class ContentError extends Error {}

const WHAT_WE_DO = ['operations', 'development', 'infrastructure', 'openSource'];
const HOW_WE_WORK = ['secure', 'automated', 'lasting'];

/**
 * profile/content.json, validated, with whitespace collapsed. Throws a ContentError listing every problem.
 * Every text of the profile that is not data lives there; it is edited through pull requests.
 */
export function loadContent(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ContentError('profile/content.json is not valid JSON');
  }
  const problems = [];
  const keys = (value, where, expected) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      problems.push(`${where} must be an object`);
      return {};
    }
    const missing = expected.filter((k) => !(k in value));
    const unknown = Object.keys(value).filter((k) => !expected.includes(k)).sort();
    if (missing.length) problems.push(`${where} is missing ${missing.join(', ')}`);
    if (unknown.length) problems.push(`${where} has unknown keys ${unknown.join(', ')}`);
    return value;
  };
  const str = (value, where) => {
    if (typeof value !== 'string' || !value.trim()) {
      problems.push(`${where} must be a non-empty string`);
      return '';
    }
    return value.trim().replace(/\s+/g, ' ');
  };
  const url = (value, where) => {
    const v = str(value, where);
    if (v && !/^https:\/\/[^\s"'<>]+$/.test(v)) problems.push(`${where} must be an https:// URL`);
    return v;
  };
  const items = (value, where, names) => {
    const obj = keys(value, where, names);
    return Object.fromEntries(names.map((name) => {
      const item = keys(obj[name] ?? {}, `${where}.${name}`, ['title', 'text']);
      return [name, { title: str(item.title, `${where}.${name}.title`), text: str(item.text, `${where}.${name}.text`) }];
    }));
  };

  const top = keys(raw, 'content.json', ['hero', 'numbers', 'what_we_do', 'projects', 'tech', 'how_we_work']);
  const hero = keys(top.hero ?? {}, 'hero', ['title_start', 'title_link', 'title_end', 'lead']);
  const numbers = keys(top.numbers ?? {}, 'numbers', ['intro']);
  const whatWeDo = keys(top.what_we_do ?? {}, 'what_we_do', ['intro', 'items']);
  const projects = keys(top.projects ?? {}, 'projects', ['intro', 'items']);
  const tech = keys(top.tech ?? {}, 'tech', ['intro']);
  const howWeWork = keys(top.how_we_work ?? {}, 'how_we_work', ['items']);

  let projectItems = projects.items;
  if (!Array.isArray(projectItems) || projectItems.length === 0) {
    if ('items' in projects) problems.push('projects.items must be a non-empty list');
    projectItems = [];
  }
  const content = {
    hero: Object.fromEntries(['title_start', 'title_link', 'title_end', 'lead'].map((k) => [k, str(hero[k], `hero.${k}`)])),
    numbers: { intro: str(numbers.intro, 'numbers.intro') },
    what_we_do: { intro: str(whatWeDo.intro, 'what_we_do.intro'), items: items(whatWeDo.items ?? {}, 'what_we_do.items', WHAT_WE_DO) },
    projects: {
      intro: str(projects.intro, 'projects.intro'),
      items: projectItems.map((p, i) => {
        const where = `projects.items[${i}]`;
        const item = keys(p, where, ['name', 'url', 'text', 'links']);
        let links = item.links;
        if (!Array.isArray(links)) {
          if ('links' in item) problems.push(`${where}.links must be a list`);
          links = [];
        }
        return {
          name: str(item.name, `${where}.name`),
          url: url(item.url, `${where}.url`),
          text: str(item.text, `${where}.text`),
          links: links.map((l, j) => {
            const link = keys(l, `${where}.links[${j}]`, ['label', 'url']);
            return { label: str(link.label, `${where}.links[${j}].label`), url: url(link.url, `${where}.links[${j}].url`) };
          }),
        };
      }),
    },
    tech: { intro: str(tech.intro, 'tech.intro') },
    how_we_work: { items: items(howWeWork.items ?? {}, 'how_we_work.items', HOW_WE_WORK) },
  };
  if (problems.length) throw new ContentError(`profile/content.json: ${problems.join('; ')}`);
  return content;
}

// ------------------------------------------------------------------ README (real text)

/**
 * GitHub links every image that is not already in a link to the image file itself; inside <picture> it does
 * not, so the page's own art is not clickable.
 */
const still = (img) => `<picture>${img}</picture>`;

/** The By the numbers tiles: [label, value]. */
const statTiles = (s) => [['Projects', s.projects], ...s.kinds.map((k) => [k.name, k.projects]), ['Languages', s.language_count], ['Public forks', s.public_forks]];

/** The other organization whose first-party code the numbers include. */
const BLOCKSTORM = { name: 'BlockStorm', url: 'https://github.com/blockstormhu' };

function readme(s, content) {
  const divider = still('<img src="assets/divider.svg" width="100%" alt="">');
  const tiles = statTiles(s);
  const legend = s.languages
    .map((l, i) => `${still(`<img src="assets/swatch-${i}.svg" width="12" height="12" alt="">`)} ${esc(l.includes.length ? `${l.name} (${l.includes.join(', ')})` : l.name)} <b>${l.percent.toFixed(1)}%</b>`)
    .join(' &nbsp; ');
  let note = `Language bytes from GitHub across ${s.projects - s.without_code} first-party repositories in this organization and in <a href="${BLOCKSTORM.url}">${BLOCKSTORM.name}</a>, forks and archives excluded`;
  if (s.without_code) note += ` (${s.without_code} more ${s.without_code === 1 ? 'has' : 'have'} no language data yet)`;
  const { hero, what_we_do: whatWeDo, projects, tech, how_we_work: howWeWork } = content;

  return [
    '<!-- Generated by scripts/profile.mjs from profile/content.json and GitHub: edit those, not this file. -->',
    '',
    '<div align="center">',
    '',
    still('<img src="assets/hero.svg" width="100%" alt="The StormSolutions logo: a circuit chip with a lightning bolt">'),
    '',
    `<h1>${esc(hero.title_start)} <a href="#what-we-do">${esc(hero.title_link)}</a>${esc(hero.title_end)}</h1>`,
    '',
    `<p>${esc(hero.lead)}</p>`,
    '',
    '</div>',
    '',
    divider,
    '',
    '## By the numbers',
    '',
    `${esc(content.numbers.intro)}, ${s.date}.`,
    '',
    '<table><tr>',
    ...tiles.map(
      ([label, value]) =>
        `<td align="center" width="${Math.floor(100 / tiles.length)}%">${still('<img src="assets/spacer.svg" width="90%" height="1" alt="" align="left">')}<b>${value}</b><br><sub>${esc(label.toUpperCase())}</sub></td>`,
    ),
    '</tr></table>',
    '',
    ...(s.languages.length ? [still('<img src="assets/languages.svg" width="100%" alt="">'), '', legend, ''] : []),
    `<sub>${note}.</sub>`,
    '',
    divider,
    '',
    '## What we do',
    '',
    esc(whatWeDo.intro),
    '',
    '<table><tr>',
    ...WHAT_WE_DO.map((key) => {
      const it = whatWeDo.items[key];
      return `<td valign="top" width="25%">${still(`<img src="assets/icon-${key}.svg" width="56" height="56" alt="">`)}<br><b>${esc(it.title)}</b><p>${esc(it.text)}</p></td>`;
    }),
    '</tr></table>',
    '',
    divider,
    '',
    '## Projects',
    '',
    esc(projects.intro),
    '',
    '<table>',
    ...projects.items.map((p) => {
      const links = p.links.length ? `<p>${p.links.map((l) => `<a href="${esc(l.url)}"><b>${esc(l.label)} ↗</b></a>`).join(' &nbsp;·&nbsp; ')}</p>` : '';
      return `<tr><td width="72" align="center">${still('<img src="assets/icon-bolt.svg" width="56" height="56" alt="">')}</td><td><h3><a href="${esc(p.url)}">${esc(p.name)}</a></h3><p>${esc(p.text)}</p>${links}</td></tr>`;
    }),
    '</table>',
    '',
    divider,
    '',
    '## What we build with',
    '',
    esc(tech.intro),
    '',
    s.tech.length
      ? `<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tech-dark.svg"><source media="(prefers-color-scheme: light)" srcset="assets/tech-light.svg"><img src="assets/tech-light.svg" width="100%" alt="${esc(techLabel(s.tech))}"></picture>`
      : 'Nothing detected yet.',
    '',
    divider,
    '',
    '## How we work',
    '',
    '<table><tr>',
    ...HOW_WE_WORK.map((key) => {
      const it = howWeWork.items[key];
      return `<td align="center" valign="top" width="33%">${still(`<img src="assets/icon-${key}.svg" width="56" height="56" alt="">`)}<br><b>${esc(it.title)}</b><p>${esc(it.text)}</p></td>`;
    }),
    '</tr></table>',
    '',
  ].join('\n');
}

// ------------------------------------------------------------------ the profile

/**
 * Every generated file, by its path under profile/: a pure function of the snapshot, the content, TECH and the
 * committed badges and hero logo. The snapshot goes through its JSON first, so nothing that is not stored can
 * reach the page.
 */
export function render(stats, content) {
  const s = JSON.parse(statsJson(stats));
  const languages = s.languages.map((l, i) => ({ ...l, colour: l.name === 'Other' ? OTHER : SERIES[i] }));
  const files = {
    'README.md': readme(s, content),
    'assets/hero.svg': heroArt(readFileSync(HERO_LOGO, 'utf8').trim()),
    'assets/divider.svg': dividerArt(),
    'assets/spacer.svg': spacerArt(),
    ...(languages.length ? { 'assets/languages.svg': languagesArt(languages) } : {}),
    ...Object.fromEntries(languages.map((l, i) => [`assets/swatch-${i}.svg`, swatchArt(l.colour)])),
    ...Object.fromEntries(WHAT_WE_DO.map((k, i) => [`assets/icon-${k}.svg`, iconArt(k, i + 1)])),
    ...Object.fromEntries(HOW_WE_WORK.map((k, i) => [`assets/icon-${k}.svg`, iconArt(k, i + 1)])),
    'assets/icon-bolt.svg': iconArt('bolt', 1, { accent: true }),
    ...(s.tech.length ? Object.fromEntries(Object.keys(GH).map((theme) => [`assets/tech-${theme}.svg`, techArt(s.tech, theme)])) : {}),
    'assets/stats.json': statsJson(s),
  };
  return files;
}

/**
 * The profile for `repos` (see compute): the snapshot dated against the previous stats.json, and every file.
 *
 * @param {{ repos: object[], contentText: string, previous: string | null, today: string }} input
 */
export function generate({ repos, contentText, previous, today }) {
  const content = loadContent(contentText);
  const stats = resolveDate(compute(repos), previous, today);
  return { stats, files: render(stats, content) };
}

/**
 * Writes `files` into `profileDir`: every generated file under assets/ is replaced (the badges stay), so a file a
 * run no longer makes (a swatch) disappears.
 */
export function writeProfile(profileDir, files) {
  const assets = join(profileDir, 'assets');
  mkdirSync(assets, { recursive: true });
  for (const entry of readdirSync(assets)) if (entry !== 'badges') rmSync(join(assets, entry), { recursive: true, force: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(profileDir, name), text);
}

// ------------------------------------------------------------------ main

/** Every repository of every organization counted, with the languages of each active first-party one. */
function collect() {
  const repos = [];
  const secret = [];
  for (const org of ORGS) {
    const listed = listRepos(org);
    secret.push(...secretRepos(listed));
    for (const repo of listed) {
      const firstParty = !repo.archived && !repo.fork && !PROFILE_REPOS.has(repo.name);
      repos.push({ org, ...repo, ...(firstParty ? { languages: ghJson(org, 'api', `repos/${org}/${repo.name}/languages`) } : {}) });
    }
  }
  return { repos, secret };
}

async function main(args) {
  const known = new Set(['--badges', '--logo', '--web']);
  const webArg = args.indexOf('--web');
  if (webArg >= 0 && !args[webArg + 1]) throw new Error('--web needs the path of the landing page');
  const unknown = args.filter((a, i) => !known.has(a) && i !== webArg + 1);
  if (unknown.length || (webArg >= 0 && !args.includes('--logo'))) throw new Error('usage: node scripts/profile.mjs [--badges] [--logo [--web <path>]]');

  if (args.includes('--logo')) {
    // The landing page's code runs only here, by hand; CI never passes --logo.
    const web = resolve(webArg >= 0 ? args[webArg + 1] : join(ROOT, '..', '..', 'Webs', 'StormSolutions-Web'));
    const { logoSvg } = await import(pathToFileURL(join(web, 'src', 'logo.mjs')).href);
    writeFileSync(HERO_LOGO, `${logoSvg({ id: 'hero-logo', animated: true })}\n`);
  }
  if (!existsSync(HERO_LOGO)) throw new Error('there is no hero logo: run with --logo');
  if (args.includes('--badges')) {
    // Drawn into a new folder that replaces the old one only when every badge succeeded.
    const fresh = `${BADGES}.new`;
    rmSync(fresh, { recursive: true, force: true });
    await writeBadges(fresh, LOGOS);
    rmSync(BADGES, { recursive: true, force: true });
    renameSync(fresh, BADGES);
  }
  for (const t of allTech()) if (!existsSync(join(BADGES, badgeFile(t.name)))) throw new Error(`there is no badge for ${t.name}: run with --badges`);

  const contentText = readFileSync(join(PROFILE, 'content.json'), 'utf8');
  const statsPath = join(PROFILE, 'assets', 'stats.json');
  const previous = existsSync(statsPath) ? readFileSync(statsPath, 'utf8') : null;
  const { repos, secret } = collect();
  const { stats, files } = generate({ repos, contentText, previous, today: new Date().toISOString().slice(0, 10) });

  const leaks = findLeaks({ ...files, 'content.json': contentText }, secret);
  if (leaks.length) {
    for (const leak of leaks) console.error(`leak: ${leak}`);
    throw new Error('not written: an output names a private repository');
  }
  // Only now are the old files replaced, so a failed run leaves the last good profile in place.
  writeProfile(PROFILE, files);
  console.log(`wrote README.md and ${Object.keys(files).length - 1} assets; snapshot ${stats.date}, ${stats.projects} projects, ${stats.tech.reduce((a, t) => a + t.items.length, 0)} technologies`);
}

// Run as a script (not imported by the tests); real paths, so a symlinked checkout still runs.
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) await main(process.argv.slice(2));
