#!/usr/bin/env node
/* Dependency-free validator for events.json — runs in CI on every PR.
   Exits non-zero with a clear message if the data is malformed, so a bad
   commit can never reach the live `main` branch. */
import fs from 'fs';

const SEGMENTS = ['semicon','photonics','quantum','space','defense','robotics','deeptech-other'];
const GEOS = ['dach','eu','us','asia'];
const TYPES = ['investor','trade-show','demo-day','conference-hybrid'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const path = process.argv[2] || 'events.json';
let raw, data;
try { raw = fs.readFileSync(path, 'utf8'); } catch (e) { fail('cannot read ' + path); }
try { data = JSON.parse(raw); } catch (e) { fail('invalid JSON: ' + e.message); }

const errs = [];
function err(msg) { errs.push(msg); }
function fail(msg) { console.error('✗ ' + msg); process.exit(1); }

if (!data || typeof data !== 'object') fail('root must be an object');
if (!Array.isArray(data.events)) fail('events must be an array');

const ids = new Set();
data.events.forEach((e, i) => {
  const at = 'events[' + i + ']' + (e && e.name ? ' (' + e.name + ')' : '');
  if (!e || typeof e !== 'object') return err(at + ': not an object');
  for (const f of ['id','name','city','date_line','segment','geo'])
    if (!e[f]) err(at + ': missing "' + f + '"');
  if (e.id) { if (ids.has(e.id)) err(at + ': duplicate id "' + e.id + '"'); ids.add(e.id); }
  if (![1,2,3].includes(e.score)) err(at + ': score must be 1|2|3, got ' + JSON.stringify(e.score));
  if (e.segment && !SEGMENTS.includes(e.segment)) err(at + ': unknown segment "' + e.segment + '"');
  if (e.geo && !GEOS.includes(e.geo)) err(at + ': unknown geo "' + e.geo + '"');
  (e.types || []).forEach(t => { if (!TYPES.includes(t)) err(at + ': unknown type "' + t + '"'); });
  ['date_start','date_end','added'].forEach(f => {
    if (e[f] != null && !ISO.test(e[f])) err(at + ': "' + f + '" must be YYYY-MM-DD, got ' + JSON.stringify(e[f]));
  });
  if (e.date_start && e.date_end && e.date_end < e.date_start) err(at + ': date_end before date_start');
  if (!Array.isArray(e.details)) err(at + ': details must be an array');
});

if (errs.length) { errs.forEach(m => console.error('✗ ' + m)); fail(errs.length + ' validation error(s)'); }
console.log('✓ events.json valid — ' + data.events.length + ' events, ' +
  data.events.filter(e => e.score === 3).length + ' priority');
