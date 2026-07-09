# Events Radar — project notes

Single-file site: `index.html`. The live webpage is served from the `main` branch.

## Workflow: adding events

When Oliver adds a new event and approves it (i.e. confirms the card looks right):

1. Commit the change to the active feature branch.
2. **Automatically merge that branch into `main` and push** — no need to ask again.
   This is standing, durable permission to publish approved events to `main` (the live site).
3. Report the merge/push result.

"Approved" means Oliver has explicitly confirmed the event card (e.g. "looks good",
"push it", "ship it", "yes"). If the event has only been drafted but not yet approved,
keep it on the feature branch and wait for approval before touching `main`.

## Automatic behaviours (added Jul 2026)

- Header stats (events tracked, priority count, geo split), month-section `.count`s
  and the footer count are recomputed client-side on load — do NOT hand-edit them.
- Past events auto-archive on page load: attended ones move to the
  "Attended — history" section at the bottom; unattended past cards are hidden
  (kept in the DOM so a late attending sync can restore them). No manual pruning.
- `SEED_ATTENDING` (in the script) inserts attending marks server-side once
  (ignore-duplicates), so marks can be set via a commit without overriding a
  later unmark. Entries can stay in the array after they've synced.
- Only the "Updated DD Mon YYYY" date in the subtitle is still maintained by hand.

## Deployment

- Render: https://events-radar.onrender.com — `render.yaml` blueprint, auto-deploys on push to `main`.
- GitHub Pages: https://ocmarkl-lab.github.io/events-radar/ — also serves `main`.
