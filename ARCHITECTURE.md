# Events Radar — architecture (cloud-native, no local Claude)

The radar runs entirely in the cloud. No device needs to be on, and no local
Claude session is required to maintain it.

## Pieces

| File | Role |
|---|---|
| `events.json` | **Single source of truth.** All events as structured data. |
| `index.html` | Shell only — head, styles, filter bar, empty `#radar` mount. |
| `app.js` | Renders the page from `events.json`; computes every stat, month count, badge and the "Updated" date. Keeps the Supabase attending-sync + `.ics` export. |
| `validate-events.mjs` | Dependency-free schema check. CI gate. |
| `scan/scan.mjs` | Weekly scan engine. Calls the Anthropic API (server-side web search) to propose new events; dedupes against `events.json`. |
| `.github/workflows/validate.yml` | Runs the validator on every PR + push to `main`. A malformed `events.json` can never reach the live site. |
| `.github/workflows/weekly-scan.yml` | Monday cron → runs the scan → opens a PR with proposed events. |
| `.github/workflows/auto-merge.yml` | Merges a PR when you add the `auto-publish` label. |

## Why this is durable + flexible

- **Data, not HTML.** Editing the radar is a clean write to `events.json`, never HTML surgery. The schema is extensible.
- **Everything computed.** "Events tracked", "Priority", geo split, month counts, "This week"/"New" badges and the "Updated" date all derive from the data. *The old "keep these in sync" checklist is gone.*
- **No static secret on a device.** Writes happen through a GitHub App (below) — short-lived, auto-rotating tokens, scoped to this one repo. Nothing to rotate by hand, nothing in any transcript.
- **Self-maintaining.** The scheduled scan proposes events without you triggering it. You only approve.
- **`main` always protected.** Changes land via PR; the validator must pass first.

## Credential model — the keystone

Do **not** put a Personal Access Token on a device or in a setup script. Instead,
install a **GitHub App** on `ocmarkl-lab/events-radar`:

1. GitHub → Settings → Developer settings → **GitHub Apps** → New.
2. Permissions (repo-scoped): **Contents: Read/write**, **Pull requests: Read/write**.
3. Install it on `events-radar` only.
4. Any Claude surface that holds the App connection (web, Claude Code, mobile)
   can now commit/open PRs — the credential lives server-side, mints ~1h
   installation tokens on demand, and is revocable in one click.

Inside Actions, no App is needed — the workflows use the built-in `GITHUB_TOKEN`,
which never leaves CI.

## Secrets

| Secret | Where | Used by |
|---|---|---|
| `ANTHROPIC_API_KEY` | Repo → Settings → Secrets → Actions | `weekly-scan.yml` |

That is the only secret. The Supabase anon key in `app.js` is public by design.

## Flows

**Publish an approved event (any surface):**
edit `events.json` → open PR → validator passes → merge (or `auto-publish` label) → GitHub Pages serves the update.

**Weekly auto-scan:**
Monday 06:00 UTC → `scan.mjs` searches the web for new origination-relevant events → dedupes → if any, opens a PR titled *"Radar: N new event(s) for review"* → you review on phone/browser, adjust scores, merge.

## Local checks

```bash
node validate-events.mjs events.json   # CI gate, run anytime
node scan/scan.mjs --dry-run           # exercises scan logic via scan/fixture.json (no API call)
```
