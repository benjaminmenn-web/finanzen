// Heute, Gewohnheiten und Wochenrückblick im Bereich „Ziele“.
// Verschlüsselte Tresor-Dokumente:
// "habits":   { habits: {id: Gewohnheit}, settings: {quote: {Person-ID: {mode: darby|elb|saying|own|off, own:[Text]}}} }
// "day-JJJJ": { log: {Gewohnheit-ID: {"JJJJ-MM-TT": "d" erledigt | "m" verpasst | "s" übersprungen | Zahl = Menge}}, days: {Person-ID: {"JJJJ-MM-TT": Tag}} }
// Gewohnheit: { id, p: Person-ID, name, days:[0..6], unit, target, from, to: letzter Tag (nur Archiv), order, archived, remind: [{t: "HH:MM", d:[0..6]}], prev: [IDs der Vorgänger aus früheren Jahren], daysLog: [{to, days}] (früher gültige Wochentage), notes: {"JJJJ-MM-TT": Kommentar}, base: {streak, best, total} } – base = Stand vor "from" (z. B. aus einer anderen App)
// Tag: { thanks, big: [{t, d}], started, mood: good|ok|hard, note, closed }
import { app } from './app.js';
import { h, $, toast, modal, confirmBox } from './ui.js';
import { newId } from './vault.js';
import { VERSES } from './verse.js';
import * as KD from './kinder.js';
import { L, me, page, loc, dLong, today, pad, weekItems, bindWeek } from './ziele.js';

const Vt = () => app.vault;
const at = s => new Date(s + 'T12:00:00');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addD = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); };
const wd = s => at(s).getDay();
const wdShort = s => at(s).toLocaleDateString(loc(), { weekday: 'short' }).slice(0, 2);
export const monday = s => addD(s, -((wd(s) + 6) % 7));
export function weekKey(s) { // ISO-Woche: das Jahr des Donnerstags zählt
  const th = addD(monday(s), 3), y = +th.slice(0, 4), first = monday(y + '-01-04');
  return `${y}-W${pad(Math.round((at(monday(s)) - at(first)) / 6048e5) + 1)}`;
}
const doc = id => Vt()?.docs.get(id)?.obj;
const allHabits = () => Object.values(doc('habits')?.habits || {}).filter(Boolean).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
const mine = p => allHabits().filter(x => x.p === p.id && !x.archived);
const val = (id, d) => doc('day-' + d.slice(0, 4))?.log?.[id]?.[d];
const day = (p, d) => doc('day-' + d.slice(0, 4))?.days?.[p.id]?.[d] || {};

let queue = Promise.resolve();
function save(id, fn) {
  const init = () => id === 'habits' ? { habits: {}, settings: {} } : { log: {}, days: {} };
  queue = queue.then(() => Vt().mutate(id, fn, init)).then(() => Vt().emit(id))
    .catch(e => { console.error(e); toast(L('Speichern fehlgeschlagen: ', 'Could not save: ') + e.message, 'err'); Vt().emit(id); });
  return queue;
}
const saveDay = (p, d, fn) => save('day-' + d.slice(0, 4), o => { const x = ((o.days ||= {})[p.id] ||= {}); fn(x[d] ||= {}); });
const setVal = (id, d, v) => save('day-' + d.slice(0, 4), o => { const l = ((o.log ||= {})[id] ||= {}); if (v == null) delete l[d]; else l[d] = v; });

// ---------- Auswertung ----------
const daysAt = (x, d) => (x.daysLog || []).find(z => d <= z.to)?.days || x.days || []; // daysLog ist aufsteigend sortiert
const isDue = (x, d) => d >= x.from && (!x.to || d <= x.to) && daysAt(x, d).includes(wd(d));
export const state = (x, d) => { // done | amount | miss | skip | open | off
  const v = val(x.id, d);
  if (v === 'd') return 'done'; if (v === 'm') return 'miss'; if (v === 's') return 'skip';
  if (typeof v === 'number') return v >= (+x.target || 1) ? 'done' : 'amount';
  return isDue(x, d) ? 'open' : 'off';
};
export function stats(x, t = today()) {
  let run = +x.base?.streak || 0, best = Math.max(run, +x.base?.best || 0), total = +x.base?.total || 0;
  const end = x.to && x.to < t ? x.to : t;
  for (let d = x.from; d <= end; d = addD(d, 1)) {
    const s = state(x, d);
    if (s === 'done') { run++; total++; if (run > best) best = run; } else if (s === 'miss' || s === 'amount' || (s === 'open' && d < t)) run = 0;
  }
  return { streak: run, best, total };
}
// Erinnerungen: Gewohnheiten einer Person mit Uhrzeit, samt letztem erledigtem Tag (nur heute wichtig)
export const habitsOf = pid => mine({ id: pid });
export const reminders = pid => habitsOf(pid).flatMap(x => (x.remind || []).map(r => ({ x, r }))).map(({ x, r }) => ({ t: r.t, d: r.d, to: 'gewohnheiten', on: true, text: x.name, hid: x.id, done: ['done', 'skip'].includes(state(x, today())) ? today() : '' }));
export const remText = x => [...(x.remind || [])].sort((a, b) => a.t < b.t ? -1 : 1).map(r => r.t + (r.d.length === x.days.length && r.d.every(g => x.days.includes(g)) ? '' : ` (${daysText({ days: r.d })})`)).join(', ');
// Eine Gewohnheit samt verbundenen Vorgängern. Deren Verlauf bleibt unverändert, es gibt nur den Verweis.
function family(x, seen = new Set()) {
  if (!x || seen.has(x.id)) return []; seen.add(x.id);
  return [x, ...(x.prev || []).flatMap(id => family(allHabits().find(y => y.id === id), seen))];
}
const pick = (fam, d) => fam.find(y => val(y.id, d) != null) || fam.find(y => d >= y.from && (!y.to || d <= y.to)) || fam[0];
// Auswertung eines Zeitraums über alle Vorgänger. Vergangene Monate ganz ohne Eintrag zählen nicht, heute zählt erst mit Eintrag.
function span(fam, from, to) {
  const t = today(), used = new Map(); let due = 0, done = 0, run = 0, best = 0;
  for (let d = from; d <= to && d <= t; d = addD(d, 1)) {
    const m = d.slice(0, 7); if (!used.has(m)) used.set(m, m === t.slice(0, 7) || Array.from({ length: 31 }, (_, i) => m + '-' + pad(i + 1)).some(z => fam.some(y => val(y.id, z) != null)));
    if (!used.get(m)) { run = 0; continue; }
    const s = state(pick(fam, d), d);
    if (s === 'done') { due++; done++; run++; if (run > best) best = run; } else if (s === 'miss' || s === 'amount' || (s === 'open' && d < t)) { due++; run = 0; }
  }
  return { due, done, best, pct: due ? Math.round(done / due * 100) : null };
}
// Gesamtquote: alle erledigten durch alle fälligen Tage mehrerer Gewohnheiten
function total(fams, from, to) { let due = 0, done = 0; for (const f of fams) { const z = span(f, from, to); due += z.due; done += z.done; } return { due, done, pct: due ? Math.round(done / due * 100) : null }; }
const pc = v => v === null ? '–' : v + ' %';
const yearOf = (fam, y) => span(fam, y + '-01-01', y + '-12-31');
function yearsOf(fam) { const a = Math.min(...fam.map(y => +y.from.slice(0, 4))), b = Math.max(...fam.map(y => +(y.to || today()).slice(0, 4))); return Array.from({ length: b - a + 1 }, (_, i) => String(b - i)).map(y => ({ y, ...yearOf(fam, y) })).filter(z => z.due || z.y === today().slice(0, 4)); }
// Gleicher Name bis auf Jahreszahl, Artikel und Mehrzahl
const plain = n => n.replace(/\b(19|20)\d\d\b/g, '').replace(/\s+/g, ' ').trim();
const nameKey = n => plain(n).toLowerCase().split(/[^\p{L}\d]+/u).filter(w => w && !/^(a|an|the|der|die|das|ein|eine|einen)$/.test(w)).map(w => w.replace(/s$/, '')).join(' ');
const linked = () => new Set(allHabits().flatMap(x => x.prev || []));
const suggest = x => { const no = linked(); return x.prev ? [] : allHabits().filter(y => y.p === x.p && y.id !== x.id && y.archived && !no.has(y.id) && y.from < x.from && nameKey(y.name) === nameKey(x.name)); };
// Quote über Tage: erledigt / fällig (Übersprungenes zählt nicht mit)
function rate(hs, from, to) {
  const t = today(); let due = 0, done = 0;
  for (let d = from; d <= to && d <= t; d = addD(d, 1)) for (const x of hs) { const s = state(x, d); if (s === 'done') { due++; done++; } else if (s !== 'skip' && s !== 'off') due++; }
  return { due, done, pct: due ? Math.round(done / due * 100) : null };
}
const daysText = x => { const n = (x.days || []).length; return n === 7 ? L('Jeden Tag', 'Every day') : [1, 2, 3, 4, 5, 6, 0].filter(g => x.days.includes(g)).map(g => wdShort(addD('2026-01-04', g))).join(', '); };
const ST = { done: ['Erledigt', 'Done'], amount: ['Teilmenge', 'Amount'], miss: ['Verpasst', 'Missed'], skip: ['Übersprungen', 'Skipped'], open: ['Offen', 'Open'], off: ['Nicht fällig', 'Not due'] };
const stName = s => L(...ST[s]);
const legend = `<span class="gw-dot `;
const legendHtml = () => `<p class="gw-leg small muted">${Object.keys(ST).map(s => `<span>${legend}${s}"></span>${stName(s)}</span>`).join('')}</p>`;
const flame = n => n > 0 ? `<span class="gw-fl" title="${h(L('Serie', 'Streak'))}"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-6 2-10z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>${n}</span>` : '';
const dot = (x, d, label) => { const s = state(x, d), v = val(x.id, d); return `<button type="button" class="gw-c ${s}${d === today() ? ' now' : ''}" data-h="${h(x.id)}" data-d="${d}" ${d > today() ? 'disabled' : ''} aria-label="${h(`${x.name}, ${dLong(d)}: ${stName(s)}`)}"><span>${h(label)}</span><i>${typeof v === 'number' ? h(v) : s === 'done' ? '✓' : s === 'miss' ? '×' : ''}</i></button>`; };

function markForm(id, d) {
  const x = allHabits().find(y => y.id === id); if (!x) return; const v = val(id, d), s = state(x, d);
  const m = modal(`<div data-raw><div class="gw-sh"><div><h2>${h(x.name)}</h2><p class="muted">${h(dLong(d))}</p></div><button type="button" class="link" data-edit>${L('Bearbeiten', 'Edit')}</button></div>
    <div class="gw-mk">${[['d', 'done', '✓'], ['m', 'miss', '×'], ['s', 'skip', '–']].map(([k, c, i]) => `<button type="button" data-v="${k}" aria-pressed="${c === 'done' ? s === 'done' : v === k}"><span class="gw-dot ${c}" aria-hidden="true">${i}</span>${stName(c)}</button>`).join('')}</div>
    <p class="small muted gw-hint">${L('Übersprungen = krank oder im Urlaub. Die Serie bleibt.', 'Skipped = sick or on holiday. The streak stays.')}</p>
    <details${x.target || x.unit || typeof v === 'number' ? ' open' : ''}><summary>${L('Genaue Menge', 'Exact amount')}</summary><form class="row gw-amt"><label>${L('Menge', 'Amount')}${x.unit ? ` (${h(x.unit)})` : ''}<input name="n" type="number" inputmode="decimal" min="0" step="any" value="${typeof v === 'number' ? v : ''}" placeholder="${h(x.target || '')}"></label><button type="submit">${L('Eintragen', 'Save')}</button></form></details>
    ${v != null ? `<button type="button" class="link" data-v="">${L('Eintrag löschen', 'Clear entry')}</button>` : ''}</div>`);
  m.classList.add('sheet');
  m.addEventListener('click', e => { if (e.target === m) return m.close(); if (e.target.closest('[data-edit]')) { m.close(); return habitForm(me(), x); } const b = e.target.closest('[data-v]'); if (b) { setVal(id, d, b.dataset.v || null); m.close(); } });
  $('form', m).onsubmit = e => { e.preventDefault(); const n = parseFloat(e.target.n.value); if (!(n >= 0)) return; setVal(id, d, n); m.close(); };
}

// ---------- Heute ----------
const QUOTES = [['Siebenmal hinfallen, achtmal aufstehen.', 'Fall seven times, stand up eight.'], ['Steter Tropfen höhlt den Stein.', 'Constant dripping wears away the stone.'], ['Auch der längste Weg beginnt mit dem ersten Schritt.', 'Even the longest journey begins with a single step.'],
  ['Morgenstund hat Gold im Mund.', 'The early bird catches the worm.'], ['Was du heute kannst besorgen, das verschiebe nicht auf morgen.', 'Never put off till tomorrow what you can do today.'], ['Übung macht den Meister.', 'Practice makes perfect.'],
  ['In der Ruhe liegt die Kraft.', 'Strength lies in calmness.'], ['Taten sagen mehr als Worte.', 'Actions speak louder than words.'], ['Viele Hände machen der Arbeit bald ein Ende.', 'Many hands make light work.'], ['Rom wurde auch nicht an einem Tag erbaut.', 'Rome was not built in a day.']];
let shift = 0;
// Früher gespeicherte Werte quote und verse gelten jetzt als Darby-Vers
const quoteSet = p => { const q = { mode: 'darby', own: [], ...(doc('habits')?.settings?.quote?.[p.id] || {}) }; if (!['elb', 'saying', 'own', 'off'].includes(q.mode)) q.mode = 'darby'; return q; };
function quote(p) {
  const q = quoteSet(p); if (q.mode === 'off') return '';
  const list = q.mode === 'own' && q.own.length ? q.own : q.mode === 'saying' || q.mode === 'own' ? QUOTES.map(x => L(...x)) : VERSES.map(x => q.mode === 'elb' ? `${x[3]} (${x[2]})` : `${x[1]} (${x[0]})`);
  const n = Math.floor(at(today()) / 864e5) + shift; return list[(list.length === VERSES.length ? n * 101 : n) % list.length]; // in Hunderterschritten durch die Bibel, damit sich die Bücher abwechseln
}
const MOOD = [['good', 'Guter Tag', 'Good day'], ['ok', 'Mittel', 'So-so'], ['hard', 'Schwerer Tag', 'Hard day']];
function ring3(big) {
  const c = 2 * Math.PI * 52, seg = c / 3 - 12;
  return `<svg viewBox="0 0 120 120" aria-hidden="true">${[0, 1, 2].map(i => `<circle cx="60" cy="60" r="52" class="${big[i]?.d ? 'on' : ''}" stroke-dasharray="${seg.toFixed(1)} ${(c - seg).toFixed(1)}" transform="rotate(${-90 + i * 120 + 6.5} 60 60)"/>`).join('')}</svg>`;
}
// Gezeigter Tag auf „Heute“: null = heute. Gilt nur, solange die Seite offen ist, und nicht über Mitternacht hinaus.
let dayAt = null, dayOn = '';
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { if (location.hash !== '#ziele/heute') dayAt = null; });
function goDay(view, n) {
  const d = addD(dayAt || today(), n); if (d > today()) return;
  dayAt = d === today() ? null : d; dayOn = today(); todayView(view);
  const el = view.firstElementChild; el?.classList.add(n < 0 ? 'gw-inl' : 'gw-inr');
}
// Nach rechts wischen = Tag davor, nach links = Tag danach. Senkrechtes Scrollen bleibt unberührt.
function bindSwipe(view) {
  if (view._swipe) return; view._swipe = true; let s = null;
  view.addEventListener('touchstart', e => { s = view._day && e.touches.length === 1 && !e.target.closest('input,textarea,select') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null; }, { passive: true });
  view.addEventListener('touchcancel', () => { s = null; }, { passive: true });
  view.addEventListener('touchend', e => {
    if (!s || !view._day) return; const c = e.changedTouches[0], x = c.clientX - s.x, y = c.clientY - s.y, ms = Date.now() - s.t; s = null;
    if (ms < 800 && Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y)) view._day(x > 0 ? -1 : 1);
  }, { passive: true });
}
export function todayView(view) {
  if (dayOn !== today()) dayAt = null;
  const p = me(), now = today(), t = dayAt || now, past = t !== now, x = p ? day(p, t) : {}, big = x.big || [], dn = big.filter(b => b.d).length, q = p && !past && quote(p), due = p ? mine(p).filter(y => isDue(y, t)) : [];
  page(view, !past ? L('Heute', 'Today') : t === addD(now, -1) ? L('Gestern', 'Yesterday') : h(at(t).toLocaleDateString(loc(), { weekday: 'long' })), !p ? '' : `<div class="row between zi-nav gw-dn"><button type="button" data-act="dprev" aria-label="${L('Tag davor', 'Previous day')}">‹</button><span>${h(at(t).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', ...(t.slice(0, 4) === now.slice(0, 4) ? {} : { year: 'numeric' }) }))}</span><button type="button" data-act="dnext"${past ? '' : ' disabled'} aria-label="${L('Tag danach', 'Next day')}">›</button></div>
    ${past ? `<p class="gw-back"><button type="button" class="link" data-act="dnow">${L('Zurück zu heute', 'Back to today')}</button></p>` : KD.confirmCard()}
    <div class="gw-ring">${ring3(big)}<div><small>${past ? 'Big 3' : L('Big 3 heute', 'Big 3 today')}</small><b>${dn}<span>/3</span></b><small>${big.length ? (dn === big.length ? L('geschafft', 'done') : L('läuft', 'in progress')) : L('noch nicht gesetzt', 'not set yet')}</small></div></div>
    <button type="button" class="${x.started || past ? '' : 'primary '}gw-wide" data-act="start">${x.started ? L('Tag bearbeiten', 'Edit the day') : past ? L('Dankbarkeit und Big 3 nachtragen', 'Add gratitude and Big 3') : L('Tag beginnen', 'Set the day')}</button>
    ${big.length ? `<section class="hh-rt gv-ph"><div class="hh-rth"><b>Big 3</b></div><ul>${big.map((b, i) => `<li><button class="hh-chk${b.d ? ' on' : ''}" type="button" data-big="${i}" aria-pressed="${!!b.d}"><i></i><span>${h(b.t)}</span></button></li>`).join('')}</ul></section>` : ''}
    ${due.length ? `<section class="card"><div class="row between"><h2>${past ? L('Gewohnheiten', 'Habits') : L('Gewohnheiten heute', 'Habits today')}</h2><span class="muted small">${due.filter(y => state(y, t) === 'done').length}/${due.length}</span></div>${due.map(y => `<div class="gw-today">${dot(y, t, wdShort(t))}<span>${h(y.name)}</span>${flame(stats(y, t).streak)}</div>`).join('')}</section>` : ''}
    <button type="button" class="gw-wide" data-act="close">${x.closed ? L('Tagesabschluss bearbeiten', 'Edit day review') : L('Tag abschließen', 'Close the day')}</button>
    ${past ? '' : `<section class="card"><div class="row between"><p class="label">${L('Spruch des Tages', 'Quote of the day')}</p><div class="row">${q ? `<button type="button" class="link" data-act="next">${L('Anderer', 'Another')}</button>` : ''}<button type="button" class="link" data-act="quote">${L('Einstellen', 'Settings')}</button></div></div>${q ? `<p class="lead gw-q">${h(q)}</p>` : ''}</section>`}
    <p><a class="btn" href="#ziele/journal">${L('Journal: alles, was du geschrieben hast', 'Journal: everything you wrote')} ›</a></p>`);
  if (!p) return;
  view._day = n => goDay(view, n); bindSwipe(view); view.firstElementChild.classList.add('gw-day');
  view._click = (e, act) => {
    if (KD.confirmClick(e)) return;
    if (act === 'dprev' || act === 'dnext') return goDay(view, act === 'dprev' ? -1 : 1); if (act === 'dnow') { dayAt = null; return todayView(view); }
    if (act === 'start') return startDay(p, t); if (act === 'close') return closeDay(p, t); if (act === 'quote') return quoteForm(p);
    if (act === 'next') { shift++; return todayView(view); }
    const b = e.target.closest('[data-big]'); if (b) return void saveDay(p, t, z => { const y = z.big?.[+b.dataset.big]; if (y) y.d = !y.d; });
    const c = e.target.closest('[data-h]'); if (c) { if (state(allHabits().find(y => y.id === c.dataset.h), t) === 'open') setVal(c.dataset.h, t, 'd'); else markForm(c.dataset.h, t); }
  };
}
function startDay(p, t) {
  const x = day(p, t), past = t !== today(), q = past ? '' : quote(p), n = q ? 3 : 2; let step = 1;
  const m = modal(`<form data-raw id="gwf"><p class="label" id="gwn"></p><div class="gw-steps">${Array.from({ length: n }, () => '<i></i>').join('')}</div>
    <section data-s="1"><h2>${L('Wofür bist du ' + (past ? 'an diesem Tag' : 'heute') + ' dankbar?', 'What are you grateful for ' + (past ? 'that day?' : 'today?'))}</h2><textarea name="thanks" rows="5" maxlength="3000" placeholder="${h(L('Eine Sache reicht', 'One thing is enough'))}">${h(x.thanks || '')}</textarea><p class="small muted">${L('Du findest es später im Journal wieder.', 'You can find it later in the journal.')}</p></section>
    <section data-s="2" hidden><h2>${L('Welche drei Dinge machen den Tag zum Erfolg?', 'Which three things would make today a success?')}</h2>${[0, 1, 2].map(i => `<label>${i + 1}<input name="b${i}" maxlength="200" autocomplete="off" value="${h(x.big?.[i]?.t || '')}" placeholder="${h(i ? L('Danach', 'Next') : L('Das Wichtigste', 'The most important one'))}"></label>`).join('')}</section>
    ${q ? `<section data-s="3" hidden><p class="label">${L('Spruch des Tages', 'Quote of the day')}</p><p class="gw-q lead">${h(q)}</p></section>` : ''}
    <div class="row"><button class="primary" type="submit" id="gwgo"></button><button type="button" id="gwb">${L('Zurück', 'Back')}</button></div></form>`);
  const f = $('#gwf', m), show = () => {
    f.querySelectorAll('[data-s]').forEach(s => { s.hidden = +s.dataset.s !== step; }); f.querySelectorAll('.gw-steps i').forEach((s, i) => s.classList.toggle('on', i < step));
    $('#gwn', m).textContent = L(`Schritt ${step} von ${n}`, `Step ${step} of ${n}`) + (past ? ' · ' + dLong(t) : ''); $('#gwgo', m).textContent = step === n ? past ? L('Speichern', 'Save') : L('Tag starten', 'Start the day') : L('Weiter', 'Continue'); $('#gwb', m).hidden = step === 1;
  };
  $('#gwb', m).onclick = () => { step--; show(); };
  f.onsubmit = e => {
    e.preventDefault(); if (step < n) { step++; return show(); }
    const thanks = f.thanks.value.trim(), ts = [0, 1, 2].map(i => f['b' + i].value.trim()).filter(Boolean);
    saveDay(p, t, z => { const old = z.big || []; z.thanks = thanks; z.big = ts.map(s => ({ t: s, d: !!old.find(o => o.t === s)?.d })); z.started = true; }); m.close();
  };
  show();
}
function closeDay(p, t) {
  const x = day(p, t);
  const m = modal(`<form data-raw id="gwf"><h2>${L('Tag abschließen', 'Close the day')}</h2>${t !== today() ? `<p class="muted">${h(dLong(t))}</p>` : ''}
    ${(x.big || []).map((b, i) => `<label class="check"><input type="checkbox" name="c${i}"${b.d ? ' checked' : ''}> ${h(b.t)}</label>`).join('')}
    <fieldset><legend>${L('Wie war der Tag?', 'How was the day?')}</legend>${MOOD.map(([k, de, en]) => `<label class="check"><input type="radio" name="mood" value="${k}"${(x.mood || 'good') === k ? ' checked' : ''}> ${L(de, en)}</label>`).join('')}</fieldset><p></p>
    <label>${L('Was nimmst du mit?', 'What do you take away?')}<textarea name="note" rows="5" maxlength="3000">${h(x.note || '')}</textarea></label>
    <div class="row"><button class="primary" type="submit">${L('Abschließen', 'Close')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div></form>`);
  const f = $('#gwf', m);
  f.onsubmit = e => { e.preventDefault(); const mood = f.mood.value, note = f.note.value.trim(), c = (x.big || []).map((_, i) => f['c' + i].checked); saveDay(p, t, z => { (z.big || []).forEach((b, i) => { if (i < c.length) b.d = c[i]; }); Object.assign(z, { mood, note, closed: true }); }); m.close(); };
}
function quoteForm(p) {
  const q = quoteSet(p);
  const m = modal(`<form data-raw id="gwf"><h2>${L('Spruch des Tages', 'Quote of the day')}</h2>
    ${[['darby', 'Bibelvers, J. N. Darby (Englisch)', 'Bible verse, J. N. Darby (English)'], ['elb', 'Bibelvers, alte Elberfelder (Deutsch)', 'Bible verse, old Elberfelder (German)'], ['saying', 'Sprichwort', 'Proverb'], ['own', 'Eigene Texte', 'My own texts'], ['off', 'Nichts', 'Nothing']].map(([k, de, en]) => `<label class="check"><input type="radio" name="mode" value="${k}"${q.mode === k ? ' checked' : ''}> ${L(de, en)}</label>`).join('')}
    <label>${L('Eigene Texte, einer pro Zeile', 'My own texts, one per line')}<textarea name="own" rows="6" maxlength="20000">${h(q.own.join('\n'))}</textarea></label>
    <div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div></form>`);
  const f = $('#gwf', m);
  f.onsubmit = e => { e.preventDefault(); const b = { mode: f.mode.value, own: f.own.value.split('\n').map(s => s.trim()).filter(Boolean) }; save('habits', o => { ((o.settings ||= {}).quote ||= {})[p.id] = b; }); m.close(); };
}
let shown = 30;
export function journalView(view) {
  const p = me(), out = [];
  if (p) for (const [id, d] of Vt().docs) if (id.startsWith('day-')) for (const [k, x] of Object.entries(d.obj.days?.[p.id] || {})) if (x && (x.thanks || x.note || x.big?.length || x.mood)) out.push([k, x]);
  out.sort((a, b) => a[0] < b[0] ? 1 : -1);
  page(view, 'Journal', !p ? '' : `<p class="small"><a href="#ziele/heute">‹ ${L('Heute', 'Today')}</a></p>
    ${out.slice(0, shown).map(([k, x]) => `<section class="card"><div class="row between"><h2>${h(dLong(k))}</h2>${x.mood ? `<span class="tag">${h(L(...(MOOD.find(z => z[0] === x.mood) || MOOD[1]).slice(1)))}</span>` : ''}</div>
      ${x.thanks ? `<p class="label">${L('Dankbar für', 'Grateful for')}</p><p class="gw-txt">${h(x.thanks)}</p>` : ''}${x.big?.length ? `<p class="label">Big 3</p><ul class="zi-values">${x.big.map(b => `<li>${b.d ? '✓ ' : ''}${h(b.t)}</li>`).join('')}</ul>` : ''}${x.note ? `<p class="label">${L('Mitgenommen', 'Takeaway')}</p><p class="gw-txt">${h(x.note)}</p>` : ''}</section>`).join('') || `<p class="note">${L('Noch nichts geschrieben.', 'Nothing written yet.')}</p>`}
    ${out.length > shown ? `<button type="button" data-act="more">${L('Mehr anzeigen', 'Show more')}</button>` : ''}`);
  view._click = (e, act) => { if (act === 'more') { shown += 30; journalView(view); } };
}

// ---------- Gewohnheiten ----------
let ovY = null;
let calM = null, calFor = null, calMode = 'm';
export function habitsView(view, [id] = []) {
  const p = me(), one = id && allHabits().find(x => x.id === id); if (p && one) return habitView(view, one);
  const t = today(), hs = p ? mine(p) : [], old = p ? allHabits().filter(x => x.p === p.id && x.archived && !linked().has(x.id)) : [], sug = hs.filter(x => suggest(x).length), yr = t.slice(0, 4), ds = Array.from({ length: 7 }, (_, i) => addD(t, i - 6));
  const fams = hs.map(x => family(x)), oy = ovY || yr, lnk = linked(), ofs = p ? allHabits().filter(x => x.p === p.id && !lnk.has(x.id)).map(x => family(x)) : [], first = Math.min(+yr, ...ofs.flat().map(x => +x.from.slice(0, 4)));
  const ov = ofs.map(f => ({ x: f[0], ...yearOf(f, oy) })).filter(z => z.due || (oy === yr && !z.x.archived)), all = total(ofs, oy + '-01-01', oy + '-12-31');
  page(view, L('Gewohnheiten', 'Habits'), !p ? '' : `<p class="muted small">${L('Woche', 'Week')} ${+weekKey(t).slice(6)} · ${L('letzte 7 Tage', 'last 7 days')}</p>
    ${hs.length ? `<div class="kpis card gw-k" id="gwall">${[[total(fams, monday(t), t).pct, L('diese Woche', 'this week')], [total(fams, t.slice(0, 7) + '-01', t).pct, at(t).toLocaleDateString(loc(), { month: 'long' })], [total(fams, yr + '-01-01', t).pct, yr]].map(([v, l]) => `<div><p class="mid">${pc(v)}</p><p class="label">${h(l)}</p></div>`).join('')}<p class="small muted gw-kn">${L('Alle Gewohnheiten zusammen', 'All habits together')}</p></div>` : ''}
    ${sug.length ? `<div class="note"><p>${L('Im Archiv liegen Vorgänger aus früheren Jahren. Verbinde sie, dann siehst du alle Jahre im Vergleich.', 'Your archive has predecessors from earlier years. Connect them to compare all years.')}</p><button type="button" data-act="link">${L('Vorjahre verbinden', 'Connect earlier years')}</button></div>` : ''}
    ${hs.length ? `<div class="gw-7 gw-head">${ds.map(d => `<span class="${d === t ? 'now' : ''}">${h(wdShort(d))}<b>${+d.slice(8)}</b></span>`).join('')}</div>
      ${hs.map(x => `<section class="gw-row"><a href="#ziele/gewohnheiten/${h(x.id)}"><b>${h(x.name)}</b>${flame(stats(x).streak)}${(v => v === null ? '' : `<span class="gw-pc muted small">${yr}: ${v} %</span>`)(yearOf(family(x), yr).pct)}</a><div class="gw-7">${ds.map(d => dot(x, d, wdShort(d))).join('')}</div></section>`).join('')}${legendHtml()}`
      : `<p class="note">${L('Noch keine Gewohnheiten.', 'No habits yet.')}</p>`}
    ${ofs.length ? `<section class="card" id="gwov"><h2>${L('Jahresübersicht', 'Year overview')}</h2><div class="row between zi-nav"><button type="button" data-act="oprev"${+oy <= first ? ' disabled' : ''} aria-label="${L('Jahr zurück', 'Previous year')}">‹</button><b>${oy}</b><button type="button" data-act="onext"${oy >= yr ? ' disabled' : ''} aria-label="${L('Jahr vor', 'Next year')}">›</button></div>
      <table class="gw-yr gw-ov"><tbody><tr class="sum"><td>${L('Gesamt', 'Total')}</td><td class="gw-yb"><span><i style="width:${all.pct || 0}%"></i></span></td><td>${pc(all.pct)}</td></tr>${ov.map(z => `<tr><td><a href="#ziele/gewohnheiten/${h(z.x.id)}">${h(z.x.name)}</a></td><td class="gw-yb"><span><i style="width:${z.pct || 0}%"></i></span></td><td>${pc(z.pct)}</td></tr>`).join('')}</tbody></table><p class="small muted">${L('Gesamt = alle erledigten Tage geteilt durch alle fälligen Tage.', 'Total = all days done divided by all due days.')}</p></section>` : ''}
    <p><button type="button" class="primary" data-act="new">+ ${L('Gewohnheit', 'Habit')}</button></p>
    ${old.length ? `<details data-g="h-old"><summary>${L(`Archiv (${old.length})`, `Archive (${old.length})`)}</summary>${old.map(x => `<p><a href="#ziele/gewohnheiten/${h(x.id)}">${h(x.name)}</a> <span class="muted small">${h(x.from.slice(0, 4))}${x.to && x.to.slice(0, 4) !== x.from.slice(0, 4) ? '–' + h(x.to.slice(0, 4)) : ''}</span></p>`).join('')}</details>` : ''}`);
  if (!p) return;
  view._click = (e, act) => { if (act === 'oprev' || act === 'onext') { ovY = String(+oy + (act === 'oprev' ? -1 : 1)); return habitsView(view); } if (act === 'new') return habitForm(p, null); if (act === 'link') return linkForm(hs.filter(x => sug.includes(x) || (!x.prev && plain(x.name) !== x.name))); const c = e.target.closest('[data-h]'); if (c) markForm(c.dataset.h, c.dataset.d); };
}
function habitView(view, x) {
  const t = today(); if (calFor !== x.id) { calFor = x.id; calM = (x.to || t).slice(0, 7); } const y = calM.slice(0, 4), last = m => iso(new Date(+m.slice(0, 4), +m.slice(5), 0, 12)), fam = family(x), s = stats(x), r = span(fam, calM + '-01', last(calM)), ry = yearOf(fam, y), cur = span(fam, t.slice(0, 7) + '-01', t), yr = (x.to || t).slice(0, 4), cy = yearOf(fam, yr), ys = yearsOf(fam), before = fam.reduce((n, z) => n + (+z.base?.total || 0), 0);
  const cells = m => { const n = +last(m).slice(8); return Array.from({ length: n }, (_, i) => m + '-' + pad(i + 1)); }, mon = (m, o) => at(m + '-15').toLocaleDateString(loc(), o);
  const notes = fam.flatMap(z => Object.entries(z.notes || {})).filter(([d]) => d.startsWith(calMode === 'm' ? calM : y)).sort();
  page(view, h(x.name), `<p class="small"><a href="#ziele/gewohnheiten">‹ ${L('Alle Gewohnheiten', 'All habits')}</a> · <span class="muted">${h(daysText(x))}${x.target ? ` · ${h(x.target)} ${h(x.unit || '')}` : ''}${x.remind?.length ? ` · ${L('Erinnerung', 'reminder')} ${h(remText(x))}` : ''}</span></p>
    <div class="kpis card gw-k">${[[s.streak, L('Serie', 'streak')], [s.best, L('beste', 'best')], [cur.pct === null ? '–' : cur.pct + ' %', mon(t.slice(0, 7), { month: 'short' })], [cy.pct === null ? '–' : cy.pct + ' %', yr]].map(([a, b]) => `<div><p class="mid">${a}</p><p class="label">${h(b)}</p></div>`).join('')}</div>
    <div class="seg gv-tabs"><button type="button" data-act="m" class="${calMode === 'm' ? 'on' : ''}">${L('Monat', 'Month')}</button><button type="button" data-act="y" class="${calMode === 'y' ? 'on' : ''}">${L('Jahr', 'Year')}</button></div>
    <div class="row between zi-nav"><button type="button" data-act="prev" aria-label="${L('Zurück', 'Back')}">‹</button><span><b>${calMode === 'm' ? h(mon(calM, { month: 'long', year: 'numeric' })) : y}</b> <span class="muted small">${L(`${(calMode === 'm' ? r : ry).done} von ${(calMode === 'm' ? r : ry).due} fälligen Tagen`, `${(calMode === 'm' ? r : ry).done} of ${(calMode === 'm' ? r : ry).due} due days`)}</span></span><button type="button" data-act="next" aria-label="${L('Vor', 'Next')}">›</button></div>
    ${calMode === 'm' ? `<div class="gw-7 gw-cal">${[1, 2, 3, 4, 5, 6, 7].map(i => `<small>${h(wdShort(addD('2026-01-04', i)))}</small>`).join('')}${'<span></span>'.repeat((wd(calM + '-01') + 6) % 7)}${cells(calM).map(d => dot(pick(fam, d), d, +d.slice(8))).join('')}</div>`
      : `<div class="card gw-year">${Array.from({ length: 12 }, (_, i) => y + '-' + pad(i + 1)).map(m => `<div><small>${h(mon(m, { month: 'short' }))}</small><span>${cells(m).map(d => `<i class="gw-dot ${d > t ? 'off' : state(pick(fam, d), d)}" title="${h(dLong(d))}"></i>`).join('')}</span></div>`).join('')}</div>`}
    ${legendHtml()}<section class="card"><h2>${L('Jahre im Vergleich', 'Years compared')}</h2><table class="gw-yr"><thead><tr><th>${L('Jahr', 'Year')}</th><th></th><th>${L('Quote', 'Rate')}</th><th>${L('Tage', 'Days')}</th><th>${L('Serie', 'Streak')}</th></tr></thead><tbody>${ys.map(z => `<tr><td><button type="button" class="link" data-y="${z.y}">${z.y}</button></td><td class="gw-yb"><span><i style="width:${z.pct || 0}%"></i></span></td><td>${z.pct === null ? '–' : z.pct + ' %'}</td><td>${z.done}/${z.due}</td><td>${z.best}</td></tr>`).join('')}</tbody></table>
      <p class="small muted">${before ? L(`Dazu ${before} erledigte Tage vor dem Beginn in dieser App. `, `Plus ${before} days done before the start in this app. `) : ''}${L('Die Quote beginnt jedes Jahr neu, die Serie oben läuft weiter. Serie in der Tabelle = längste im Jahr. Monate ganz ohne Einträge zählen nicht.', 'The rate starts afresh each year, the streak above carries on. Streak in the table = longest in that year. Months without any entry do not count.')}</p>
      ${fam.length > 1 ? `<p class="small">${L('Verbunden mit: ', 'Connected with: ')}${fam.slice(1).map(z => `<a href="#ziele/gewohnheiten/${h(z.id)}">${h(z.name)}</a>`).join(', ')}</p>` : ''}<button type="button" data-act="link">${L('Vorjahre verbinden', 'Connect earlier years')}</button></section>${notes.length ? `<section class="card"><h2>${L('Kommentare', 'Comments')}</h2>${notes.map(([d, n]) => `<p><span class="muted small">${h(dLong(d))}</span><br>${h(n)}</p>`).join('')}</section>` : ''}<p><button type="button" data-act="edit">${L('Gewohnheit bearbeiten', 'Edit habit')}</button></p>`, { person: false });
  view._click = (e, act) => {
    if (act === 'm' || act === 'y') { calMode = act; return habitView(view, x); }
    if (act === 'prev' || act === 'next') { const d = new Date(+calM.slice(0, 4), +calM.slice(5) - 1 + (act === 'prev' ? -1 : 1) * (calMode === 'y' ? 12 : 1), 1, 12); calM = iso(d).slice(0, 7); return habitView(view, x); }
    if (act === 'edit') return habitForm(me(), x); if (act === 'link') return linkForm([x]);
    const yb = e.target.closest('[data-y]'); if (yb) { calM = yb.dataset.y + calM.slice(4); calMode = 'y'; habitView(view, x); return void $('.zi-nav', view).scrollIntoView({ block: 'center' }); }
    const c = e.target.closest('[data-h]'); if (c) markForm(c.dataset.h, c.dataset.d);
  };
}
// Vorgänger aus dem Archiv verbinden. Ändert nur den Verweis und auf Wunsch den Namen.
function linkForm(xs) {
  const no = linked(), cand = x => allHabits().filter(y => y.p === x.p && y.archived && y.id !== x.id && !xs.includes(y) && !family(y).includes(x) && (!no.has(y.id) || (x.prev || []).includes(y.id)));
  const box = (x, y, on) => `<label class="check"><input type="checkbox" data-x="${h(x.id)}" value="${h(y.id)}"${on ? ' checked' : ''}> ${h(y.name)} <span class="muted small">${h(y.from.slice(0, 4))}–${h((y.to || '').slice(0, 4))}</span></label>`;
  const m = modal(`<form data-raw id="gwf"><h2>${L('Vorjahre verbinden', 'Connect earlier years')}</h2><p class="small muted">${L('Der Verlauf bleibt unverändert. Du kannst die Verbindung jederzeit wieder lösen.', 'The history stays unchanged. You can disconnect at any time.')}</p>
    ${xs.map(x => { const sg = suggest(x), on = new Set([...(x.prev || []), ...sg.map(y => y.id)]), all = cand(x), rest = all.filter(y => !on.has(y.id)); return `<section class="gw-ln"><label>${L('Name', 'Name')}<input name="n-${h(x.id)}" required maxlength="80" value="${h(x.archived ? x.name : plain(x.name) || x.name)}"></label>${all.filter(y => on.has(y.id)).map(y => box(x, y, true)).join('')}${rest.length ? `<details><summary>${L('Weitere aus dem Archiv', 'More from the archive')}</summary>${rest.map(y => box(x, y, false)).join('')}</details>` : ''}</section>`; }).join('')}
    <div class="row"><button class="primary" type="submit">${L('Verbinden', 'Connect')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div></form>`);
  const f = $('#gwf', m);
  f.onsubmit = e => {
    e.preventDefault(); const got = xs.map(x => ({ id: x.id, name: f['n-' + x.id].value.trim(), prev: [...f.querySelectorAll(`[data-x="${x.id}"]:checked`)].map(c => c.value) })), ids = got.flatMap(g => g.prev);
    if (new Set(ids).size !== ids.length) return toast(L('Ein Vorgänger kann nur zu einer Gewohnheit gehören.', 'A predecessor can only belong to one habit.'), 'err');
    save('habits', o => { for (const g of got) { const y = o.habits[g.id]; if (y) { if (g.name) y.name = g.name; y.prev = g.prev; } } }); m.close();
  };
}
export function habitForm(p, x) {
  const hs = mine(p), pos = x ? hs.findIndex(y => y.id === x.id) : hs.length, b = x?.base || {};
  const m = modal(`<form data-raw id="gwf"><h2>${x ? L('Gewohnheit bearbeiten', 'Edit habit') : L('Neue Gewohnheit', 'New habit')}</h2>
    <label>${L('Name', 'Name')}<input name="name" required maxlength="80" value="${h(x?.name || '')}"></label>
    <fieldset><legend>${L('An welchen Tagen?', 'On which days?')}</legend><div class="hh-days">${[1, 2, 3, 4, 5, 6, 0].map(g => `<label><input type="checkbox" name="d${g}"${!x || x.days.includes(g) ? ' checked' : ''}><span>${h(wdShort(addD('2026-01-04', g)))}</span></label>`).join('')}</div></fieldset><p></p>
    <div class="g2"><label>${L('Zielmenge (optional)', 'Target amount (optional)')}<input name="target" type="number" inputmode="decimal" min="0" step="any" value="${h(x?.target || '')}"></label><label>${L('Einheit', 'Unit')}<input name="unit" maxlength="20" value="${h(x?.unit || '')}" placeholder="min, km …"></label></div>
    <div class="g2"><label>${L('Beginn', 'Start')}<input name="from" type="date" required max="${today()}" value="${h(x?.from || today())}"></label>${x && !x.archived ? `<label>${L('Position', 'Position')}<select name="pos">${hs.map((_, i) => `<option value="${i}"${i === pos ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>` : ''}</div>
    <fieldset><legend>${L('Erinnerungen (optional)', 'Reminders (optional)')}</legend><div id="gwrem"></div><button type="button" id="gwra">+ ${L('Uhrzeit', 'Time')}</button><p class="small muted">${L('Gilt auf jedem Gerät, auf dem Erinnerungen eingeschaltet sind.', 'Applies to every device with reminders switched on.')} <a href="#ziele/erinnern" id="gwr">${L('Erinnerungen öffnen', 'Open reminders')}</a></p></fieldset><p></p>
    <details${b.streak || b.best ? ' open' : ''}><summary>${L('Stand aus einer anderen App übernehmen', 'Carry over from another app')}</summary><div class="g3">${[['streak', 'Serie', 'Streak'], ['best', 'Beste', 'Best'], ['total', 'Tage gesamt', 'Total days']].map(([k, de, en]) => `<label>${L(de, en)}<input name="${k}" type="number" inputmode="numeric" min="0" value="${h(b[k] || '')}"></label>`).join('')}</div><p class="small muted">${L('Stand am Tag vor dem Beginn.', 'As of the day before the start.')}</p></details>
    <div class="row between"><div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div>${x ? `<div class="row"><button type="button" id="gwa">${x.archived ? L('Zurückholen', 'Restore') : L('Archivieren', 'Archive')}</button><button type="button" class="danger" id="gwd">${L('Löschen', 'Delete')}</button></div>` : ''}</div></form>`);
  const f = $('#gwf', m); $('#gwr', m).onclick = () => m.close();
  const rem = structuredClone(x?.remind || []), box = $('#gwrem', m), checked = el => [0, 1, 2, 3, 4, 5, 6].filter(g => el.querySelector(`[data-g="${g}"]`).checked);
  const readRem = () => box.querySelectorAll('.gw-rem').forEach((el, i) => { rem[i] = { t: $('input[type=time]', el).value, d: checked(el) }; });
  const drawRem = () => { box.innerHTML = rem.map((r, i) => `<div class="gw-rem"><div class="row between"><input type="time" value="${h(r.t)}" aria-label="${L('Uhrzeit', 'Time')}"><button type="button" class="gv-x" data-rx="${i}" aria-label="${L('Entfernen', 'Remove')}">×</button></div><div class="hh-days">${[1, 2, 3, 4, 5, 6, 0].map(g => `<label><input type="checkbox" data-g="${g}"${r.d.includes(g) ? ' checked' : ''}><span>${h(wdShort(addD('2026-01-04', g)))}</span></label>`).join('')}</div></div>`).join(''); };
  box.onclick = e => { const b = e.target.closest('[data-rx]'); if (b) { readRem(); rem.splice(+b.dataset.rx, 1); drawRem(); } };
  $('#gwra', m).onclick = () => { readRem(); rem.push({ t: '', d: [0, 1, 2, 3, 4, 5, 6].filter(g => f['d' + g].checked) }); drawRem(); box.lastElementChild.querySelector('input').focus(); };
  drawRem();
  f.onsubmit = e => {
    e.preventDefault(); const name = f.name.value.trim(), days = [0, 1, 2, 3, 4, 5, 6].filter(g => f['d' + g].checked); if (!name) return;
    if (!days.length) return toast(L('Bitte mindestens einen Tag wählen.', 'Please choose at least one day.'), 'err');
    readRem(); const remind = rem.filter(r => r.t); if (remind.some(r => !r.d.length)) return toast(L('Bitte bei jeder Erinnerung mindestens einen Tag wählen.', 'Please choose at least one day for each reminder.'), 'err');
    const body = { name, days, target: +f.target.value || null, unit: f.unit.value.trim(), remind, from: f.from.value, base: { streak: +f.streak.value || 0, best: +f.best.value || 0, total: +f.total.value || 0 } }, np = f.pos ? +f.pos.value : null;
    save('habits', o => {
      const hid = x?.id || newId('h'), was = o.habits[hid], yst = addD(today(), -1);
      if (was && String(was.days) !== String(days) && was.from <= yst) { const l = was.daysLog ||= []; if (!l.length || l.at(-1).to < yst) l.push({ to: yst, days: was.days }); } // alte Wochentage gelten für die Vergangenheit weiter
      o.habits[hid] = { ...(o.habits[hid] || { id: hid, p: p.id, order: Object.keys(o.habits).length }), ...body };
      if (np !== null && np !== pos) { const ids = hs.map(y => y.id).filter(y => y !== hid); ids.splice(np, 0, hid); ids.forEach((y, i) => { if (o.habits[y]) o.habits[y].order = i; }); }
    }); m.close();
  };
  $('#gwa', m)?.addEventListener('click', () => { save('habits', o => { const y = o.habits[x.id]; if (y.archived) { y.archived = false; delete y.to; } else { y.archived = true; y.to = today(); } }); m.close(); });
  $('#gwd', m)?.addEventListener('click', async () => { m.close(); if (await confirmBox(L(`„${x.name}“ mit dem ganzen Verlauf löschen? Archivieren behält den Verlauf.`, `Delete “${x.name}” and its whole history? Archiving keeps the history.`), { ok: L('Löschen', 'Delete'), danger: true })) { const ys = [...Vt().docs.keys()].filter(k => k.startsWith('day-')); await save('habits', o => { delete o.habits[x.id]; }); for (const k of ys) await save(k, o => { if (!o.log?.[x.id]) return false; delete o.log[x.id]; }); location.hash = '#ziele/gewohnheiten'; } });
}

// ---------- Wochenrückblick ----------
let wkOff = 0;
export function weekView(view) {
  const p = me(), t = today(), mo = addD(monday(t), wkOff * 7), ds = Array.from({ length: 7 }, (_, i) => addD(mo, i)), hs = p ? mine(p) : [], r = total(hs.map(x => family(x)), mo, ds[6]);
  let bd = 0, bn = 0, good = 0; if (p) { for (const d of ds) for (const b of day(p, d).big || []) { bn++; if (b.d) bd++; } let d = day(p, t).mood ? t : addD(t, -1); while (day(p, d).mood === 'good') { good++; d = addD(d, -1); } }
  const lvl = d => { if (d > t) return 'x'; const q = rate(hs, d, d).pct; return q === null ? 'x' : q >= 80 ? '3' : q >= 40 ? '2' : q > 0 ? '1' : '0'; };
  page(view, L('Wochenrückblick', 'Weekly review'), !p ? '' : `
    <div class="row between zi-nav"><button type="button" data-act="prev" aria-label="${L('Woche zurück', 'Previous week')}">‹</button><span><b>${L('Woche', 'Week')} ${+weekKey(mo).slice(6)}</b> <span class="muted small">${h(at(mo).toLocaleDateString(loc(), { day: 'numeric', month: 'short' }))} – ${h(at(ds[6]).toLocaleDateString(loc(), { day: 'numeric', month: 'short' }))}</span></span><button type="button" data-act="next" ${wkOff >= 0 ? 'disabled' : ''} aria-label="${L('Woche vor', 'Next week')}">›</button></div>
    <div class="kpis card gw-k"><div><p class="mid" id="gwpct">${r.pct === null ? '–' : r.pct + ' %'}</p><p class="label">${L('Gewohnheiten erledigt', 'habits done')}</p></div><div><p class="mid">${bn ? Math.round(bd / bn * 100) + ' %' : '–'}</p><p class="label">${L('Big 3 erledigt', 'Big 3 done')}</p></div><div><p class="mid">${good}</p><p class="label">${L('gute Tage in Folge', 'good days in a row')}</p></div></div>
    <section class="card"><div class="gw-7 gw-bars">${ds.map(d => { const q = rate(hs, d, d).pct, big = day(p, d).big || []; return `<div class="${d === t ? 'now' : ''}" title="${h(dLong(d))}: ${q === null ? '–' : q + ' %'}"><span><i style="height:${q || 0}%"></i></span>${[0, 1, 2].map(i => `<em class="${big[i]?.d ? 'on' : ''}"></em>`).join('')}<small>${h(wdShort(d))}</small></div>`; }).join('')}</div><p class="small muted">${L('Balken = erledigte Gewohnheiten. Punkte = Big 3.', 'Bar = habits done. Dots = Big 3.')}</p></section>
    <section class="card"><h2>${L('Wochenziele', 'Week goals')}</h2>${weekItems(p, weekKey(mo))}</section>
    <section class="card"><h2>${L('Serien', 'Streaks')}</h2>${hs.map(x => ({ x, s: stats(x) })).sort((a, b) => b.s.streak - a.s.streak).map(({ x, s }) => `<div class="gw-st"><span>${h(x.name)}</span><b>${s.streak}</b><small class="muted">${L('beste', 'best')} ${s.best}</small></div>`).join('') || `<p class="muted">${L('Noch keine Gewohnheiten.', 'No habits yet.')}</p>`}</section>
    <section class="card"><h2>${L('Letzte 12 Wochen', 'Last 12 weeks')}</h2><div class="gw-heat">${Array.from({ length: 12 }, (_, w) => Array.from({ length: 7 }, (_, i) => { const d = addD(monday(t), (w - 11) * 7 + i); return `<i class="l${lvl(d)}" title="${h(dLong(d))}"></i>`; }).join('')).join('')}</div></section>`);
  if (!p) return;
  bindWeek(view, p, weekKey(mo));
  view._click = (e, act) => { if (act === 'prev' || act === 'next') { wkOff += act === 'prev' ? -1 : 1; return weekView(view); } view._week(e); };
}

// ---------- Übernahme aus der Importdatei ----------
const DAY = /^\d{4}-\d\d-\d\d$/;
const num = v => Math.max(0, Math.trunc(+v) || 0);
export function readHabits(xs, okId) {
  return (Array.isArray(xs) ? xs : []).filter(x => x && okId(x.id) && typeof x.name === 'string' && /^\d{4}-\d\d-\d\d$/.test(x.from)).slice(0, 200).map((x, i) => ({
    habit: { id: x.id, name: x.name.trim().slice(0, 80), days: [0, 1, 2, 3, 4, 5, 6].filter(g => Array.isArray(x.days) ? x.days.includes(g) : true), unit: '', target: null, from: x.from, order: i, ...(x.archived === true ? { archived: true } : {}), ...(DAY.test(x.to) ? { to: x.to } : {}), notes: Object.fromEntries(Object.entries(x.notes || {}).filter(([d, n]) => DAY.test(d) && typeof n === 'string').map(([d, n]) => [d, n.slice(0, 500)])), base: { streak: num(x.base?.streak), best: num(x.base?.best), total: num(x.base?.total) } },
    log: Object.entries(x.log || {}).filter(([d, v]) => /^\d{4}-\d\d-\d\d$/.test(d) && (['d', 'm', 's'].includes(v) || (typeof v === 'number' && v >= 0)))
  }));
}
export async function applyHabits(list) { // list: [{p, habit, log}]
  let n = 0; const fresh = list.filter(x => !doc('habits')?.habits?.[x.habit.id]); if (!fresh.length) return 0;
  const years = new Set(fresh.flatMap(x => x.log.map(([d]) => d.slice(0, 4))));
  for (const y of years) await save('day-' + y, o => { o.log ||= {}; for (const x of fresh) for (const [d, v] of x.log) if (d.startsWith(y)) { const l = o.log[x.habit.id] ||= {}; l[d] ??= v; } });
  await save('habits', o => { n = 0; for (const x of fresh) if (!o.habits[x.habit.id]) { o.habits[x.habit.id] = { ...x.habit, p: x.p }; n++; } });
  return n;
}
