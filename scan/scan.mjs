#!/usr/bin/env node
/* Weekly radar scan — runs in GitHub Actions, calls the Anthropic API with
   server-side web search to propose new events, dedupes against the current
   events.json, and writes proposed.json. The workflow turns a non-empty
   proposed.json into a Pull Request for Oliver to approve. No local Claude.

   Env: ANTHROPIC_API_KEY (required unless --dry-run), MODEL (optional).
   Usage: node scan/scan.mjs            # live
          node scan/scan.mjs --dry-run  # uses scan/fixture.json, no API call
*/
import fs from 'fs';

const DRY = process.argv.includes('--dry-run');
const MODEL = process.env.MODEL || 'claude-sonnet-4-6';
const EVENTS = 'events.json';
const OUT = 'proposed.json';

const data = JSON.parse(fs.readFileSync(EVENTS, 'utf8'));
const existingNorm = new Set(data.events.map(e => norm(e.name)));
function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); }
const today = new Date().toISOString().slice(0, 10);

const SYSTEM = `You curate a deeptech/semiconductor M&A origination events radar for a Vienna-based advisory (Qube Advisors / Pava Partners).
INCLUDE events in the next 12 months that are useful for DEAL ORIGINATION: trade shows, investor tours/forums, demo days, industry/ecosystem conferences where founders, corporates, investors and acquirers gather.
SECTORS: semiconductors, photonics, quantum, power electronics, space, defense, robotics, broader deeptech.
GEO BIAS: DACH + Benelux first, then rest of Europe; US/Asia only if flagship (allowlist).
EXCLUDE: academic paper conferences, predatory/pay-to-present conferences (ICPOQE, GPOL, conferenceindex.org-style), and anything with low buyer/founder density.
SCORING: 3 = high origination value (must-attend / strong DACH-Benelux deal density); 2 = solid; 1 = watch/FYI.
Return ONLY a JSON array (no prose) of NEW events not already tracked, each:
{ "name","city","country" (2-letter EU code or "US"/"Asia"),"date_start":"YYYY-MM-DD","date_end":"YYYY-MM-DD","date_line":"human e.g. Mon 2 – Wed 4 Dec 2026","score":1|2|3,"segment":one of [semicon,photonics,quantum,space,defense,robotics,deeptech-other],"segment_label":"Display","types":[investor|trade-show|demo-day|conference-hybrid],"geo":one of [dach,eu,us,asia],"topics":["..."],"venue_sub":"venue · organiser","cost_line":"one-line why-it-matters","details":[{"dt":"Topics","dd":"..."},{"dt":"Why","dd":"..."},{"dt":"Link","dd":"<a href=\\"https://...\\">domain</a>"}] }`;

async function callAnthropic() {
  const names = data.events.map(e => e.name);
  const body = {
    model: MODEL,
    max_tokens: 8000,
    system: SYSTEM,
    tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 8 }],
    messages: [{
      role: 'user',
      content: `Today is ${today}. Already tracked (do NOT repeat): ${names.join('; ')}.
Find genuinely new, origination-relevant events in the next 12 months. Verify dates by searching. Return the JSON array only.`,
    }],
  };
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error('Anthropic API ' + r.status + ': ' + (await r.text()).slice(0, 400));
  const j = await r.json();
  return j.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
}

function extractJSON(text) {
  const a = text.indexOf('['), b = text.lastIndexOf(']');
  if (a === -1 || b === -1) throw new Error('no JSON array in model output');
  return JSON.parse(text.slice(a, b + 1));
}

(async () => {
  let proposed;
  try {
    const text = DRY ? fs.readFileSync('scan/fixture.json', 'utf8') : await callAnthropic();
    proposed = extractJSON(text);
  } catch (e) {
    console.error('scan failed: ' + e.message);
    process.exit(DRY ? 1 : 0); // live: fail soft so a flaky scan doesn't break CI
  }

  const fresh = [];
  for (const ev of proposed) {
    if (!ev || !ev.name || existingNorm.has(norm(ev.name))) continue;
    ev.id = norm(ev.name).slice(0, 48) + (ev.date_start ? '-' + ev.date_start.slice(0, 4) : '');
    ev.added = today;
    if (![1, 2, 3].includes(ev.score)) ev.score = 1;
    if (!Array.isArray(ev.details)) ev.details = [];
    fresh.push(ev);
    existingNorm.add(norm(ev.name));
  }

  fs.writeFileSync(OUT, JSON.stringify(fresh, null, 2));
  console.log(`proposed ${fresh.length} new event(s): ` + (fresh.map(e => e.name).join(' | ') || '(none)'));
})();
