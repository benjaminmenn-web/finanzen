// Ziele: 5-Punkte-Plan, Ziele, Monatsplan, Checkliste je Person und Entwicklungspläne für die Familie.
// Alles liegt verschlüsselt im Tresor-Dokument "goals" – im Code stehen bewusst keine persönlichen Inhalte.
// { people: {id: Person}, checklist: [{id, group, text}], lists: {id: Liste}, kidAreas: siehe kinder.js }
// Person: { id, name, order, mission, ultimate, values:[Text], reviewed: "JJJJ-MM-TT",
//           plan:[{id, a, text, done}], goals:[{id, a, h: q|y|y3|y5|y10, y: Jahr, q: Quartal, text, why, p: 0..100, target, cur, unit}], weeks:[{id, w: "JJJJ-Wnn", text, done}], months:[{id, m: "JJJJ-MM", a, text, done}], check:{Punkt-ID: "JJJJ-MM-TT"}, reviews: siehe checkliste.js }; ein Ziel aus der Checkliste trägt from: Punkt-ID
// Liste (z. B. Entwicklungsplan eines Kindes): { id, name, order, kind: child|project, note, items:[{id, g: Gruppe, text, note, s: open|started|done}] }; Kinder zeigt kinder.js an
// Die Oberfläche ist zweisprachig (lang()), deshalb data-raw.
import { app } from './app.js';
import { h, $, toast, modal, confirmBox } from './ui.js';
import { lang } from './i18n.js';
import { device } from './store.js';
import { newId } from './vault.js';
import * as GW from './gewohnheiten.js';
import { remindView } from './erinnern.js';
import { checkView, checkSummary } from './checkliste.js';

export const L = (de, en) => lang() === 'en' ? en : de;
const Vt = () => app.vault;
export const pad = n => String(n).padStart(2, '0');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const loc = () => lang() === 'en' ? 'en-GB' : 'de-DE';
export const dLong = s => new Date(s + 'T12:00:00').toLocaleDateString(loc(), { day: 'numeric', month: 'long', year: 'numeric' });
const mLong = m => new Date(m + '-15T12:00:00').toLocaleDateString(loc(), { month: 'long', year: 'numeric' });
const opt = (v, cur, label) => `<option value="${h(v)}"${String(v) === String(cur) ? ' selected' : ''}>${h(label)}</option>`;
const empty = () => ({ people: {}, checklist: [], lists: {} });

export const AREAS = [['moral', 'Moral', 'Moral'], ['family', 'Familie', 'Family'], ['fin', 'Finanzen', 'Financial'], ['health', 'Gesundheit', 'Health'], ['care', 'Für andere da sein', 'Care for others']];
const KSS = ['kss', 'Behalten, anfangen, aufhören', 'Keep, start, stop'];
const HORIZON = [['q', 'Quartal', 'Quarter'], ['y', 'Jahr', 'Year'], ['y3', '3 Jahre', '3 years'], ['y5', '5 Jahre', '5 years'], ['y10', '10 Jahre', '10 years']];
const span = hz => +hz.slice(1) || 1; // Jahre, die ein Ziel abdeckt
const aName = k => { const a = [...AREAS, KSS].find(x => x[0] === k) || AREAS[0]; return L(a[1], a[2]); };

export const goalsDoc = () => Vt()?.docs.get('goals')?.obj || null;
const D = () => goalsDoc() || empty();
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(b.name);
const people = () => Object.values(D().people || {}).filter(Boolean).sort(byOrder);
export const lists = () => Object.values(D().lists || {}).filter(Boolean).sort(byOrder);

let queue = Promise.resolve();
export function save(fn) {
  queue = queue.then(() => Vt().mutate('goals', o => { o.people ||= {}; o.checklist ||= []; o.lists ||= {}; return fn(o); }, empty))
    .then(() => Vt().emit('goals'))
    .catch(e => { console.error(e); toast(L('Speichern fehlgeschlagen: ', 'Could not save: ') + e.message, 'err'); Vt().emit('goals'); });
  return queue;
}
export const saveP = (id, fn) => save(o => { const p = o.people[id]; if (!p) return false; return fn(p, o); });
export const saveL = (id, fn) => save(o => { const l = o.lists[id]; if (!l) return false; return fn(l, o); });

// ---------- Wessen Plan? (je Gerät gemerkt) ----------
let who = null;
const whoKey = () => 'goalsWho:' + (app.user?.id || 'x');
export async function loadWho(householdName) {
  who = (await device.get(whoKey())) || null;
  if (!who && householdName) who = people().find(p => p.name === householdName)?.id || null;
}
export const personName = id => D().people?.[id]?.name || '';
export const me = () => people().find(p => p.id === who) || people()[0] || null;

export function summary() {
  const p = me(); if (!p) return L('5-Punkte-Plan, Ziele, Checkliste', '5-point plan, goals, checklist');
  const open = (p.plan || []).filter(x => !x.done).length, c = checkSummary(p);
  return `${p.name} · ${L(`${open} offene Punkte im Plan`, `${open} open points in the plan`)}${c ? ` · ${c}` : ''}`;
}

// ---------- Gemeinsamer Rahmen ----------
let year = new Date().getFullYear(), month = today().slice(0, 7), focusAfter = null;
const opened = new Map(); // auf-/zugeklappte Gruppen über das Neuzeichnen hinweg merken
export const rememberOpen = (k, v) => opened.set(k, v);
export const isOpen = (k, def) => opened.has(k) ? opened.get(k) : def;

export function page(view, title, body, { person = true } = {}) {
  const ps = people(), p = me();
  if (person && !p) return start(view);
  view.innerHTML = `<div data-raw class="hh gv zi">
    <div class="row between"><h1>${title}</h1>${person && ps.length > 1 ? `<div class="seg" role="group" aria-label="${L('Person', 'Person')}">${ps.map(x => `<button type="button" data-who="${h(x.id)}" aria-pressed="${x.id === p.id}" class="${x.id === p.id ? 'on' : ''}">${h(x.name)}</button>`).join('')}</div>` : ''}</div>
    ${body}
    <p class="hh-links"><button class="link" type="button" data-act="people">${L('Personen ändern', 'Change people')}</button><button class="link" type="button" data-act="import">${L('Aus Datei übernehmen', 'Import from file')}</button></p></div>`;
  view.onclick = e => {
    const w = e.target.closest('[data-who]'); if (w) { who = w.dataset.who; device.set(whoKey(), who); Vt().emit('goals'); return; }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'people') return peopleForm(); if (act === 'import') return importForm();
    view._click?.(e, act);
  };
  view.onsubmit = null; view.onchange = null; view._click = null; view._day = null;
  view.querySelectorAll('details[data-g]').forEach(d => { d.ontoggle = () => opened.set(d.dataset.g, d.open); });
  if (focusAfter) { const f = document.getElementById(focusAfter); focusAfter = null; f?.focus(); }
}
function start(view) {
  view.innerHTML = `<div data-raw class="hh"><section class="card hh-setup"><h1>${L('Ziele einrichten', 'Set up goals')}</h1>
    <p class="muted">${L('Jede Person bekommt einen eigenen Plan. Wer Zugang zur App hat, kann alle Pläne sehen.', 'Each person gets their own plan. Everyone with access to the app can see all plans.')}</p>
    <div class="row"><button class="primary" type="button" data-act="import">${L('Aus Datei übernehmen', 'Import from file')}</button><button type="button" data-act="people">${L('Leer anfangen', 'Start empty')}</button></div></section></div>`;
  view.onclick = e => { const a = e.target.closest('[data-act]')?.dataset.act; if (a === 'import') importForm(); if (a === 'people') peopleForm(); };
}
const check = (id, on, text, sub) => `<button class="hh-chk${on ? ' on' : ''}" type="button" data-chk="${h(id)}" aria-pressed="${!!on}"><i></i><span>${h(text)}${sub ? `<small class="muted">${h(sub)}</small>` : ''}</span></button>`;
const pen = id => `<button class="gv-x" type="button" data-edit="${h(id)}" aria-label="${h(L('Bearbeiten', 'Edit'))}">✎</button>`;
const addForm = (key, ph) => `<form class="gv-add" data-add="${h(key)}"><input id="zi-add-${h(key)}" name="t" maxlength="600" placeholder="${h(ph)}" aria-label="${h(ph)}"><button type="submit">${L('Hinzufügen', 'Add')}</button></form>`;
function onAdd(view, fn) {
  view.onsubmit = e => {
    const f = e.target.closest('[data-add]'); if (!f) return; e.preventDefault();
    const text = f.t.value.trim(); if (!text) return;
    focusAfter = 'zi-add-' + f.dataset.add; fn(f.dataset.add, text);
  };
}
// Ein Punkt bearbeiten: Text, Bereich, löschen
function itemForm(x, areas, put, del, extra = '') {
  const d = modal(`<form data-raw id="zif"><h2>${L('Punkt bearbeiten', 'Edit item')}</h2>
    <label>${L('Text', 'Text')}<textarea name="text" rows="5" required maxlength="600">${h(x.text)}</textarea></label>
    ${areas ? `<label>${L('Bereich', 'Area')}<select name="a">${areas.map(([k]) => opt(k, x.a, aName(k))).join('')}</select></label>` : ''}${extra}
    <div class="row between"><div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div><button type="button" class="danger" id="zidel">${L('Löschen', 'Delete')}</button></div></form>`);
  const f = $('#zif', d);
  f.onsubmit = e => { e.preventDefault(); const text = f.text.value.trim(); if (!text) return; put({ text, ...(areas ? { a: f.a.value } : {}) }, f); d.close(); };
  $('#zidel', d).onclick = () => { del(); d.close(); };
}
export const patch = (arr, id, b) => { const x = (arr || []).find(y => y.id === id); if (x) Object.assign(x, b); };

// ---------- 5-Punkte-Plan ----------
function planView(view) {
  const p = me(), all = p?.plan || [], age = p?.reviewed ? Math.round((Date.parse(today()) - Date.parse(p.reviewed)) / 864e5) : null;
  page(view, L('5-Punkte-Plan', '5-point plan'), !p ? '' : `
    <div class="${age === null || age > 31 ? 'gv-now' : 'card'} row between zi-rev"><span>${p.reviewed ? L(`Zuletzt durchgesehen am ${dLong(p.reviewed)}`, `Last reviewed on ${dLong(p.reviewed)}`) : L('Noch nicht durchgesehen. Gedacht ist einmal im Monat.', 'Not reviewed yet. Aim for once a month.')}</span><button type="button" data-act="rev">${L('Heute durchgesehen', 'Reviewed today')}</button></div>
    ${AREAS.map(([k]) => {
      const xs = all.filter(x => x.a === k), open = xs.filter(x => !x.done), done = xs.filter(x => x.done);
      const li = x => `<li class="gv-li">${check(x.id, x.done, x.text)}${pen(x.id)}</li>`;
      return `<section class="hh-rt gv-ph"><div class="hh-rth"><b>${h(aName(k))}</b><span class="muted small">${L(`${open.length} offen`, `${open.length} open`)}</span></div>
        <ul>${open.map(li).join('')}</ul>${done.length ? `<details data-g="p-${k}"${isOpen('p-' + k, false) ? ' open' : ''}><summary>${L(`Erledigt (${done.length})`, `Done (${done.length})`)}</summary><ul>${done.map(li).join('')}</ul></details>` : ''}
        ${addForm(k, L('+ Punkt hinzufügen', '+ Add item'))}</section>`;
    }).join('')}`);
  if (!p) return;
  onAdd(view, (a, text) => saveP(p.id, q => { (q.plan ||= []).push({ id: newId('p'), a, text, done: false }); }));
  view._click = (e, act) => {
    if (act === 'rev') return void saveP(p.id, q => { q.reviewed = today(); });
    const c = e.target.closest('[data-chk]')?.dataset.chk; if (c) return void saveP(p.id, q => { const x = q.plan.find(y => y.id === c); if (x) x.done = !x.done; });
    const x = all.find(y => y.id === e.target.closest('[data-edit]')?.dataset.edit);
    if (x) itemForm(x, AREAS, b => saveP(p.id, q => patch(q.plan, x.id, b)), () => saveP(p.id, q => { q.plan = q.plan.filter(y => y.id !== x.id); }));
  };
}

// ---------- Ziele ----------
const inYear = (g, y) => y <= g.y && y > g.y - span(g.h); // Mehrjahresziele tragen das Zieljahr
export const prog = g => +g.target > 0 ? Math.min(100, Math.round((+g.cur || 0) / g.target * 100)) : (+g.p || 0);
// Im Plan? Fortschritt gegen die verstrichene Zeit, mit 10 Punkten Spielraum
function track(g) {
  if (prog(g) >= 100) return 'done';
  if (g.h === 'q' && !g.q) return null; // Quartal nicht bekannt
  const a = g.h === 'q' ? new Date(g.y, (g.q - 1) * 3, 1) : new Date(g.y - span(g.h) + 1, 0, 1), b = g.h === 'q' ? new Date(g.y, g.q * 3, 1) : new Date(g.y + 1, 0, 1);
  return prog(g) + 10 >= Math.min(1, Math.max(0, (Date.now() - a) / (b - a))) * 100 ? 'on' : 'behind';
}
const TR = { on: ['im Plan', 'on track'], behind: ['im Rückstand', 'behind'], done: ['geschafft', 'done'] };
// Wochenziele: auf der Ziele-Seite und im Wochenrückblick dieselbe Liste
export function weekItems(p, w) {
  const xs = (p.weeks || []).filter(x => x.w === w);
  return `<ul class="zi-wk">${xs.map(x => `<li class="gv-li">${check(x.id, x.done, x.text)}<button class="gv-x" type="button" data-wdel="${h(x.id)}" aria-label="${h(L('Entfernen', 'Remove'))}">×</button></li>`).join('')}</ul>${addForm('week', L('+ Was muss diese Woche passieren?', '+ What has to happen this week?'))}`;
}
export function bindWeek(view, p, w) {
  onAdd(view, (_, text) => saveP(p.id, q => { (q.weeks ||= []).push({ id: newId('w'), w, text, done: false }); }));
  view._week = e => {
    const c = e.target.closest('[data-chk]')?.dataset.chk; if (c) return void saveP(p.id, q => { const x = (q.weeks || []).find(y => y.id === c); if (x) x.done = !x.done; });
    const d = e.target.closest('[data-wdel]')?.dataset.wdel; if (d) saveP(p.id, q => { q.weeks = q.weeks.filter(y => y.id !== d); });
  };
}
function goalsView(view) {
  const p = me(), all = (p?.goals || []).filter(g => inYear(g, year));
  const avg = k => { const xs = all.filter(g => g.h === k); return xs.length ? Math.round(xs.reduce((s, g) => s + prog(g), 0) / xs.length) : null; };
  const carry = (p?.goals || []).filter(g => g.h === 'y' && g.y === year - 1 && prog(g) < 100), can = carry.length && !all.some(g => g.h === 'y');
  const wk = GW.weekKey(today()), cnt = s => all.filter(g => track(g) === s).length;
  page(view, L('Ziele', 'Goals'), !p ? '' : `
    <section class="card"><h2>${L('Diese Woche', 'This week')} <span class="muted small">${L('Woche', 'week')} ${+wk.slice(6)}</span></h2>${weekItems(p, wk)}</section>
    <section class="card"><div class="row between"><h2>${L('Leitbild', 'Mission')}</h2><button class="gv-x" type="button" data-act="mission" aria-label="${h(L('Leitbild bearbeiten', 'Edit mission'))}">✎</button></div>
      ${p.mission ? `<p class="lead">${h(p.mission)}</p>` : `<p class="muted">${L('Noch nichts eingetragen.', 'Nothing entered yet.')}</p>`}
      ${p.ultimate ? `<p><span class="label">${L('Oberstes Ziel', 'Ultimate goal')}</span><br>${h(p.ultimate)}</p>` : ''}
      ${p.values?.length ? `<p class="label">${L('Werte', 'Values')}</p><ul class="zi-values">${p.values.map(v => `<li>${h(v)}</li>`).join('')}</ul>` : ''}</section>
    <div class="row between zi-nav"><button type="button" data-act="prev" aria-label="${L('Jahr zurück', 'Previous year')}">‹</button><b>${year}</b><button type="button" data-act="next" aria-label="${L('Jahr vor', 'Next year')}">›</button></div>
    <div class="kpis card">${HORIZON.filter(([k], i) => i < 3 || avg(k) !== null).map(([k, de, en]) => `<div><p class="label">${L(de, en)}</p><p class="mid">${avg(k) === null ? '–' : avg(k) + ' %'}</p></div>`).join('')}</div>
    <p class="row zi-tr">${['on', 'behind', 'done'].map(s => `<span class="tag ${s}">${cnt(s)} ${L(...TR[s])}</span>`).join('')}</p>
    ${can ? `<div class="note"><p>${L(`Aus ${year - 1} sind ${carry.length} Jahresziele noch nicht bei 100 %.`, `${carry.length} yearly goals from ${year - 1} are not at 100 % yet.`)}</p><button type="button" data-act="carry">${L(`Nach ${year} übernehmen`, `Carry over to ${year}`)}</button></div>` : ''}
    ${AREAS.map(([k]) => `<section class="card zi-area"><h2>${h(aName(k))}</h2>
      ${HORIZON.map(([hz, de, en]) => { const xs = all.filter(g => g.a === k && g.h === hz); return xs.length ? `<h3>${L(de, en)}${span(hz) > 1 ? '' : ' ' + year}</h3>${xs.map(g => `<div class="zi-goal"><div class="row between"><span>${h(g.text)}${g.why ? `<small class="muted">${h(g.why)}</small>` : ''}${track(g) ? ` <span class="tag ${track(g)}">${h(L(...TR[track(g)]))}</span>` : ''}</span>${pen(g.id)}</div>
        <div class="zi-prog"><span class="hh-bar"><span style="width:${prog(g)}%"></span></span>${+g.target > 0 ? `<label class="zi-cur"><input data-cur="${h(g.id)}" type="number" inputmode="decimal" step="any" min="0" value="${h(+g.cur || 0)}" aria-label="${h(L('Aktueller Wert', 'Current value'))}"><span>/ ${h(g.target)} ${h(g.unit || '')}</span></label>` : `<select data-p="${h(g.id)}" aria-label="${h(L('Fortschritt', 'Progress'))}">${[...new Set([0, 25, 50, 75, 100, +g.p || 0])].sort((a, b) => a - b).map(n => opt(n, +g.p || 0, n + ' %')).join('')}</select>`}</div></div>`).join('')}` : ''; }).join('')}
      <button class="link" type="button" data-new="${k}">+ ${L('Ziel', 'Goal')}</button></section>`).join('')}`);
  if (!p) return;
  view.onchange = e => { const { p: id, cur } = e.target.dataset || {}; if (id) saveP(p.id, q => patch(q.goals, id, { p: +e.target.value })); if (cur) saveP(p.id, q => patch(q.goals, cur, { cur: Math.max(0, +e.target.value || 0) })); };
  bindWeek(view, p, wk);
  view._click = (e, act) => {
    if (act === 'prev' || act === 'next') { year += act === 'prev' ? -1 : 1; return goalsView(view); }
    if (act === 'mission') return missionForm(p);
    if (act === 'carry') return void saveP(p.id, q => { if (!(q.goals || []).some(g => g.h === 'y' && g.y === year)) q.goals.push(...carry.map(g => ({ ...g, id: newId('g'), y: year, p: 0, cur: 0 }))); });
    const a = e.target.closest('[data-new]')?.dataset.new; if (a) return goalForm(p, { a, h: 'y', y: year, text: '', p: 0 });
    const g = all.find(y => y.id === e.target.closest('[data-edit]')?.dataset.edit); if (g) return goalForm(p, g);
    view._week(e);
  };
}
export function goalForm(p, g) {
  const d = modal(`<form data-raw id="zif"><h2>${g.id ? L('Ziel bearbeiten', 'Edit goal') : L('Neues Ziel', 'New goal')}</h2>${g.hint ? `<p class="note small">${h(g.hint)}</p>` : ''}
    <label>${L('Ziel (messbar und mit Termin)', 'Goal (measurable, with a date)')}<textarea name="text" rows="3" required maxlength="600">${h(g.text)}</textarea></label>
    <div class="g2"><label>${L('Bereich', 'Area')}<select name="a">${AREAS.map(([k]) => opt(k, g.a, aName(k))).join('')}</select></label>
    <label>${L('Zeitraum', 'Period')}<select name="h">${HORIZON.map(([k, de, en]) => opt(k, g.h, L(de, en))).join('')}</select></label></div>
    <label>${L('Jahr (bei mehreren Jahren: Zieljahr)', 'Year (for several years: target year)')}<input name="y" type="number" inputmode="numeric" min="2000" max="2100" required value="${h(g.y)}"></label>
    <label id="ziq">${L('Quartal', 'Quarter')}<select name="q">${opt('', g.q || '', '–')}${[1, 2, 3, 4].map(n => opt(n, g.id ? g.q || '' : Math.ceil((new Date().getMonth() + 1) / 3), 'Q' + n)).join('')}</select></label>
    <div class="g2"><label>${L('Zielwert (optional)', 'Target number (optional)')}<input name="target" type="number" inputmode="decimal" min="0" step="any" value="${h(g.target || '')}"></label><label>${L('Einheit', 'Unit')}<input name="unit" maxlength="20" value="${h(g.unit || '')}"></label></div>
    <label>${L('Warum ist es wichtig? (optional)', 'Why does it matter? (optional)')}<textarea name="why" rows="2" maxlength="500">${h(g.why || '')}</textarea></label>
    <div class="row between"><div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div>${g.id ? `<button type="button" class="danger" id="zidel">${L('Löschen', 'Delete')}</button>` : ''}</div></form>`);
  const f = $('#zif', d);
  const sync = () => { $('#ziq', d).hidden = f.h.value !== 'q'; }; sync();
  f.h.onchange = () => { if (!g.id) f.y.value = year + span(f.h.value) - 1; sync(); };
  f.onsubmit = e => {
    e.preventDefault(); const text = f.text.value.trim(); if (!text) return;
    const b = { text, a: f.a.value, h: f.h.value, y: +f.y.value, q: f.h.value === 'q' ? +f.q.value || null : null, target: +f.target.value || null, unit: f.unit.value.trim(), why: f.why.value.trim() };
    saveP(p.id, q => { if (g.id) patch(q.goals, g.id, b); else (q.goals ||= []).push({ id: newId('g'), p: 0, ...(g.from ? { from: g.from } : {}), ...b }); }); d.close();
  };
  $('#zidel', d)?.addEventListener('click', () => { saveP(p.id, q => { q.goals = q.goals.filter(y => y.id !== g.id); }); d.close(); });
}
function missionForm(p) {
  const d = modal(`<form data-raw id="zif"><h2>${L('Leitbild', 'Mission')}</h2>
    <label>${L('Leitbild', 'Mission')}<textarea name="m" rows="3" maxlength="1000">${h(p.mission || '')}</textarea></label>
    <label>${L('Oberstes Ziel', 'Ultimate goal')}<textarea name="u" rows="3" maxlength="1000">${h(p.ultimate || '')}</textarea></label>
    <label>${L('Werte – einer pro Zeile', 'Values – one per line')}<textarea name="v" rows="5" maxlength="2000">${h((p.values || []).join('\n'))}</textarea></label>
    <div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div></form>`);
  const f = $('#zif', d);
  f.onsubmit = e => { e.preventDefault(); const b = { mission: f.m.value.trim(), ultimate: f.u.value.trim(), values: f.v.value.split('\n').map(x => x.trim()).filter(Boolean) }; saveP(p.id, q => { Object.assign(q, b); }); d.close(); };
}

// ---------- Monatsplan ----------
const shiftM = (m, n) => { const d = new Date(+m.slice(0, 4), +m.slice(5) - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
function monthView(view) {
  const p = me(), xs = (p?.months || []).filter(x => x.m === month), prev = shiftM(month, -1), open = (p?.months || []).filter(x => x.m === prev && !x.done);
  page(view, L('Monatsplan', 'Monthly plan'), !p ? '' : `
    <div class="row between zi-nav"><button type="button" data-act="prev" aria-label="${L('Monat zurück', 'Previous month')}">‹</button><span><b>${h(mLong(month))}</b> <span class="muted small">${xs.filter(x => x.done).length}/${xs.length}</span></span><button type="button" data-act="next" aria-label="${L('Monat vor', 'Next month')}">›</button></div>
    ${!xs.length && open.length ? `<div class="note"><p>${L(`Im ${mLong(prev)} sind ${open.length} Punkte offen geblieben.`, `${open.length} items were left open in ${mLong(prev)}.`)}</p><button type="button" data-act="carry">${L('In diesen Monat kopieren', 'Copy to this month')}</button></div>` : ''}
    ${[...AREAS, KSS].map(([k]) => { const ys = xs.filter(x => x.a === k); return `<section class="hh-rt gv-ph${ys.length && ys.every(x => x.done) ? ' ok' : ''}"><div class="hh-rth"><b>${h(aName(k))}</b></div>
      <ul>${ys.map(x => `<li class="gv-li">${check(x.id, x.done, x.text)}${pen(x.id)}</li>`).join('')}</ul>${addForm(k, L('+ Punkt hinzufügen', '+ Add item'))}</section>`; }).join('')}`);
  if (!p) return;
  onAdd(view, (a, text) => { const m = month; saveP(p.id, q => { (q.months ||= []).push({ id: newId('m'), m, a, text, done: false }); }); });
  view._click = (e, act) => {
    if (act === 'prev' || act === 'next') { month = shiftM(month, act === 'prev' ? -1 : 1); return monthView(view); }
    if (act === 'carry') { const m = month; return void saveP(p.id, q => { if (!q.months.some(x => x.m === m)) q.months.push(...open.map(x => ({ ...x, id: newId('m'), m }))); }); }
    const c = e.target.closest('[data-chk]')?.dataset.chk; if (c) return void saveP(p.id, q => { const x = q.months.find(y => y.id === c); if (x) x.done = !x.done; });
    const x = xs.find(y => y.id === e.target.closest('[data-edit]')?.dataset.edit);
    if (x) itemForm(x, [...AREAS, KSS], b => saveP(p.id, q => patch(q.months, x.id, b)), () => saveP(p.id, q => { q.months = q.months.filter(y => y.id !== x.id); }));
  };
}

// ---------- Familie: Projekte (Entwicklungspläne der Kinder: kinder.js) ----------
export const NEXT = { open: 'started', started: 'done', done: 'open', check: 'done' };
export const ST = s => ({ open: L('offen', 'open'), started: L('angefangen', 'started'), done: L('erledigt', 'done'), check: L('wartet auf Bestätigung', 'waiting for confirmation') }[s] || s);
function familyView(view) {
  const ls = lists().filter(l => l.kind === 'project');
  page(view, L('Familie', 'Family'), `<p><a class="btn" href="#kinder">${L('Entwicklungspläne der Kinder', "The children's development plans")} ›</a></p><p class="muted small">${L('Tippen wechselt: offen, angefangen, erledigt.', 'Tap to change: open, started, done.')}</p>
    ${[['project', 'Projekte', 'Projects']].map(([kind, de, en]) => {
      const ks = ls;
      return ks.length ? `<h2>${L(de, en)}</h2><div class="grid">${ks.map(l => {
        const it = l.items || [], dn = it.filter(x => x.s === 'done').length;
        return `<section class="card zi-list"><div class="row between"><div><h2>${h(l.name)}</h2><p class="small muted">${L(`${dn} von ${it.length} geschafft`, `${dn} of ${it.length} done`)}${l.note ? ' · ' + h(l.note) : ''}</p></div><button class="gv-x" type="button" data-list="${h(l.id)}" aria-label="${h(L('Liste bearbeiten', 'Edit list'))}">✎</button></div>
          <span class="hh-bar"><span style="width:${it.length ? Math.round(dn / it.length * 100) : 0}%"></span></span>
          ${[...new Set(it.map(x => x.g || ''))].map(g => { const xs = it.filter(x => (x.g || '') === g), d2 = xs.filter(x => x.s === 'done').length, key = 'f-' + l.id + '-' + g;
            const ul = `<ul>${xs.map(x => `<li class="gv-li"><button class="hh-chk zi-st ${h(x.s)}${x.s === 'done' ? ' on' : ''}" type="button" data-st="${h(x.id)}" data-l="${h(l.id)}" aria-label="${h(x.text + ': ' + ST(x.s))}"><i></i><span>${h(x.text)}${x.note ? `<small class="muted">${h(x.note)}</small>` : ''}</span></button><button class="gv-x" type="button" data-li="${h(x.id)}" data-l="${h(l.id)}" aria-label="${h(L('Bearbeiten', 'Edit'))}">✎</button></li>`).join('')}</ul>`;
            return g ? `<details data-g="${h(key)}"${isOpen(key, d2 < xs.length) ? ' open' : ''}><summary>${h(g)} <span class="muted small">${d2}/${xs.length}</span></summary>${ul}</details>` : ul; }).join('')}
          <button class="link" type="button" data-newli="${h(l.id)}">+ ${L('Punkt', 'Item')}</button></section>`;
      }).join('')}</div>` : ''; }).join('')}
    <p><button type="button" data-act="newlist">+ ${L('Neuer Plan', 'New plan')}</button></p>`, { person: false });
  view._click = (e, act) => {
    if (act === 'newlist') return listForm(null);
    const s = e.target.closest('[data-st]'); if (s) return void saveL(s.dataset.l, l => { const x = l.items.find(y => y.id === s.dataset.st); if (x) x.s = NEXT[x.s] || 'started'; });
    const ed = e.target.closest('[data-list]'); if (ed) return listForm(D().lists[ed.dataset.list]);
    const n = e.target.closest('[data-newli]'); if (n) return liForm(D().lists[n.dataset.newli], null);
    const li = e.target.closest('[data-li]'); if (li) { const l = D().lists[li.dataset.l]; liForm(l, l.items.find(x => x.id === li.dataset.li)); }
  };
}
function liForm(l, x) {
  const gs = [...new Set((l.items || []).map(y => y.g).filter(Boolean))];
  const d = modal(`<form data-raw id="zif"><h2>${h(l.name)}</h2>
    <label>${L('Was', 'What')}<input name="text" required maxlength="200" value="${h(x?.text || '')}"></label>
    <label>${L('Wann / Gruppe', 'When / group')}<input name="g" maxlength="60" list="zigl" value="${h(x ? x.g || '' : '')}"><datalist id="zigl">${gs.map(g => `<option value="${h(g)}">`).join('')}</datalist></label>
    <label>${L('Notiz', 'Note')}<input name="note" maxlength="200" value="${h(x?.note || '')}"></label>
    <div class="row between"><div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div>${x ? `<button type="button" class="danger" id="zidel">${L('Löschen', 'Delete')}</button>` : ''}</div></form>`);
  const f = $('#zif', d);
  f.onsubmit = e => { e.preventDefault(); const text = f.text.value.trim(); if (!text) return; const b = { text, g: f.g.value.trim(), note: f.note.value.trim() }; saveL(l.id, o => { if (x) patch(o.items, x.id, b); else (o.items ||= []).push({ id: newId('i'), s: 'open', ...b }); }); d.close(); };
  $('#zidel', d)?.addEventListener('click', () => { saveL(l.id, o => { o.items = o.items.filter(y => y.id !== x.id); }); d.close(); });
}
function listForm(l) {
  const d = modal(`<form data-raw id="zif"><h2>${l ? L('Plan bearbeiten', 'Edit plan') : L('Neuer Plan', 'New plan')}</h2>
    <label>${L('Name', 'Name')}<input name="name" required maxlength="60" value="${h(l?.name || '')}"></label>
    <label>${L('Art', 'Type')}<select name="kind">${opt('child', l?.kind || 'child', L('Entwicklungsplan', 'Development plan'))}${opt('project', l?.kind, L('Projekt', 'Project'))}</select></label>
    <label>${L('Notiz', 'Note')}<input name="note" maxlength="200" value="${h(l?.note || '')}"></label>
    <div class="row between"><div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div>${l ? `<button type="button" class="danger" id="zidel">${L('Löschen', 'Delete')}</button>` : ''}</div></form>`);
  const f = $('#zif', d);
  f.onsubmit = e => { e.preventDefault(); const name = f.name.value.trim(); if (!name) return; const b = { name, kind: f.kind.value, note: f.note.value.trim() }; save(o => { if (l) { if (o.lists[l.id]) Object.assign(o.lists[l.id], b); } else { const id = newId('l'); o.lists[id] = { id, order: Object.keys(o.lists).length, items: [], ...b }; } }); d.close(); };
  $('#zidel', d)?.addEventListener('click', async () => { d.close(); if (await confirmBox(L(`„${l.name}“ mit allen Punkten löschen?`, `Delete “${l.name}” and all its items?`), { ok: L('Löschen', 'Delete'), danger: true })) save(o => { delete o.lists[l.id]; }); });
}

// ---------- Personen ----------
function peopleForm() {
  const ps = people();
  const d = modal(`<form data-raw id="zif"><h2>${L('Wer hat einen Plan?', 'Who has a plan?')}</h2>
    ${[0, 1].map(i => ps[i] || null).concat(ps.slice(2)).map((p, i) => `<label>${L('Person', 'Person')} ${i + 1}<input name="n${i}" maxlength="30" autocomplete="off" value="${h(p?.name || '')}"></label>`).join('')}
    <p class="small muted">${L('Ein leeres Feld löscht nichts. Pläne bleiben erhalten.', 'Leaving a field empty deletes nothing. Plans are kept.')}</p>
    <div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div></form>`);
  const f = $('#zif', d);
  f.onsubmit = e => {
    e.preventDefault(); const names = [...f.querySelectorAll('input')].map(x => x.value.trim());
    save(o => names.forEach((name, i) => { if (!name) return; if (ps[i]) { if (o.people[ps[i].id]) o.people[ps[i].id].name = name; } else { const id = newId('u'); o.people[id] = { id, name, order: i, plan: [], goals: [], months: [], check: {} }; } }));
    d.close();
  };
}

// ---------- Übernahme aus einer Datei ----------
// Ergänzt nur, was noch fehlt (gleiche ID = schon vorhanden). Fortschritt und eigene Änderungen bleiben erhalten.
const PARTS = [['mission', 'Leitbild und Werte', 'Mission and values'], ['plan', '5-Punkte-Plan', '5-point plan'], ['goals', 'Ziele', 'Goals'], ['months', 'Monatsplan', 'Monthly plan'], ['habits', 'Gewohnheiten', 'Habits'], ['checklist', 'Checkliste', 'Checklist'], ['lists', 'Familie', 'Family']];
const str = (v, n = 1000) => typeof v === 'string' ? v.trim().slice(0, n) : '';
const okId = v => typeof v === 'string' && /^[a-z0-9][a-z0-9._-]{0,40}$/i.test(v) && !(v in Object.prototype);
const arr = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === 'object' && okId(x.id)).slice(0, 2000);
const areaOk = (a, more = []) => [...AREAS, ...more].some(x => x[0] === a) ? a : 'moral';
export function readImport(text) {
  let j; try { j = JSON.parse(text); } catch { j = null; }
  if (j?.format !== 'ziele-import' || j.v !== 1) throw new Error(L('Das ist keine Importdatei für den Bereich „Ziele“.', 'This is not an import file for the Goals area.'));
  return {
    people: arr(j.people).map((p, i) => ({ id: p.id, name: str(p.name, 30) || 'Person ' + (i + 1), order: i, mission: str(p.mission), ultimate: str(p.ultimate), values: (Array.isArray(p.values) ? p.values : []).map(v => str(v)).filter(Boolean),
      plan: arr(p.plan).map(x => ({ id: x.id, a: areaOk(x.a), text: str(x.text), done: x.done === true })),
      goals: arr(p.goals).map(x => ({ id: x.id, a: areaOk(x.a), h: HORIZON.some(z => z[0] === x.h) ? x.h : 'y', y: Math.trunc(+x.y) || new Date().getFullYear(), text: str(x.text), p: Math.min(100, Math.max(0, +x.p || 0)) })),
      months: arr(p.months).filter(x => /^\d{4}-(0[1-9]|1[0-2])$/.test(x.m)).map(x => ({ id: x.id, m: x.m, a: areaOk(x.a, [KSS]), text: str(x.text), done: x.done === true })), habits: GW.readHabits(p.habits, okId) })),
    checklist: arr(j.checklist).map(x => ({ id: x.id, group: str(x.group, 200), text: str(x.text, 1500) })),
    kidAreas: arr(j.kidAreas).map(x => ({ id: x.id, icon: str(x.icon, 8), name: str(x.name, 40) })).filter(x => x.name),
    lists: arr(j.lists).map((l, i) => ({ id: l.id, name: str(l.name, 60), order: i, kind: l.kind === 'project' ? 'project' : 'child', note: str(l.note, 200), items: arr(l.items).map(x => ({ id: x.id, g: str(x.g, 60), text: str(x.text, 200), note: str(x.note, 200), s: NEXT[x.s] ? x.s : 'open', ...(okId(x.a) ? { a: x.a } : {}), ...(Array.isArray(x.steps) ? { steps: arr(x.steps).slice(0, 60).map(t => ({ id: t.id, text: str(t.text, 200), s: 'open' })).filter(t => t.text) } : {}) })) }))
  };
}
export function applyImport(o, d, parts) {
  const merge = (to, from) => { const have = new Set(to.map(x => x.id)); let n = 0; for (const x of from) if (!have.has(x.id)) { to.push(x); n++; } return n; };
  let n = 0;
  for (const p of d.people) {
    const same = Object.values(o.people).find(x => x.name === p.name), q = o.people[p.id] || same || (o.people[p.id] = { id: p.id, name: p.name, order: p.order, plan: [], goals: [], months: [], check: {} });
    if (parts.has('mission')) { for (const k of ['mission', 'ultimate']) if (!q[k] && p[k]) { q[k] = p[k]; n++; } if (!q.values?.length && p.values.length) { q.values = p.values; n += p.values.length; } }
    for (const k of ['plan', 'goals', 'months']) if (parts.has(k)) n += merge(q[k] ||= [], p[k]);
  }
  if (parts.has('checklist')) n += merge(o.checklist, d.checklist);
  if (parts.has('lists') && d.kidAreas.length && !o.kidAreas?.length) { o.kidAreas = d.kidAreas; n += d.kidAreas.length; }
  if (parts.has('lists')) for (const l of d.lists) {
    const { items, ...head } = l, full = items.filter(x => x.text);
    // Punkte ohne Text ergänzen nur Bereich und Wochenschritte bei vorhandenen Punkten, legen also nichts neu an
    for (const x of items) { const y = o.lists[l.id]?.items?.find(z => z.id === x.id); if (!y) continue; if (x.a && !y.a) { y.a = x.a; n++; } if (x.steps?.length && !y.steps?.length && y.s !== 'done') { y.steps = x.steps; n++; } }
    if (full.length || (!items.length && !o.lists[l.id])) n += merge((o.lists[l.id] ||= { ...head, items: [] }).items ||= [], full);
  }
  return n;
}
function importForm() {
  const d = modal(`<form data-raw id="zif"><h2>${L('Aus Datei übernehmen', 'Import from file')}</h2>
    <p class="muted">${L('Ergänzt nur, was noch fehlt. Dein Fortschritt und eigene Änderungen bleiben. Der Inhalt wird verschlüsselt gespeichert und ist für alle sichtbar, die Zugang zur App haben.', 'Only adds what is missing. Your progress and edits are kept. The content is stored encrypted and is visible to everyone with access to the app.')}</p>
    <label>${L('Datei', 'File')}<input name="file" type="file" accept=".json,application/json" required></label>
    <fieldset><legend>${L('Was übernehmen?', 'What to import?')}</legend>${PARTS.map(([k, de, en]) => `<label class="check"><input type="checkbox" name="${k}" checked> ${L(de, en)}</label>`).join('')}</fieldset>
    <p></p><div class="row"><button class="primary" type="submit">${L('Übernehmen', 'Import')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div></form>`);
  const f = $('#zif', d);
  f.onsubmit = async e => {
    e.preventDefault(); const file = f.file.files[0]; if (!file) return;
    try {
      const data = readImport(await file.text()), parts = new Set(PARTS.map(x => x[0]).filter(k => f[k].checked)); let n = 0;
      d.close(); await save(o => { n = applyImport(o, data, parts); });
      if (parts.has('habits')) n += await GW.applyHabits(data.people.flatMap(p => { const q = D().people[p.id] || people().find(x => x.name === p.name); return q ? p.habits.map(x => ({ ...x, p: q.id })) : []; }));
      toast(n ? L(`${n} Einträge übernommen`, `${n} entries imported`) : L('Alles war schon vorhanden', 'Everything was already there'));
    } catch (err) { toast(err.message, 'err'); }
  };
}

// Weitere Seiten (am Handy unter „Mehr“)
function moreView(view) {
  page(view, L('Mehr', 'More'), `<div class="menu">${NAV.slice(4).map(([k, de, en]) => `<a href="#ziele/${k}">${L(de, en)}</a>`).join('')}<a href="#ziele/journal">Journal</a><a href="#ziele/erinnern">${L('Erinnerungen', 'Reminders')}</a><a href="#apps">‹ ${L('Alle Bereiche', 'All areas')}</a></div>`, { person: false });
}
export const NAV = [['heute', 'Heute', 'Today', GW.todayView], ['gewohnheiten', 'Gewohnheiten', 'Habits', GW.habitsView, 'Gewohnh.', 'Habits'], ['ziele', 'Ziele', 'Goals', goalsView], ['woche', 'Wochenrückblick', 'Weekly review', GW.weekView, 'Woche', 'Week'],
  ['plan', '5-Punkte-Plan', '5-point plan', planView], ['monat', 'Monatsplan', 'Monthly plan', monthView], ['check', 'Checkliste', 'Checklist', checkView], ['familie', 'Familie', 'Family', familyView]];
export { syncReminders } from './erinnern.js';
export const ROUTES = { ...Object.fromEntries(NAV.map(([k, , , f]) => [k, f])), journal: GW.journalView, mehr: moreView, erinnern: remindView };
