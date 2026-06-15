# Events Radar — project notes

Data-driven single-page site. **`events.json` is the source of truth**; `index.html`
+ `app.js` render it. The live page is GitHub Pages from `main`. Full design in
`ARCHITECTURE.md`.

## Adding / editing events

Events live in `events.json` only. **Never hand-edit cards in `index.html`** — there
are none; `app.js` builds them from the data.

An event object:

```json
{
  "id": "unique-slug-2026",
  "name": "Display name",
  "city": "Munich", "country": "DE",
  "date_start": "2026-11-10", "date_end": "2026-11-13",
  "date_line": "Tue 10 – Fri 13 Nov 2026",
  "score": 3,
  "segment": "semicon", "segment_label": "Semicon",
  "types": ["trade-show"], "geo": "dach",
  "topics": ["semiconductors"],
  "venue_sub": "Messe München · organiser",
  "cost_line": "one-line why-it-matters",
  "badges": [{ "cls": "coloc", "text": "+ electronica" }],
  "added": "2026-06-15",
  "details": [
    { "dt": "Topics", "dd": "..." },
    { "dt": "Why", "dd": "..." },
    { "dt": "Link", "dd": "<a href=\"https://...\">domain</a>" }
  ]
}
```

Rules:
- `segment` ∈ semicon, photonics, quantum, space, defense, robotics, deeptech-other.
- `geo` ∈ dach, eu, us, asia. `types` ⊂ investor, trade-show, demo-day, conference-hybrid.
- `score` ∈ 1|2|3. `date_*` and `added` are `YYYY-MM-DD`.
- `venue_sub`, `cost_line`, and each `details.dd` may contain inline HTML (links, `<strong>`).
- Badges are **computed**: `New` (from `added`, ≤14 days) and `This week` (from dates).
  Only put *semantic* badges in `badges` (coloc, rename, addon, etc.).

**Do NOT manually update header stats, month counts, geo split, or the "Updated"
date** — all computed at render. That checklist is retired.

## Publishing (approval workflow)

Changing `main` changes the live site, so it goes through a PR:

1. Edit `events.json` on a branch.
2. Open a PR — `validate.yml` must pass.
3. Oliver approves → merge, **or** add the `auto-publish` label to merge automatically.

When Oliver approves an event in chat ("looks good", "ship it"), commit to a branch,
open the PR, and report the PR link. Merge only on his confirmation or the label.

## Weekly scan

`weekly-scan.yml` runs Mondays, calls the Anthropic API to propose new events, and
opens a PR. No local Claude involved. Requires the `ANTHROPIC_API_KEY` repo secret.

## Validate before any push

```bash
node validate-events.mjs events.json
```
