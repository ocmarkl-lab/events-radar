/* ===========================================================================
   Deeptech & Semiconductor Events Radar — client app
   Data-driven: renders from events.json, then wires interactions.
   Every header stat, month count, badge and the "Updated" date is COMPUTED
   from the data — there is no manual sync step.
   =========================================================================== */
(function () {
  'use strict';

  // ---- Cross-device sync config (Supabase). Anon key is public by design. ----
  const SUPABASE_URL = 'https://yukkgodqmnfnauzdqfxs.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_my0tc4MkJNVCMos6KxjI0w_dQJnj2sH';
  const SYNC = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
  const SB_REST = () => SUPABASE_URL + '/rest/v1/attending';
  const sbHeaders = () => ({
    'apikey': SUPABASE_ANON_KEY,
    'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
  });

  // ---- small utils ----
  const MONTH_NAMES = ['January','February','March','April','May','June','July',
    'August','September','October','November','December'];
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const todayUTC = () => { const n = new Date(); return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())); };
  const parseISO = (s) => { if (!s) return null; const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m ? new Date(Date.UTC(+m[1], +m[2]-1, +m[3])) : null; };
  const dayDiff = (a, b) => Math.round((a - b) / 86400000);

  // ---- render ----
  function periodKey(ev) { return ev.date_start ? ev.date_start.slice(0, 7) : '9999-99'; }
  function periodLabel(key) {
    if (key === '9999-99') return 'Date TBC';
    const [y, m] = key.split('-'); return MONTH_NAMES[+m - 1] + ' ' + y;
  }

  function scoreDots(score) {
    let h = '';
    for (let i = 1; i <= 3; i++) {
      h += i <= score
        ? '<span class="score-dot filled" data-score="' + score + '"></span>'
        : '<span class="score-dot"></span>';
    }
    return h;
  }

  // Date-relative badges, computed each load so they never go stale.
  function autoBadges(ev, today) {
    const out = [];
    const added = parseISO(ev.added);
    if (added && dayDiff(today, added) <= 14 && dayDiff(today, added) >= 0)
      out.push('<span class="badge new">New</span>');
    const start = parseISO(ev.date_start), end = parseISO(ev.date_end) || start;
    if (start && end) {
      const dStart = dayDiff(start, today);
      if (end >= today && dStart <= 7) out.push('<span class="badge week">This week</span>');
    }
    return out.join('');
  }

  function badgeRow(ev, today) {
    const auto = autoBadges(ev, today);
    const semantic = (ev.badges || [])
      .map(b => '<span class="badge ' + esc(b.cls) + '">' + esc(b.text) + '</span>').join('');
    const all = auto + semantic;
    return all ? '<div class="badge-row">' + all + '</div>' : '';
  }

  function detailsBlock(ev) {
    const rows = (ev.details || [])
      .map(d => '<dt>' + esc(d.dt) + '</dt><dd>' + (d.dd || '') + '</dd>').join('');
    return '<div class="details"><dl>' + rows + '</dl></div>';
  }

  function cardHTML(ev, today) {
    const a = [
      'data-score="' + esc(ev.score) + '"',
      'data-segment="' + esc(ev.segment) + '"',
      'data-types="' + esc((ev.types || []).join(' ')) + '"',
      'data-geo="' + esc(ev.geo) + '"',
      'data-topics="' + esc((ev.topics || []).join(' ')) + '"',
    ].join(' ');
    return '<article class="event-card" ' + a + '>'
      + '<div class="score-dots">' + scoreDots(ev.score) + '</div>'
      + '<div class="segment-tag">' + esc(ev.segment_label) + '</div>'
      + '<div class="date-line">' + esc(ev.date_line) + '</div>'
      + '<div class="name">' + esc(ev.name) + '</div>'
      + '<div class="city">' + esc(ev.city) + '</div>'
      + (ev.venue_sub ? '<div class="venue-sub">' + ev.venue_sub + '</div>' : '')
      + badgeRow(ev, today)
      + (ev.cost_line ? '<div class="cost-line">' + ev.cost_line + '</div>' : '')
      + detailsBlock(ev)
      + '</article>';
  }

  function renderRadar(data) {
    const today = todayUTC();
    const events = (data.events || []).slice()
      .sort((x, y) => (x.date_start || '9999').localeCompare(y.date_start || '9999'));
    const notes = (data.meta && data.meta.period_notes) || {};

    // group by month
    const groups = new Map();
    events.forEach(ev => {
      const k = periodKey(ev);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(ev);
    });

    let html = '';
    [...groups.keys()].sort().forEach(k => {
      const list = groups.get(k);
      const note = notes[k] ? ' · ' + esc(notes[k]) : '';
      html += '<section class="month">'
        + '<div class="month-head"><h2>' + esc(periodLabel(k)) + '</h2>'
        + '<span class="count">· ' + list.length + ' event' + (list.length === 1 ? '' : 's') + note + '</span></div>'
        + '<div class="events">' + list.map(ev => cardHTML(ev, today)).join('') + '</div>'
        + '</section>';
    });
    document.getElementById('radar').innerHTML = html;

    // ---- computed header stats ----
    const total = events.length;
    const prio = events.filter(e => e.score === 3).length;
    const geo = {};
    events.forEach(e => { const c = e.country || '?'; geo[c] = (geo[c] || 0) + 1; });
    const geoStr = Object.entries(geo).sort((a, b) => b[1] - a[1])
      .map(([c, n]) => c + ' ' + n).join(' · ');
    setStat('statEvents', total);
    setStat('statScore3', prio);
    setStat('statGeo', geoStr);
    document.getElementById('footerCount').textContent = total + ' events tracked';

    // ---- "Updated" date: prefer meta.updated, else newest 'added', else today ----
    let upd = (data.meta && data.meta.updated) || null;
    if (!upd) {
      const adds = events.map(e => e.added).filter(Boolean).sort();
      upd = adds.length ? adds[adds.length - 1] : new Date().toISOString().slice(0, 10);
    }
    const win = (data.meta && data.meta.window_note) || '';
    document.getElementById('subtitle').textContent =
      'Maintained by ' + ((data.meta && data.meta.maintainer) || 'Qube Advisors GmbH')
      + ' · Updated ' + fmtDate(upd) + (win ? ' · ' + win : '');
  }

  function setStat(id, v) { const el = document.getElementById(id); if (el) el.textContent = v; }
  function fmtDate(iso) {
    const d = parseISO(iso); if (!d) return iso;
    return d.getUTCDate() + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }

  /* =========================================================================
     INTERACTIONS — attending sync (Supabase), .ics export, expand, filters.
     Runs AFTER render. Attending ids are derived from name+date text, so they
     are stable across the static→data-driven migration (no Supabase migration).
     ========================================================================= */
  const ATTEND_KEY = 'eventsRadar.attending';
  const loadAttending = () => { try { return new Set(JSON.parse(localStorage.getItem(ATTEND_KEY)) || []); } catch (e) { return new Set(); } };
  const saveAttending = (set) => { try { localStorage.setItem(ATTEND_KEY, JSON.stringify([...set])); } catch (e) {} };
  const attending = loadAttending();

  const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const cardId = (card) => {
    const name = (card.querySelector('.name')?.textContent || '').trim();
    const date = (card.querySelector('.date-line')?.textContent || '').trim();
    return slugify(name + '|' + date);
  };

  const MONTHS = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
  function parseEventDates(text) {
    let s = text.replace(/\([^)]*\)/g, ' ').replace(/[–—]/g, '-').toLowerCase();
    const ym = s.match(/\b(20\d{2})\b/);
    const year = ym ? parseInt(ym[1], 10) : new Date().getUTCFullYear();
    s = s.replace(/\b20\d{2}\b/g, ' ');
    const seg = (str) => {
      const mm = str.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/);
      const dd = str.match(/\b([0-3]?\d)\b/);
      return { mon: mm ? MONTHS[mm[1]] : null, day: dd ? parseInt(dd[1], 10) : null };
    };
    const parts = s.split('-');
    const start = seg(parts[0]);
    const end = parts[1] ? seg(parts[1]) : start;
    const endMon = end.mon != null ? end.mon : start.mon;
    const startMon = start.mon != null ? start.mon : endMon;
    if (endMon == null) return null;
    const startDay = start.day || 1;
    const endDay = end.day || startDay;
    const startYear = startMon > endMon ? year - 1 : year;
    return { start: new Date(Date.UTC(startYear, startMon, startDay)), endExclusive: new Date(Date.UTC(year, endMon, endDay + 1)) };
  }
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => '' + d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate());
  const escICS = (s) => (s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  function buildICS(card) {
    const name = (card.querySelector('.name')?.textContent || 'Event').trim();
    const city = (card.querySelector('.city')?.textContent || '').trim();
    const venue = (card.querySelector('.venue-sub')?.textContent || '').trim();
    const dateLine = (card.querySelector('.date-line')?.textContent || '').trim();
    const linkEl = card.querySelector('.details a');
    const url = linkEl ? linkEl.href : '';
    const d = parseEventDates(dateLine);
    if (!d) return null;
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const loc = [city, venue].filter(Boolean).join(', ');
    const desc = dateLine + (url ? '\n' + url : '');
    return [
      'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Events Radar//Qube Advisors//EN','CALSCALE:GREGORIAN',
      'BEGIN:VEVENT','UID:' + card.dataset.id + '@events-radar','DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + ymd(d.start),'DTEND;VALUE=DATE:' + ymd(d.endExclusive),
      'SUMMARY:' + escICS(name), loc ? 'LOCATION:' + escICS(loc) : null,
      'DESCRIPTION:' + escICS(desc), url ? 'URL:' + url : null,
      'END:VEVENT','END:VCALENDAR',
    ].filter(Boolean).join('\r\n');
  }
  function downloadICS(card) {
    const ics = buildICS(card);
    if (!ics) { alert('Could not read the date for this event.'); return; }
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = card.dataset.id + '.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function fetchRemote() {
    if (!SYNC) return null;
    try {
      const r = await fetch(SB_REST() + '?select=id&marked=eq.true', { headers: sbHeaders() });
      if (!r.ok) return null;
      return new Set((await r.json()).map(x => x.id));
    } catch (e) { return null; }
  }
  async function pushRemote(id, marked) {
    if (!SYNC) return;
    try {
      await fetch(SB_REST(), {
        method: 'POST',
        headers: Object.assign(sbHeaders(), { 'Prefer': 'resolution=merge-duplicates' }),
        body: JSON.stringify({ id, marked, updated_at: new Date().toISOString() }),
      });
    } catch (e) {}
  }

  let currentFilter = 'all';
  let attendCountEl, cards, relabel;

  function refreshAttendCount() {
    attendCountEl.textContent = document.querySelectorAll('.event-card.attending').length;
  }
  function applyFilter(f) {
    currentFilter = f;
    document.querySelectorAll('.event-card').forEach(card => {
      let show = false;
      if (f === 'all') show = true;
      else if (f === 'attending') show = card.classList.contains('attending');
      else if (f.startsWith('score-')) show = card.dataset.score === f.slice(6);
      else if (f.startsWith('seg-'))   show = card.dataset.segment === f.slice(4);
      else if (f.startsWith('type-'))  show = (card.dataset.types || '').split(' ').includes(f.slice(5));
      else if (f.startsWith('geo-'))   show = card.dataset.geo === f.slice(4);
      else if (f.startsWith('topic-')) show = (card.dataset.topics || '').split(' ').includes(f.slice(6));
      card.style.display = show ? '' : 'none';
    });
    document.querySelectorAll('.month').forEach(m => {
      const anyVisible = [...m.querySelectorAll('.event-card')].some(c => c.style.display !== 'none');
      m.style.display = anyVisible ? '' : 'none';
    });
  }

  function initInteractions() {
    attendCountEl = document.getElementById('attendCount');
    cards = [...document.querySelectorAll('.event-card')];
    relabel = {};

    cards.forEach(card => {
      const id = cardId(card);
      card.dataset.id = id;
      const btn = document.createElement('button');
      btn.className = 'attend-btn';
      const sync = () => {
        const on = card.classList.contains('attending');
        btn.textContent = on ? '★ Attending' : '☆ Mark attending';
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      };
      relabel[id] = sync;
      if (attending.has(id)) card.classList.add('attending');
      sync();
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const on = card.classList.toggle('attending');
        if (on) attending.add(id); else attending.delete(id);
        saveAttending(attending); sync(); refreshAttendCount();
        if (currentFilter === 'attending') applyFilter('attending');
        pushRemote(id, on);
      });
      const slot = card.querySelector('.details') || card;
      slot.appendChild(btn);
      const exportBtn = document.createElement('button');
      exportBtn.className = 'export-btn';
      exportBtn.textContent = '⤓ Add to calendar';
      exportBtn.addEventListener('click', (e) => { e.stopPropagation(); downloadICS(card); });
      slot.appendChild(exportBtn);
      card.addEventListener('click', (e) => {
        if (e.target.tagName === 'A' || e.target.closest('.attend-btn') || e.target.closest('.export-btn')) return;
        card.classList.toggle('expanded');
      });
    });
    refreshAttendCount();

    function applyAttendingSet(set) {
      cards.forEach(card => {
        const on = set.has(card.dataset.id);
        card.classList.toggle('attending', on);
        if (relabel[card.dataset.id]) relabel[card.dataset.id]();
      });
      attending.clear(); set.forEach(x => attending.add(x)); saveAttending(attending);
      refreshAttendCount();
      if (currentFilter === 'attending') applyFilter('attending');
    }
    if (SYNC) {
      const pull = async () => { const r = await fetchRemote(); if (r) applyAttendingSet(r); };
      pull(); window.addEventListener('focus', pull); setInterval(pull, 60000);
    }

    const filterBar = document.getElementById('filterBar');
    filterBar.addEventListener('click', (e) => {
      if (e.target.tagName !== 'BUTTON') return;
      filterBar.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      applyFilter(e.target.dataset.filter);
    });
  }

  // ---- boot ----
  fetch('events.json', { cache: 'no-store' })
    .then(r => { if (!r.ok) throw new Error('events.json ' + r.status); return r.json(); })
    .then(data => { renderRadar(data); initInteractions(); })
    .catch(err => {
      document.getElementById('radar').innerHTML =
        '<p style="padding:2rem;color:#b00">Could not load events.json — ' + esc(err.message) + '</p>';
    });
})();
