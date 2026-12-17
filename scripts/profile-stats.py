#!/usr/bin/env python3
"""Regenerates the stats card of the organization profile (profile/assets/stats-{light,dark}.svg).

Reads the repositories of the StormSolutions and BlockStorm organizations with the GitHub CLI (`gh`, signed in with
read access to the private repositories) and counts only first-party code: forks, archived repositories and the
`.github` profile repositories are left out. Every number on the card comes from this script; never edit the SVGs
by hand.

    python3 scripts/profile-stats.py   # writes the SVGs, profile/assets/stats.json and the README's stats block
"""

from __future__ import annotations

import datetime
import json
import pathlib
import subprocess
from html import escape

ORGS = ("stormsolutionshu", "blockstormhu")
ROOT = pathlib.Path(__file__).resolve().parent.parent
ASSETS = ROOT / "profile" / "assets"
TOP_LANGUAGES = 5  # the rest folds into "Other" (categorical colours never cycle)

# Which kind of project a repository is, by its name. First match wins.
KINDS = (
    ("Minecraft plugins", lambda n: n.startswith("mc-") or n.startswith("Storm")),
    ("Web apps", lambda n: n.startswith("web-")),
    ("Panel extensions", lambda n: n.startswith("calagopus-")),
    ("Discord bots", lambda n: n.startswith("dc-")),
    ("Infrastructure", lambda n: n.startswith("infra-")),
)

# Validated with the dataviz skill's validate_palette.js: slots 1-5 of its reference categorical palette,
# light on #ffffff, dark on #0d1626 (all checks pass; the light contrast warning is relieved by the labels).
THEMES = {
    "light": {
        "surface": "#ffffff", "frame": "#c9d6e6", "accent": "#0e98b2", "text": "#0d1626", "muted": "#51627a",
        "track": "#eef2f7", "other": "#8b98aa",
        "series": ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"],
    },
    "dark": {
        "surface": "#0d1626", "frame": "#233a5c", "accent": "#19e3f2", "text": "#e8f1fa", "muted": "#a9bbd0",
        "track": "#13213a", "other": "#5f7089",
        "series": ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b"],
    },
}


def gh(*args: str) -> str:
    return subprocess.run(["gh", *args], check=True, capture_output=True, text=True, timeout=60).stdout


def collect() -> dict:
    first_party, forks = [], []
    for org in ORGS:
        repos = json.loads(gh("repo", "list", org, "--limit", "500", "--json", "name,isFork,isArchived,visibility"))
        for repo in repos:
            if repo["isArchived"] or repo["name"] == ".github":
                continue
            if repo["isFork"]:
                if repo["visibility"] == "PUBLIC":
                    forks.append(f"{org}/{repo['name']}")
                continue
            first_party.append((org, repo["name"]))

    kinds = {label: 0 for label, _ in KINDS}
    languages: dict[str, int] = {}
    without_code = []
    for org, name in first_party:
        for label, match in KINDS:
            if match(name):
                kinds[label] += 1
                break
        repo_languages = json.loads(gh("api", f"repos/{org}/{name}/languages"))
        if not repo_languages:
            without_code.append(f"{org}/{name}")
        for language, size in repo_languages.items():
            languages[language] = languages.get(language, 0) + size

    total = sum(languages.values())
    ranked = sorted(languages.items(), key=lambda item: item[1], reverse=True)
    shares = [{"name": name, "bytes": size} for name, size in ranked[:TOP_LANGUAGES]]
    rest = sum(size for _, size in ranked[TOP_LANGUAGES:])
    if rest:
        shares.append({"name": "Other", "bytes": rest, "includes": [name for name, _ in ranked[TOP_LANGUAGES:]]})
    for share in shares:
        share["percent"] = round(100 * share["bytes"] / total, 1)

    return {
        "date": datetime.date.today().isoformat(),
        "projects": len(first_party),
        "kinds": kinds,
        "forks": sorted(forks),
        "languages": shares,
        "language_count": len(languages),
        # Only the count: the names of private repositories stay out of this public repository.
        "without_code": len(without_code),
    }


def chamfer(x: float, y: float, w: float, h: float, cut: float) -> str:
    """A rectangle with cut corners: the chip frame of the StormSolutions logo."""
    return (f"M{x + cut},{y} H{x + w - cut} L{x + w},{y + cut} V{y + h - cut} L{x + w - cut},{y + h} "
            f"H{x + cut} L{x},{y + h - cut} V{y + cut} Z")


def render(stats: dict, theme: dict) -> str:
    width, height, pad = 880, 300, 32
    font = "system-ui,-apple-system,'Segoe UI',Roboto,'Noto Sans',Helvetica,Arial,sans-serif"
    mono = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace"
    biggest = sorted(stats["kinds"].items(), key=lambda item: item[1], reverse=True)[:3]
    tiles = [("Projects", stats["projects"]), *biggest, ("Languages", stats["language_count"]),
             ("Public forks", len(stats["forks"]))]

    parts = [
        f'<path d="{chamfer(1, 1, width - 2, height - 2, 18)}" fill="{theme["surface"]}" stroke="{theme["frame"]}" stroke-width="1.5"/>',
        f'<text x="{pad}" y="{pad + 8}" font-family="{mono}" font-size="12" letter-spacing="1.6" fill="{theme["accent"]}">STORMSOLUTIONS · BY THE NUMBERS</text>',
        f'<text x="{width - pad}" y="{pad + 8}" text-anchor="end" font-family="{mono}" font-size="12" fill="{theme["muted"]}">snapshot {stats["date"]}</text>',
    ]

    # Stat tiles: one hero number each, no chart needed.
    gap, top = 12, pad + 28
    tile_w = (width - 2 * pad - gap * (len(tiles) - 1)) / len(tiles)
    for i, (label, value) in enumerate(tiles):
        x = pad + i * (tile_w + gap)
        parts.append(f'<path d="{chamfer(x, top, tile_w, 84, 8)}" fill="{theme["track"]}"/>')
        parts.append(f'<text x="{x + 16}" y="{top + 46}" font-family="{font}" font-size="32" font-weight="700" fill="{theme["text"]}">{value}</text>')
        parts.append(f'<text x="{x + 16}" y="{top + 68}" font-family="{font}" font-size="13" fill="{theme["muted"]}">{escape(label)}</text>')

    # Language share: a 100% stacked bar with 2px surface gaps, rounded only at the two ends.
    bar_top = top + 84 + 40
    parts.append(f'<text x="{pad}" y="{bar_top - 12}" font-family="{font}" font-size="14" font-weight="600" fill="{theme["text"]}">First-party code by language</text>')
    bar_w, bar_h, seam = width - 2 * pad, 12, 2
    colours = theme["series"] + [theme["other"]]
    clip = f'<clipPath id="bar"><rect x="{pad}" y="{bar_top}" width="{bar_w}" height="{bar_h}" rx="4"/></clipPath>'
    x = pad
    segments = []
    for i, share in enumerate(stats["languages"]):
        colour = theme["other"] if share["name"] == "Other" else colours[i]
        w = bar_w * share["bytes"] / sum(s["bytes"] for s in stats["languages"])
        segments.append(f'<rect x="{x:.2f}" y="{bar_top}" width="{max(w - seam, 1):.2f}" height="{bar_h}" fill="{colour}"/>')
        share["colour"] = colour
        x += w
    parts.append(f'<g clip-path="url(#bar)">{"".join(segments)}</g>')

    # Legend: swatch, name and percentage in text ink, so identity never rests on colour alone.
    lx, ly = pad, bar_top + bar_h + 30
    for share in stats["languages"]:
        label = f'{share["name"]} {share["percent"]:.1f}%'
        parts.append(f'<rect x="{lx}" y="{ly - 10}" width="10" height="10" rx="2" fill="{share["colour"]}"/>')
        parts.append(f'<text x="{lx + 16}" y="{ly}" font-family="{font}" font-size="13" fill="{theme["text"]}">{escape(share["name"])} <tspan fill="{theme["muted"]}">{share["percent"]:.1f}%</tspan></text>')
        lx += 16 + 7.4 * len(label) + 26

    note = (f'GitHub language bytes of {stats["projects"] - stats["without_code"]} first-party repositories '
            "(forks and archived ones excluded)")
    if stats["without_code"]:
        note += f'; {stats["without_code"]} with no language data on their default branch yet are not counted'
    note += "."
    parts.append(f'<text x="{pad}" y="{height - pad + 6}" font-family="{font}" font-size="11" fill="{theme["muted"]}">{escape(note)}</text>')

    summary = ", ".join(f'{s["name"]} {s["percent"]:.1f}%' for s in stats["languages"])
    tiles_text = ", ".join(f"{v} {k.lower()}" for k, v in tiles)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" '
        f'role="img" aria-labelledby="t d">\n'
        f'<title id="t">StormSolutions by the numbers, {stats["date"]}</title>\n'
        f'<desc id="d">{escape(tiles_text)}. First-party code by language: {escape(summary)}.</desc>\n'
        f'<defs>{clip}</defs>\n' + "\n".join(parts) + "\n</svg>\n"
    )


def readme_block(stats: dict) -> str:
    kinds = sorted(stats["kinds"].items(), key=lambda item: item[1], reverse=True)[:3]
    shares = ", ".join(f'{s["name"]} {s["percent"]:.1f}%' for s in stats["languages"])
    alt = (f'StormSolutions by the numbers: {stats["projects"]} projects, including '
           + ", ".join(f"{v} {k if k.startswith('Minecraft') else k.lower()}" for k, v in kinds)
           + f', written in {stats["language_count"]} languages, plus {len(stats["forks"])} public forks. '
           f"First-party code by language: {shares}.")
    rows = []
    for share in stats["languages"]:
        name = share["name"]
        if name == "Other":
            name = f'Other ({", ".join(share["includes"])})'
        rows.append(f'| {name} | {share["percent"]:.1f}% |')
    return "\n".join([
        "<picture>",
        '  <source media="(prefers-color-scheme: dark)" srcset="assets/stats-dark.svg">',
        f'  <img src="assets/stats-light.svg" width="100%" alt="{escape(alt)}">',
        "</picture>",
        "",
        "<details>",
        "<summary>The numbers as a table</summary>",
        "",
        "| Language | Share of first-party code |",
        "|---|---:|",
        *rows,
        "",
        "GitHub language bytes of the first-party repositories in this organization and in BlockStormHU, on "
        f'{stats["date"]}. Forks and archived repositories are excluded. Regenerate with '
        "`python3 scripts/profile-stats.py`.",
        "",
        "</details>",
    ])


def update_readme(stats: dict) -> None:
    readme = ROOT / "profile" / "README.md"
    text = readme.read_text(encoding="utf-8")
    start = "<!-- stats:start (written by scripts/profile-stats.py) -->"
    end = "<!-- stats:end -->"
    head, rest = text.split(start, 1)
    _, tail = rest.split(end, 1)
    readme.write_text(f"{head}{start}\n{readme_block(stats)}\n{end}{tail}", encoding="utf-8")


def main() -> None:
    stats = collect()
    ASSETS.mkdir(parents=True, exist_ok=True)
    for mode, theme in THEMES.items():
        (ASSETS / f"stats-{mode}.svg").write_text(render(json.loads(json.dumps(stats)), theme), encoding="utf-8")
    (ASSETS / "stats.json").write_text(json.dumps(stats, indent=2) + "\n", encoding="utf-8")
    update_readme(stats)
    print(json.dumps(stats, indent=2))


if __name__ == "__main__":
    main()
