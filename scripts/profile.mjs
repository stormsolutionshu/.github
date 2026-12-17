#!/usr/bin/env node
/**
 * Draws the organization profile (profile/README.md and profile/assets/*.svg) in the design of the
 * StormSolutions landing page: navy board, chamfered "chip" frames with mounting holes, small chips with
 * pins for icons, PCB traces with current pulses, monospace silkscreen labels.
 *
 * GitHub strips CSS from READMEs, so every section is an SVG image. The logo comes from the landing
 * page's own code (src/logo.mjs); the colours, the circuit traces and the icons below are copied from
 * its site.css and page.mjs: keep them in step when the site changes.
 *
 * The numbers are read with the GitHub CLI (`gh`, signed in with read access to the private
 * repositories) and count first-party code only: forks, archived repositories and the `.github` and
 * `.github-private` profile repositories are left out. Never edit the SVGs or the README's stats block by hand.
 *
 *   node scripts/profile.mjs [--web <path to StormSolutions-Web>]
 *   (default: ../../Webs/StormSolutions-Web from this repository, as in ~/Projects/StormSolutions)
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'profile', 'assets');
const README = join(ROOT, 'profile', 'README.md');
const ORGS = ['stormsolutionshu', 'blockstormhu'];
const TOP_LANGUAGES = 5;
const WIDTH = 960;

const webArg = process.argv.indexOf('--web');
const WEB = resolve(webArg > 0 ? process.argv[webArg + 1] : join(ROOT, '..', '..', 'Webs', 'StormSolutions-Web'));
const { logoSvg } = await import(pathToFileURL(join(WEB, 'src', 'logo.mjs')).href);
const SITE = JSON.parse(readFileSync(join(WEB, 'src', 'site.config.json'), 'utf8'));
const TEXT = JSON.parse(readFileSync(join(WEB, 'src', 'i18n', 'en.json'), 'utf8'));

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
const SANS = "system-ui,-apple-system,'Segoe UI',Roboto,'Noto Sans','Helvetica Neue',Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";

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
  agents: '<rect x="4" y="5" width="16" height="12" rx="2"/><path d="m8 9 2.5 2L8 13M13 13h3M9 21h6M12 17v4"/>',
  web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z"/>',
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

/** Rough text width for laying out lines (the README renders with the reader's system fonts). */
function textWidth(text, size, mono = false) {
  if (mono) return text.length * size * 0.6;
  let w = 0;
  for (const ch of text) {
    if (' .,:;\'|!ilIjtf()[]'.includes(ch)) w += 0.3;
    else if ('mwMW@'.includes(ch)) w += 0.86;
    else if (/[A-Z]/.test(ch)) w += 0.66;
    else if (/[0-9]/.test(ch)) w += 0.57;
    else w += 0.53;
  }
  return w * size;
}

/** Greedy word wrap. */
function wrap(text, maxWidth, size) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Wraps an uppercase monospace label (with letter-spacing) into lines no wider than maxWidth. */
function wrapMono(text, maxWidth, size, spacing) {
  const width = (s) => s.length * (size * 0.6 + spacing);
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && width(next) > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Multi-line text; returns [markup, height used]. */
function textBlock(lines, { x, y, size, lineHeight = 1.55, fill = C.muted, anchor = 'start', weight = 400, family = SANS }) {
  const step = size * lineHeight;
  const spans = lines.map((l, i) => `<tspan x="${n(x)}" dy="${i === 0 ? 0 : n(step)}">${esc(l)}</tspan>`).join('');
  return [
    `<text x="${n(x)}" y="${n(y)}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${spans}</text>`,
    step * lines.length,
  ];
}

/** A rectangle with chamfered corners: the frame of every chip on the site. */
const chamfer = (x, y, w, h, cut) =>
  `M${n(x + cut)} ${n(y)}H${n(x + w - cut)}L${n(x + w)} ${n(y + cut)}V${n(y + h - cut)}L${n(x + w - cut)} ${n(y + h)}H${n(x + cut)}L${n(x)} ${n(y + h - cut)}V${n(y + cut)}Z`;

/** A chip frame with optional mounting holes in the corners (.chip.holes). */
function chip(x, y, w, h, { cut = 16, fill = C.surface, stroke = C.border, holes = true } = {}) {
  let out = `<path d="${chamfer(x + 0.5, y + 0.5, w - 1, h - 1, cut)}" fill="${fill}" stroke="${stroke}"/>`;
  if (holes) {
    const inset = cut * 0.5 + 4 + 3.5;
    for (const [hx, hy] of [[x + inset, y + inset], [x + w - inset, y + inset], [x + inset, y + h - inset], [x + w - inset, y + h - inset]]) {
      out += `<circle cx="${n(hx)}" cy="${n(hy)}" r="3.5" fill="${C.hole}"/>`;
    }
  }
  return out;
}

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
 * The site's animations (site.css), as far as an image can have them: the hero comes in once (text rises,
 * the chip powers on), the logo glows, current pulses run along the traces and the principles' current
 * flows along its line. The site's scroll reveal becomes the same rise, staggered, when the image loads
 * (an image gets no scroll position); hover effects are impossible in an image. Readers who ask for less
 * motion get none of it, with nothing left hidden.
 */
const EASE = 'cubic-bezier(.2,.7,.2,1)';
const STAGGER = 120;
const MOTION = `<style>
.rise{animation:rise 700ms ${EASE} backwards}
.power{transform-box:fill-box;transform-origin:center;animation:power-on 980ms ${EASE} ${STAGGER}ms backwards}
.glow{opacity:.55;animation:glow 3.2s ease-in-out infinite alternate}
.pulse{fill:none;stroke:${C.accent};stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:70 2000;stroke-dashoffset:70;animation:current 5s steps(150) infinite}
.pulse.d1{animation-delay:-1.65s}.pulse.d2{animation-delay:-3.3s}.pulse.slow{animation-duration:7s}
.logo-pulses path{fill:none;stroke:${C.accent};stroke-width:10;stroke-linecap:round;stroke-dasharray:70 2000;stroke-dashoffset:70;animation:current 5s steps(150) infinite}
.logo-pulses path:nth-child(2){animation-delay:-2.5s}.logo-pulses path:nth-child(3){animation-delay:-1.25s}.logo-pulses path:nth-child(4){animation-delay:-3.75s}
.flow{animation:flow 4.5s linear infinite}
@keyframes rise{from{opacity:0;transform:translateY(20px)}}
@keyframes power-on{from{opacity:0;transform:scale(.94)}}
@keyframes glow{from{opacity:.55}to{opacity:1}}
@keyframes current{from{stroke-dashoffset:70}to{stroke-dashoffset:-1000}}
@keyframes flow{0%{transform:translateX(0);opacity:0}10%,90%{opacity:1}100%{transform:translateX(var(--d));opacity:0}}
@media (prefers-reduced-motion:reduce){.rise,.power,.glow,.pulse,.logo-pulses path,.flow{animation:none}.flow{opacity:0}}
</style>`;

/** Wraps markup in a group that rises into place, `step` staggers after the first. */
const rise = (markup, step = 0) => `<g class="rise" style="animation-delay:${step * STAGGER}ms">${markup}</g>`;

/** Wraps a section into one SVG document with a title and description for screen readers. */
function svgDoc(height, title, desc, body, { motion = true } = {}) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${n(height)}" viewBox="0 0 ${WIDTH} ${n(height)}" role="img" aria-labelledby="t d">\n` +
    `<title id="t">${esc(title)}</title>\n<desc id="d">${esc(desc)}</desc>\n` +
    `<defs>${TILE}</defs>${motion ? MOTION : ''}\n${body}\n</svg>\n`
  );
}

/** The board every section sits on: a navy chip frame with the site's background pattern. */
function board(height, inner = '') {
  return (
    `<path d="${chamfer(0.5, 0.5, WIDTH - 1, height - 1, 20)}" fill="${C.bg}" stroke="${C.border}"/>` +
    `<path d="${chamfer(0.5, 0.5, WIDTH - 1, height - 1, 20)}" fill="url(#tile)"/>` +
    inner
  );
}

/** Section heading as on the site: title, muted intro. Returns [markup, y below]. */
function heading(title, intro, y = 64) {
  let out = `<text x="48" y="${y}" font-family="${SANS}" font-size="30" font-weight="750" letter-spacing="-0.3" fill="${C.text}">${esc(title)}</text>`;
  if (!intro) return [rise(out), y + 30];
  const [t] = textBlock([intro], { x: 48, y: y + 34, size: 16 });
  out += t;
  return [rise(out), y + 60];
}

// ------------------------------------------------------------------ data

function gh(...args) {
  return execFileSync('gh', args, { encoding: 'utf8', timeout: 60_000 });
}

function collect() {
  const firstParty = [];
  const forks = [];
  for (const org of ORGS) {
    const repos = JSON.parse(gh('repo', 'list', org, '--limit', '500', '--json', 'name,isFork,isArchived,visibility'));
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
    ['Panel extensions', (r) => r.startsWith('calagopus-')],
    ['Discord bots', (r) => r.startsWith('dc-')],
    ['Infrastructure', (r) => r.startsWith('infra-')],
  ];
  const kinds = Object.fromEntries(KINDS.map(([label]) => [label, 0]));
  const languages = new Map();
  let withoutCode = 0;
  for (const [org, name] of firstParty) {
    const kind = KINDS.find(([, match]) => match(name));
    if (kind) kinds[kind[0]] += 1;
    const repoLanguages = JSON.parse(gh('api', `repos/${org}/${name}/languages`));
    if (Object.keys(repoLanguages).length === 0) withoutCode += 1;
    for (const [language, size] of Object.entries(repoLanguages)) languages.set(language, (languages.get(language) ?? 0) + size);
  }
  const total = [...languages.values()].reduce((a, b) => a + b, 0);
  const ranked = [...languages.entries()].sort((a, b) => b[1] - a[1]);
  const shares = ranked.slice(0, TOP_LANGUAGES).map(([name, bytes]) => ({ name, bytes }));
  const rest = ranked.slice(TOP_LANGUAGES);
  if (rest.length) shares.push({ name: 'Other', bytes: rest.reduce((a, [, b]) => a + b, 0), includes: rest.map(([name]) => name) });
  for (const share of shares) share.percent = Math.round((1000 * share.bytes) / total) / 10;
  return {
    date: new Date().toISOString().slice(0, 10),
    projects: firstParty.length,
    kinds,
    forks: forks.sort(),
    languages: shares,
    language_count: languages.size,
    // Only the count: the names of private repositories stay out of this public repository.
    without_code: withoutCode,
  };
}

// ------------------------------------------------------------------ sections

function hero() {
  const H = 400;
  // Logo 200px, centred on (735, 200); the circuit box is twice its size around it.
  const L = 200;
  const lx = 735 - L / 2;
  const ly = H / 2 - L / 2;
  const box = `translate(${n(lx - L / 2)} ${n(ly - L / 2)}) scale(${n((2 * L) / 1000)})`;
  const traces = CIRCUIT_TRACES.map((d) => `<path d="${d}"/>`).join('');
  const pulses = CIRCUIT_TRACES.map((d, i) => `<path class="pulse${i % 3 === 1 ? ' d1' : i % 3 === 2 ? ' d2' : ''}${i % 4 === 3 ? ' slow' : ''}" d="${d}" pathLength="1000" stroke-width="5"/>`).join('');
  const pads = CIRCUIT_PADS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('');
  const vias = CIRCUIT_VIAS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="${C.traceDim}" stroke-width="4"/>`).join('');
  const circuit =
    `<g clip-path="url(#board)"><g transform="${box}">` +
    `<g fill="none" stroke="${C.traceDim}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${traces}</g>` +
    `<g>${pulses}</g><g fill="${C.traceDim}">${pads}</g>${vias}</g></g>`;
  const halo = `<radialGradient id="halo"><stop offset="0" stop-color="${C.accent}" stop-opacity="0.22"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></radialGradient>`;
  const logo = logoSvg({ id: 'hero-logo', animated: true }).replace('<svg ', `<svg x="${lx}" y="${ly}" width="${L}" height="${L}" `);

  const brand =
    logoSvg({ id: 'brand-logo' }).replace('<svg ', `<svg x="48" y="34" width="30" height="30" `) +
    `<text x="88" y="56" font-family="${SANS}" font-size="18" font-weight="700" fill="${C.text}">Storm<tspan fill="${C.accent}">Solutions</tspan></text>`;
  const h = TEXT.hero;
  const title =
    `<text x="48" y="150" font-family="${SANS}" font-size="42" font-weight="750" letter-spacing="-0.4" fill="${C.text}">` +
    `<tspan x="48">We design it, build it</tspan><tspan x="48" dy="50">and <tspan fill="${C.accent}">keep it running</tspan>.</tspan></text>`;
  const [lead] = textBlock(wrap(h.lead, 470, 16), { x: 48, y: 244, size: 16, lineHeight: 1.6 });

  const body =
    `<defs><clipPath id="board"><path d="${chamfer(1, 1, WIDTH - 2, H - 2, 20)}"/></clipPath>${halo}</defs>` +
    board(H) +
    `<g class="power">${circuit}<circle class="glow" cx="735" cy="${H / 2}" r="190" fill="url(#halo)"/>${logo}</g>` +
    rise(brand + title) +
    rise(lead, 1);
  return svgDoc(H, 'StormSolutions: we design it, build it and keep it running.', h.lead, body);
}

function services() {
  const s = TEXT.services;
  const items = [
    ['operations', s.items.operations],
    ['development', s.items.development],
    ['infrastructure', s.items.infrastructure],
    ['openSource', s.items.openSource],
  ];
  const [head, top] = heading(s.title, s.intro);
  const gap = 16;
  const w = (WIDTH - 96 - gap * 3) / 4;
  const bodies = items.map(([, it]) => wrap(it.text, w - 52, 14));
  const titles = items.map(([, it]) => wrap(it.title, w - 48, 16));
  const maxLines = Math.max(...bodies.map((b) => b.length));
  const maxTitle = Math.max(...titles.map((t) => t.length));
  const h = 24 + 56 + 22 + maxTitle * 21 + 8 + maxLines * 22 + 30;
  const y = top + 28;
  let cards = '';
  items.forEach(([icon], i) => {
    const x = 48 + i * (w + gap);
    let card = chip(x, y, w, h);
    card += miniChip(x + 20 + 22 + 6, y + 30 + 22, icon);
    card += `<text x="${n(x + w - 26)}" y="${n(y + 34)}" text-anchor="end" font-family="${MONO}" font-size="12" letter-spacing="1.6" fill="${C.trace}">0${i + 1}</text>`;
    const [t, th] = textBlock(titles[i], { x: x + 20, y: y + 112, size: 16, lineHeight: 1.3, fill: C.text, weight: 650 });
    const [b] = textBlock(bodies[i], { x: x + 20, y: y + 112 + th + 6, size: 14, lineHeight: 1.55 });
    card += t + b;
    cards += rise(card, i + 1);
  });
  const H = y + h + 48;
  const desc = items.map(([, it]) => `${it.title}: ${it.text}`).join(' ');
  return svgDoc(H, s.title, `${s.intro} ${desc}`, board(H, head + cards));
}

function technologies() {
  const t = TEXT.technologies;
  const [head, top] = heading(t.title, t.intro);
  const labelW = 200;
  const tagH = 28;
  const gap = 8;
  const right = WIDTH - 48;
  let y = top + 24;
  let rows = `<path d="M48 ${y}H${right}" stroke="${C.border}"/>`;
  let row = 0;
  for (const group of SITE.technologies) {
    const label = t.groups[group.id].toUpperCase();
    let x = 48 + labelW;
    let rowY = y + 14;
    let tags = '';
    for (const item of group.items) {
      const w = Math.max(66, textWidth(item, 13, true) + 22);
      if (x + w > right) {
        x = 48 + labelW;
        rowY += tagH + gap;
      }
      tags += `<path d="${chamfer(x + 0.5, rowY + 0.5, w - 1, tagH - 1, 6)}" fill="${C.bgAlt}" stroke="${C.borderStrong}"/>`;
      tags += `<text x="${n(x + w / 2)}" y="${n(rowY + 18.5)}" text-anchor="middle" font-family="${MONO}" font-size="13" fill="${C.text}">${esc(item)}</text>`;
      x += w + gap;
    }
    const rowH = rowY + tagH + 14 - y;
    const [labelText] = textBlock(wrapMono(label, labelW - 20, 12, 1.5), { x: 48, y: y + 32, size: 12, lineHeight: 1.35, family: MONO });
    y += rowH;
    rows += rise(labelText.replace('<text ', '<text letter-spacing="1.5" ') + tags + `<path d="M48 ${n(y)}H${right}" stroke="${C.border}"/>`, ++row);
  }
  const H = y + 48;
  const desc = SITE.technologies.map((g) => `${t.groups[g.id]}: ${g.items.join(', ')}.`).join(' ');
  return svgDoc(H, t.title, `${t.intro} ${desc}`, board(H, head + rows));
}

function approach() {
  const a = TEXT.approach;
  const items = [
    ['secure', a.items.secure],
    ['automated', a.items.automated],
    ['lasting', a.items.lasting],
  ];
  const [head, top] = heading(a.title);
  const colW = (WIDTH - 96) / 3;
  const cy = top + 60;
  const centres = items.map((_, i) => 48 + colW * i + colW / 2);
  // The trace that links the three chips and the current flowing along it (.principles::after): a bright
  // segment 18% of the trace long, moved from its start to its end and faded in and out.
  const x0 = centres[0] + 30;
  const len = centres[2] - 30 - x0;
  const seg = len * 0.18;
  let out =
    `<linearGradient id="current"><stop offset="0" stop-color="${C.accent}" stop-opacity="0"/><stop offset=".5" stop-color="${C.accent}"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></linearGradient>` +
    `<path d="M${n(x0)} ${cy}H${n(x0 + len)}" stroke="${C.traceDim}" stroke-width="2"/>` +
    `<rect class="flow" style="--d:${n(len - seg)}px" x="${n(x0)}" y="${cy - 1.5}" width="${n(seg)}" height="3" fill="url(#current)"/>`;
  let maxH = 0;
  items.forEach(([icon, it], i) => {
    const cx = centres[i];
    const [title] = textBlock([it.title], { x: cx, y: cy + 62, size: 16, fill: C.text, weight: 650, anchor: 'middle' });
    const [text, th] = textBlock(wrap(it.text, colW - 40, 14), { x: cx, y: cy + 88, size: 14, anchor: 'middle' });
    out += rise(miniChip(cx, cy, icon) + title + text, i + 1);
    maxH = Math.max(maxH, 88 + th);
  });
  const H = cy + maxH + 40;
  const desc = items.map(([, it]) => `${it.title}: ${it.text}`).join(' ');
  return svgDoc(H, a.title, desc, board(H, head + out));
}

function projects() {
  const p = TEXT.projects;
  const [head, top] = heading(p.title, p.intro);
  const cards = [
    ['bolt', 'BlockStorm', p.blockstorm.text],
    ['agents', 'Dispatch', 'A platform for coding agents: each agent session runs in its own rootless container, started and followed from the browser.'],
    ['web', 'StormSolutions Web', 'Our landing page: a static, bilingual site served by a zero-dependency Node.js server in one locked-down container, with no browser JavaScript.'],
  ];
  let y = top + 28;
  let out = '';
  const w = WIDTH - 96;
  cards.forEach(([icon, name, text], i) => {
    const lines = wrap(text, w - 140, 15);
    const h = Math.max(112, 52 + lines.length * 23 + 18);
    const [b] = textBlock(lines, { x: 48 + 104, y: y + 70, size: 15 });
    out += rise(
      chip(48, y, w, h) +
        miniChip(48 + 56, y + h / 2, icon, { accent: i === 0 }) +
        `<text x="${48 + 104}" y="${n(y + 44)}" font-family="${SANS}" font-size="19" font-weight="700" fill="${C.text}">${esc(name)}</text>` +
        b,
      i + 1,
    );
    y += h + 16;
  });
  const H = y + 32;
  const desc = cards.map(([, name, text]) => `${name}: ${text}`).join(' ');
  return svgDoc(H, p.title, `${p.intro} ${desc}`, board(H, head + out));
}

function stats(data) {
  const biggest = Object.entries(data.kinds).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const tiles = [['Projects', data.projects], ...biggest, ['Languages', data.language_count], ['Public forks', data.forks.length]];
  const [head, top] = heading('By the numbers', `A snapshot of the code we write and run, ${data.date}.`);
  const gap = 12;
  const tw = (WIDTH - 96 - gap * (tiles.length - 1)) / tiles.length;
  const ty = top + 24;
  let out = '';
  tiles.forEach(([label, value], i) => {
    const x = 48 + i * (tw + gap);
    const [labelText] = textBlock(wrapMono(label.toUpperCase(), tw - 30, 11.5, 1.1), { x: x + 16, y: ty + 70, size: 11.5, lineHeight: 1.35, fill: C.trace, family: MONO });
    out += rise(
      chip(x, ty, tw, 104, { cut: 12 }) +
        `<text x="${n(x + 18)}" y="${n(ty + 48)}" font-family="${SANS}" font-size="32" font-weight="750" fill="${C.text}">${value}</text>` +
        labelText.replace('<text ', '<text letter-spacing="1.1" '),
      i + 1,
    );
  });

  // Language share: a 100% stacked bar with 2px surface gaps, rounded only at the two ends.
  const by = ty + 104 + 52;
  let share = `<text x="48" y="${by - 14}" font-family="${MONO}" font-size="12" letter-spacing="1.5" fill="${C.muted}">FIRST-PARTY CODE BY LANGUAGE</text>`;
  const bw = WIDTH - 96;
  const total = data.languages.reduce((a, s) => a + s.bytes, 0);
  let x = 48;
  let segs = '';
  data.languages.forEach((s, i) => {
    s.colour = s.name === 'Other' ? OTHER : SERIES[i];
    const w = (bw * s.bytes) / total;
    segs += `<rect x="${n(x)}" y="${by}" width="${n(Math.max(w - 2, 1))}" height="12" fill="${s.colour}"/>`;
    x += w;
  });
  share += `<clipPath id="bar"><rect x="48" y="${by}" width="${bw}" height="12" rx="4"/></clipPath><g clip-path="url(#bar)">${segs}</g>`;
  let lx = 48;
  const ly = by + 42;
  for (const s of data.languages) {
    const label = `${s.name} ${s.percent.toFixed(1)}%`;
    share += `<rect x="${n(lx)}" y="${ly - 10}" width="10" height="10" rx="2" fill="${s.colour}"/>`;
    share += `<text x="${n(lx + 16)}" y="${ly}" font-family="${SANS}" font-size="14" fill="${C.text}">${esc(s.name)} <tspan fill="${C.muted}">${s.percent.toFixed(1)}%</tspan></text>`;
    lx += 16 + textWidth(label, 14) + 26;
  }
  let note = `Language bytes from GitHub across ${data.projects - data.without_code} first-party repositories, forks and archives excluded`;
  if (data.without_code) note += ` (${data.without_code} more ${data.without_code === 1 ? 'has' : 'have'} no language data yet)`;
  const [noteText, noteH] = textBlock(wrap(`${note}.`, WIDTH - 120, 12.5), { x: 48, y: ly + 36, size: 12.5, lineHeight: 1.5 });
  out += rise(share + noteText, tiles.length + 1);
  const H = ly + 36 + noteH + 28;
  const shares = data.languages.map((s) => `${s.name} ${s.percent.toFixed(1)}%`).join(', ');
  const tilesText = tiles.map(([k, v]) => `${v} ${k.startsWith('Minecraft') ? k : k.toLowerCase()}`).join(', ');
  return [svgDoc(H, `StormSolutions by the numbers, ${data.date}`, `${tilesText}. First-party code by language: ${shares}.`, board(H, head + out)), tilesText, shares];
}

/**
 * The links under the projects panel, drawn like the site's project button (.btn.chip with an arrow).
 * GitHub links only whole images, so each button is its own image inside a link in the README.
 */
const BUTTONS = [
  ['button-blockstorm.svg', 'Visit blockstorm.hu', true],
  ['button-github.svg', 'BlockStorm on GitHub', false],
  ['button-forks.svg', 'Our open-source forks', false],
];

function button(label, primary) {
  const H = 44;
  // Bold text runs about 8% wider than textWidth's estimate; then the arrow and the padding.
  const W = Math.round(textWidth(label, 14) * 1.08 + 18 + 14 + 16 + 18);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">` +
    `<path d="${chamfer(0.5, 0.5, W - 1, H - 1, 10)}" fill="${C.bg}" stroke="${primary ? C.accent : C.borderStrong}"/>` +
    `<text x="18" y="27.5" font-family="${SANS}" font-size="14" font-weight="700" fill="${C.text}">${esc(label)}</text>` +
    `<svg x="${W - 34}" y="14" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${C.accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS.external}</svg>` +
    '</svg>\n'
  );
}

// ------------------------------------------------------------------ README

function statsBlock(data, tilesText, shares) {
  return `<img src="assets/stats.svg" width="100%" alt="${esc(`StormSolutions by the numbers: ${tilesText}. First-party code by language: ${shares}.`)}">`;
}

function updateReadme(block) {
  const start = '<!-- stats:start (written by scripts/profile.mjs) -->';
  const end = '<!-- stats:end -->';
  const text = readFileSync(README, 'utf8');
  const [head, rest] = text.split(start);
  if (rest === undefined) throw new Error(`README has no "${start}" marker`);
  const tail = rest.split(end)[1];
  writeFileSync(README, `${head}${start}\n${block}\n${end}${tail}`);
}

const data = collect();
mkdirSync(ASSETS, { recursive: true });
const [statsSvg, tilesText, shares] = stats(data);
const files = {
  'hero.svg': hero(),
  'stats.svg': statsSvg,
  'what-we-do.svg': services(),
  'technologies.svg': technologies(),
  'how-we-work.svg': approach(),
  'projects.svg': projects(),
  ...Object.fromEntries(BUTTONS.map(([file, label, primary]) => [file, button(label, primary)])),
};
for (const [name, svg] of Object.entries(files)) writeFileSync(join(ASSETS, name), svg);
writeFileSync(join(ASSETS, 'stats.json'), `${JSON.stringify(data, null, 2)}\n`);
updateReadme(statsBlock(data, tilesText, shares));
console.log(`wrote ${Object.keys(files).join(', ')} and stats.json; ${data.projects} projects`);
