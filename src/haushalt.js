// Haushalt: Putzplan, Routinen und Räume – lernt, wann ihr was wirklich erledigt.
// Alles liegt verschlüsselt im Tresor-Dokument "home":
// { tasks: {id: Aufgabe}, routines: {id: Routine}, runs: {"rid_JJJJ-MM-TT": {done:[stepId], by}}, settings: {budget:[So..Sa], members:[Namen], dis:{}} }
// Aufgabe: { id, name, room, every (Tage), mins, pref: auto|any|weekday|weekend, last (ms), lastBy, hist:[{t,by}], skips:[ms], skipUntil, dis:{} }
// Die Oberfläche ist zweisprachig (lang()), deshalb data-raw: die globale Übersetzung lässt diese Bereiche in Ruhe.
import { app } from './app.js';
import { h, $, $$, toast, modal, confirmBox } from './ui.js';
import { lang } from './i18n.js';
import { device } from './store.js';
import { newId } from './vault.js';

const L = (de, en) => lang() === 'en' ? en : de;
const Vt = () => app.vault;
const DAY = 864e5;
const WD = () => L('So Mo Di Mi Do Fr Sa', 'Sun Mon Tue Wed Thu Fri Sat').split(' ');
const WDL = () => L('Sonntag Montag Dienstag Mittwoch Donnerstag Freitag Samstag', 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday').split(' ');
const pad = n => String(n).padStart(2, '0');
const dkey = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const sod = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return +d; };
const daysSince = t => Math.round((sod(Date.now()) - sod(t)) / DAY);
const isWE = t => { const g = new Date(t).getDay(); return g === 0 || g === 6; };
const slotOf = hr => hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'evening';
const SLOT = s => ({ morning: L('Morgen', 'Morning'), afternoon: L('Nachmittag', 'Afternoon'), evening: L('Abend', 'Evening'), anytime: L('Jederzeit', 'Any time') }[s] || s);
const ago = t => { const d = daysSince(t); return d <= 0 ? L('heute', 'today') : d === 1 ? L('gestern', 'yesterday') : L(`vor ${d} Tagen`, `${d} days ago`); };
const empty = () => ({ tasks: {}, routines: {}, runs: {}, settings: {} });

export const homeDoc = () => Vt()?.docs.get('home')?.obj || null;
const H = () => homeDoc() || empty();
const tasks = () => Object.values(H().tasks || {}).filter(Boolean);
const routines = () => Object.values(H().routines || {}).filter(Boolean);
const runs = () => H().runs || {};
const settings = () => ({ budget: [60, 20, 20, 20, 20, 25, 60], members: [], ...(H().settings || {}) });

// ---------- Wer bin ich (je Gerät, da ihr euch einen Zugang teilt) ----------
let who; // undefined = noch nicht geladen
const whoKey = () => 'homeWho:' + (app.user?.id || 'x');
export const loadWho = async () => (who !== undefined ? who : (who = (await device.get(whoKey())) || null));
function pickWho(force) {
  const ms = settings().members;
  if (!force && who && ms.includes(who)) return Promise.resolve(who);
  if (!ms.length) return Promise.resolve(null);
  if (!force && ms.length === 1) { who = ms[0]; device.set(whoKey(), who); return Promise.resolve(who); }
  return new Promise(res => {
    const d = modal(`<div data-raw><h2>${L('Wer benutzt dieses Handy?', 'Who uses this phone?')}</h2>
      <p class="muted">${L('Einmal pro Gerät – damit die App weiß, wer was erledigt hat.', 'Once per device – so the app knows who did what.')}</p>
      <div class="row">${ms.map((m, i) => `<button class="${m === who ? 'primary' : ''}" data-i="${i}">${h(m)}</button>`).join('')}</div></div>`, { onClose: () => res(who) });
    d.addEventListener('click', async e => { const b = e.target.closest('[data-i]'); if (!b) return; who = ms[+b.dataset.i]; await device.set(whoKey(), who); d.close(); });
  });
}

// ---------- Speichern (nacheinander, damit nichts überschrieben wird) ----------
let queue = Promise.resolve();
function save(fn) {
  queue = queue.then(() => Vt().mutate('home', o => { for (const k of ['tasks', 'routines', 'runs', 'settings']) o[k] = o[k] || {}; fn(o); }, empty))
    .then(() => Vt().emit('home'))
    .catch(e => { console.error(e); toast(L('Speichern fehlgeschlagen: ', 'Could not save: ') + e.message, 'err'); Vt().emit('home'); });
  return queue;
}

// ---------- Lernen & Planen ----------
function learn(t) {
  const hs = t.hist || []; if (hs.length < 3) return {};
  const we = hs.filter(x => isWE(x.t)).length / hs.length;
  const hours = hs.map(x => new Date(x.t).getHours()).sort((a, b) => a - b);
  const out = { when: we >= 0.7 ? 'weekend' : (we <= 0.15 && hs.length >= 4 ? 'weekday' : 'any'), slot: slotOf(hours[hours.length >> 1]) };
  const ts = hs.map(x => x.t).sort((a, b) => a - b), iv = [];
  for (let i = 1; i < ts.length; i++) iv.push(Math.max(1, Math.round((sod(ts[i]) - sod(ts[i - 1])) / DAY)));
  if (iv.length >= 3) { const s = iv.slice(-6).sort((a, b) => a - b); out.every = s[s.length >> 1]; }
  return out;
}
const eff = t => (t.pref && t.pref !== 'auto') ? t.pref : (learn(t).when || 'any');
const ratio = t => t.last ? daysSince(t.last) / Math.max(1, +t.every || 7) : 1;
const doneToday = t => t.last && dkey(t.last) === dkey(Date.now());
const level = r => r >= 1.25 ? 'late' : r >= 1 ? 'due' : r >= 0.75 ? 'soon' : 'fresh';

function plan() {
  const now = new Date(), g = now.getDay(), we = g === 0 || g === 6, td = dkey(now), slot = slotOf(now.getHours());
  const budget = +settings().budget[g] || 0, all = tasks();
  const done = all.filter(doneToday), used = done.reduce((a, t) => a + (+t.mins || 5), 0), c = [];
  for (const t of all) {
    if (doneToday(t) || (t.skipUntil && t.skipUntil > td)) continue;
    const r = ratio(t), p = eff(t); let thr = 1, bonus = 0;
    if (p === 'weekend') { if (we) { thr = 0.75; bonus = 0.4; } else thr = 1.6; }
    if (p === 'weekday') { if (!we) bonus = 0.2; else thr = 1.4; }
    if (learn(t).slot === slot) bonus += 0.1;
    if (r >= thr) c.push({ t, score: r + bonus });
  }
  c.sort((a, b) => b.score - a.score);
  let left = budget - used; const pick = [], extra = [];
  for (const x of c) { const m = +x.t.mins || 5; if (left > 0 && (m <= left + 5 || !pick.length)) { pick.push(x.t); left -= m; } else extra.push(x.t); }
  return { budget, used, done, pick, extra, planned: pick.reduce((a, t) => a + (+t.mins || 5), 0) };
}
function routinesToday() {
  const g = new Date().getDay(), td = dkey(Date.now()), hr = new Date().getHours();
  const order = { morning: hr < 14 ? 0 : 2, anytime: 1, evening: hr < 14 ? 2 : 0 };
  return routines().filter(r => (r.days || [0, 1, 2, 3, 4, 5, 6]).includes(g)).map(r => ({ r, run: runs()[r.id + '_' + td] }))
    .sort((a, b) => (order[a.r.slot] ?? 1) - (order[b.r.slot] ?? 1) || String(a.r.name).localeCompare(b.r.name));
}

// Kurzfassung für die Startseite
export function summary() {
  if (!homeDoc()) return L('Noch nicht eingerichtet – jetzt starten', 'Not set up yet – start now');
  const p = plan(), rt = routinesToday().find(x => { const s = x.r.steps || []; return s.length && !s.every(st => (x.run?.done || []).includes(st.id)); });
  const parts = [p.pick.length ? L(`${p.pick.length} Aufgaben heute (ca. ${p.planned} Min.)`, `${p.pick.length} jobs today (about ${p.planned} min)`) : L('Heute nichts mehr fällig', 'Nothing more due today')];
  if (rt) parts.push(`${rt.r.name}: ${(rt.run?.done || []).length}/${rt.r.steps.length}`);
  return parts.join(' · ');
}

function suggestions() {
  const out = [], now = Date.now(), st = settings();
  for (const t of tasks()) {
    const Ln = learn(t), e = +t.every || 7;
    if ((t.hist || []).length >= 4 && Ln.every && Math.abs(Ln.every - e) >= 2 && Math.abs(Ln.every - e) / e >= 0.3 && t.dis?.every !== Ln.every)
      out.push({ k: 'every', id: t.id, val: Ln.every, title: L(`${t.name}: alle ${Ln.every} Tage?`, `${t.name}: every ${Ln.every} days?`),
        text: L(`Eingestellt sind ${e} Tage, tatsächlich erledigt ihr es etwa alle ${Ln.every}. So bleibt die Tagesliste realistisch.`, `It's set to every ${e} days, but you actually do it about every ${Ln.every}. Matching that keeps the daily list realistic.`),
        yes: L(`Auf ${Ln.every} Tage ändern`, `Change to ${Ln.every} days`) });
    const wdSk = (t.skips || []).filter(x => now - x < 30 * DAY && !isWE(x)).length;
    if (wdSk >= 3 && eff(t) !== 'weekend' && t.dis?.pref !== 'weekend')
      out.push({ k: 'pref', id: t.id, val: 'weekend', title: L(`„${t.name}“ aufs Wochenende legen?`, `Move “${t.name}” to weekends?`),
        text: L(`Diesen Monat ${wdSk}-mal unter der Woche verschoben.`, `It got pushed back ${wdSk} times on weekdays this month.`), yes: L('Nur am Wochenende', 'Weekends only') });
  }
  const td = dkey(now), cut = dkey(now - 21 * DAY), R = runs();
  for (const r of routines()) {
    const rs = Object.entries(R).filter(([k, x]) => k.startsWith(r.id + '_') && x.date >= cut && x.date < td && (x.done || []).length).map(([, x]) => x);
    if (rs.length < 5) continue;
    for (const s of r.steps || []) {
      const miss = rs.filter(x => !x.done.includes(s.id)).length;
      if (miss / rs.length >= 0.7 && !(r.dis || []).includes(s.id))
        out.push({ k: 'step', id: r.id, val: s.id, title: L(`„${s.text}“ aus ${r.name} nehmen?`, `Take “${s.text}” out of ${r.name}?`),
          text: L(`An ${miss} von ${rs.length} Tagen nicht abgehakt. Als wöchentliche Aufgabe passt es vielleicht besser.`, `Left unticked on ${miss} of the last ${rs.length} days you ran this routine. It may fit better as a weekly task.`),
          yes: L('Wöchentliche Aufgabe daraus machen', 'Make it a weekly task'), alt: L('Einfach entfernen', 'Just remove it') });
    }
  }
  let first = Infinity; const perDay = {};
  for (const t of tasks()) for (const x of t.hist || []) { first = Math.min(first, x.t); const k = dkey(x.t); perDay[k] = (perDay[k] || 0) + (+t.mins || 5); }
  const recent = Object.keys(perDay).filter(k => k >= dkey(now - 14 * DAY) && k < td).length;
  if (now - first >= 14 * DAY && recent >= 6) for (const grp of ['weekday', 'weekend']) {
    const days = []; for (let i = 1; i <= 14; i++) { const t = now - i * DAY; if ((grp === 'weekend') === isWE(t)) days.push({ g: new Date(t).getDay(), m: perDay[dkey(t)] || 0 }); }
    const avg = days.reduce((a, d) => a + d.m, 0) / days.length, bud = days.reduce((a, d) => a + (+st.budget[d.g] || 0), 0) / days.length;
    const val = Math.max(10, Math.round(avg / 5) * 5), nm = grp === 'weekend' ? L('Wochenende', 'weekends') : L('Werktage', 'weekdays');
    if (bud && avg > 0 && (avg < bud * 0.6 || avg > bud * 1.4) && Math.abs(val - bud) >= 10 && st.dis?.[grp] !== val)
      out.push({ k: 'budget', id: grp, val, title: L(`${val} Minuten für ${nm} planen?`, `Plan ${val} minutes on ${nm}?`),
        text: L(`In den letzten zwei Wochen habt ihr an ${nm}n etwa ${Math.round(avg)} Minuten pro Tag geschafft, geplant waren ${Math.round(bud)}.`, `Over the last two weeks you've done about ${Math.round(avg)} minutes a day on ${nm}, against a plan of ${Math.round(bud)}.`),
        yes: L(`${nm}: ${val} Min.`, `Set ${nm} to ${val} min`) });
  }
  return out;
}

// ---------- Aktionen ----------
async function complete(id) {
  const t = H().tasks[id]; if (!t) return;
  if (doneToday(t)) { // nochmal tippen = heute rückgängig
    return save(o => { const x = o.tasks[id]; if (!x) return; x.hist = (x.hist || []).filter(e => dkey(e.t) !== dkey(Date.now())); const l = x.hist[x.hist.length - 1]; x.last = l ? l.t : (x.prevLast ?? null); x.lastBy = l ? l.by ?? null : null; });
  }
  const by = await pickWho(), now = Date.now(), prev = { last: t.last ?? null, lastBy: t.lastBy ?? null, hist: t.hist || [], skipUntil: t.skipUntil ?? null };
  save(o => { const x = o.tasks[id]; if (!x) return; x.prevLast = x.last ?? null; x.last = now; x.lastBy = by; x.hist = [...(x.hist || []), { t: now, by }].slice(-20); x.skipUntil = null; });
  undoToast(L(`${t.name}: erledigt`, `${t.name}: done`), () => save(o => { if (o.tasks[id]) Object.assign(o.tasks[id], prev); }));
}
function skip(id) {
  const t = H().tasks[id]; if (!t) return;
  const prev = { skips: t.skips || [], skipUntil: t.skipUntil ?? null };
  save(o => { const x = o.tasks[id]; if (!x) return; x.skips = [...(x.skips || []), Date.now()].slice(-12); x.skipUntil = dkey(Date.now() + DAY); });
  undoToast(L(`${t.name}: auf morgen verschoben`, `${t.name}: moved to tomorrow`), () => save(o => { if (o.tasks[id]) Object.assign(o.tasks[id], prev); }));
}
async function setStep(rid, sid, on) {
  const by = await pickWho(), td = dkey(Date.now()), key = rid + '_' + td;
  save(o => {
    const run = o.runs[key] || { date: td, done: [] }; const s = new Set(run.done); on ? s.add(sid) : s.delete(sid);
    o.runs[key] = { date: td, done: [...s], by };
    const cut = dkey(Date.now() - 60 * DAY); for (const k of Object.keys(o.runs)) if ((o.runs[k].date || '') < cut) delete o.runs[k]; // alte Tage aufräumen
  });
}
function undoToast(msg, undo) {
  const t = document.createElement('div'); t.className = 'toast show hh-toast'; t.setAttribute('data-raw', '');
  t.innerHTML = `<span>${h(msg)}</span><button type="button">${L('Rückgängig', 'Undo')}</button>`;
  document.querySelectorAll('.hh-toast').forEach(x => x.remove());
  document.body.appendChild(t);
  t.querySelector('button').onclick = () => { t.remove(); undo(); };
  setTimeout(() => t.remove(), 5000);
}
function accept(s, alt) {
  if (s.k === 'every') save(o => { if (o.tasks[s.id]) o.tasks[s.id].every = s.val; });
  if (s.k === 'pref') save(o => { if (o.tasks[s.id]) o.tasks[s.id].pref = 'weekend'; });
  if (s.k === 'budget') save(o => { const b = [...settings().budget]; for (let g = 0; g < 7; g++) if ((s.id === 'weekend') === (g === 0 || g === 6)) b[g] = s.val; o.settings.budget = b; });
  if (s.k === 'step') save(o => {
    const r = o.routines[s.id]; if (!r) return; const st = (r.steps || []).find(x => x.id === s.val);
    r.steps = (r.steps || []).filter(x => x.id !== s.val);
    if (!alt && st) { const id = newId('t'); o.tasks[id] = { id, name: st.text, room: L('Aus Routinen', 'From routines'), every: 7, mins: 10, pref: 'auto', last: null, lastBy: null, hist: [], skips: [] }; }
  });
  toast(L('Übernommen', 'Updated'));
}
function dismiss(s) {
  save(o => {
    if (s.k === 'every' || s.k === 'pref') { const t = o.tasks[s.id]; if (t) t.dis = { ...(t.dis || {}), [s.k]: s.val }; }
    if (s.k === 'step') { const r = o.routines[s.id]; if (r) r.dis = [...(r.dis || []), s.val]; }
    if (s.k === 'budget') o.settings.dis = { ...(o.settings.dis || {}), [s.id]: s.val };
  });
}

// ---------- Darstellung ----------
function taskRow(t, o = {}) {
  const r = ratio(t), p = eff(t), d = doneToday(t);
  const meta = [o.room ? h(t.room) : '', `${+t.mins || 5} ${L('Min.', 'min')}`,
    t.last ? `${d ? L('erledigt', 'done') : L('zuletzt', 'last')} ${ago(t.last)}${t.lastBy ? ' · ' + h(t.lastBy) : ''}` : L('noch nie', 'not done yet'),
    L(`alle ${+t.every || 7} T.`, `every ${+t.every || 7} d`), p === 'weekend' ? L('Wochenende', 'weekends') : p === 'weekday' ? L('werktags', 'weekdays') : ''].filter(Boolean).join(' · ');
  return `<li class="hh-task ${d ? 'done fresh' : level(r)}" data-t="${h(t.id)}">
    <button class="hh-tick" type="button" data-act="done" aria-label="${h((d ? L('Rückgängig: ', 'Undo: ') : L('Erledigt: ', 'Done: ')) + t.name)}"><i></i></button>
    <button class="hh-body" type="button" data-act="edit"><b>${h(t.name)}</b><small>${meta}</small>${d ? '' : `<span class="hh-bar"><span style="width:${Math.min(100, Math.round(r * 80))}%"></span></span>`}</button>
    ${o.skip ? `<button class="hh-skip" type="button" data-act="skip">${L('Nicht heute', 'Not today')}</button>` : ''}</li>`;
}
const openRt = new Set();
function routineCard({ r, run }) {
  const done = new Set(run?.done || []), steps = r.steps || [];
  const n = steps.filter(s => done.has(s.id)).length, ok = steps.length && n === steps.length, open = !ok || openRt.has(r.id);
  return `<article class="hh-rt ${ok ? 'ok' : ''}" data-r="${h(r.id)}">
    <button class="hh-rth" type="button" data-act="fold"><span><small>${h(SLOT(r.slot))}</small><b>${h(r.name)}</b></span><span class="muted">${ok ? L('Fertig', 'Done') : `${n}/${steps.length}`}</span></button>
    ${open ? `<ul>${steps.map(s => `<li><button class="hh-chk ${done.has(s.id) ? 'on' : ''}" type="button" data-step="${h(s.id)}" aria-pressed="${done.has(s.id)}"><i></i><span>${h(s.text)}</span></button></li>`).join('')}</ul>` : ''}
  </article>`;
}
function ring(used, total) {
  const C = 2 * Math.PI * 50, f = Math.min(1, used / Math.max(1, total));
  return `<div class="hh-ring" aria-hidden="true"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" class="bg"/><circle cx="60" cy="60" r="50" class="fg" stroke-dasharray="${f * C} ${C}" style="opacity:${used ? 1 : 0}"/></svg><b>${used}<small>${L('Min. erledigt', 'min done')}</small></b></div>`;
}

export function today(view) {
  if (!homeDoc()) return setup(view);
  const now = new Date(), P = plan(), rts = routinesToday();
  view.innerHTML = `<div data-raw class="hh">
    <section class="hero hh-hero"><div><p class="label">${now.toLocaleDateString(lang() === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long' })}</p><h1>${WDL()[now.getDay()]}</h1>
      <p class="lead">${P.pick.length ? L(`${P.pick.length} ${P.pick.length > 1 ? 'Aufgaben' : 'Aufgabe'} geplant, ca. ${P.planned} Min.`, `${P.pick.length} job${P.pick.length > 1 ? 's' : ''} planned, about ${P.planned} min.`) : P.done.length ? L('Für heute alles erledigt. Stark!', 'All done for today. Nice work.') : L('Heute ist nichts fällig.', 'Nothing due today.')}</p>
      <p class="hh-links"><button class="link" type="button" data-act="budget">${L(`Zeit heute: ${P.budget} Min.`, `Time today: ${P.budget} min`)}</button>${who ? `<button class="link" type="button" data-act="who">${L('Ich bin ', 'I’m ') + h(who)}</button>` : ''}</p></div>
      ${ring(P.used, Math.max(P.budget, P.used + P.planned))}</section>
    ${rts.length ? `<h2>${L('Routinen', 'Routines')}</h2><div class="hh-rts">${rts.map(routineCard).join('')}</div>` : ''}
    ${tasks().length ? `<h2>${L('Heutiger Plan', "Today's plan")}</h2>${P.pick.length ? `<ul class="hh-list">${P.pick.map(t => taskRow(t, { room: 1, skip: 1 })).join('')}</ul>` : `<p class="note">${L('Nichts weiter geplant.', 'Nothing else planned.')} ${P.extra.length ? L('Noch Zeit? Unten ist mehr fällig.', 'Extra time? Pick something below.') : L('Alles frisch.', 'Everything is fresh.')}</p>`}
      ${P.extra.length ? `<details class="hh-more"><summary>${L(`Auch fällig, wenn Zeit ist (${P.extra.length})`, `Also due if you have time (${P.extra.length})`)}</summary><ul class="hh-list">${P.extra.map(t => taskRow(t, { room: 1, skip: 1 })).join('')}</ul></details>` : ''}
      ${P.done.length ? `<h2>${L('Heute erledigt', 'Done today')}</h2><ul class="hh-list">${P.done.map(t => taskRow(t, { room: 1 })).join('')}</ul>` : ''}`
    : `<div class="note"><p>${L('Noch keine Aufgaben.', 'No tasks yet.')}</p><button class="primary" type="button" data-act="rooms">${L('Räume einrichten', 'Set up rooms')}</button></div>`}
  </div>`;
  bind(view);
  loadWho().then(w => { if (w === null && settings().members.length > 1 && !document.querySelector('dialog')) pickWho(); });
}

export function routinesView(view) {
  if (!homeDoc()) return setup(view);
  const td = dkey(Date.now()), cut = dkey(Date.now() - 14 * DAY), R = runs();
  const list = routines().sort((a, b) => String(a.name).localeCompare(b.name));
  view.innerHTML = `<div data-raw class="hh">
    <div class="row between"><h1>${L('Routinen', 'Routines')}</h1><button class="primary" type="button" data-act="newr">+ ${L('Routine', 'Routine')}</button></div>
    <p class="muted">${L('Checklisten für bestimmte Tage. Die heutigen stehen unter „Heute“.', "Checklists you run on set days. Today's show up under Today.")}</p>
    <div class="hh-rts">${list.length ? list.map(r => {
      const days = r.days || [0, 1, 2, 3, 4, 5, 6], steps = r.steps || [];
      const full = Object.entries(R).filter(([k, x]) => k.startsWith(r.id + '_') && x.date >= cut && x.date < td && steps.length && steps.every(s => (x.done || []).includes(s.id))).length;
      return `<article class="hh-rt" data-r="${h(r.id)}"><button class="hh-rth" type="button" data-act="editr"><span><small>${h(SLOT(r.slot))} · ${days.length === 7 ? L('täglich', 'every day') : days.map(d => WD()[d]).join(', ')}</small><b>${h(r.name)}</b></span><span class="muted">${L('Bearbeiten', 'Edit')}</span></button>
        <p class="small muted">${L(`${steps.length} Schritte · in den letzten 14 Tagen ${full}-mal komplett`, `${steps.length} steps · fully done on ${full} of the last 14 days`)}</p>
        <ol class="small">${steps.map(s => `<li>${h(s.text)}</li>`).join('')}</ol></article>`;
    }).join('') : `<p class="note">${L('Noch keine Routinen.', 'No routines yet.')}</p>`}</div></div>`;
  bind(view);
}

let roomQ = '';
export function rooms(view) {
  if (!homeDoc()) return setup(view);
  view.innerHTML = `<div data-raw class="hh">
    <div class="row between"><h1>${L('Räume', 'Rooms')}</h1><div class="row"><button type="button" data-act="rooms">${L('Räume hinzufügen', 'Add rooms')}</button><button class="primary" type="button" data-act="new">+ ${L('Aufgabe', 'Task')}</button></div></div>
    <input type="search" id="hhq" placeholder="${h(L('Aufgabe oder Raum suchen', 'Search tasks or rooms'))}" value="${h(roomQ)}" aria-label="${h(L('Suchen', 'Search'))}">
    <div id="hhrooms"></div></div>`;
  const draw = () => {
    const q = roomQ.trim().toLowerCase(), by = {};
    for (const t of tasks()) { if (q && !`${t.name} ${t.room}`.toLowerCase().includes(q)) continue; (by[t.room || '—'] ||= []).push(t); }
    const order = H().settings?.roomOrder || [];
    const names = Object.keys(by).sort((a, b) => ((order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999)) || a.localeCompare(b));
    $('#hhrooms', view).innerHTML = names.length ? names.map(r => {
      const ts = by[r].sort((a, b) => ratio(b) - ratio(a)), due = ts.filter(t => ratio(t) >= 1 && !doneToday(t)).length;
      return `<section class="hh-room"><button class="hh-roomh" type="button" data-act="room" data-room="${h(r)}"><b>${h(r)}</b><span class="muted small">${due ? L(`${due} fällig`, `${due} due`) : L('alles frisch', 'all fresh')} · ${L('bearbeiten', 'edit')}</span></button><ul class="hh-list">${ts.map(t => taskRow(t)).join('')}</ul></section>`;
    }).join('') : `<p class="note">${q ? L('Nichts gefunden.', 'No match.') : L('Noch keine Aufgaben.', 'No tasks yet.')}</p>`;
  };
  draw();
  $('#hhq', view).oninput = e => { roomQ = e.target.value; draw(); };
  bind(view);
}

export function habits(view) {
  if (!homeDoc()) return setup(view);
  const sg = suggestions(), st = settings(), cut = Date.now() - 30 * DAY, by = {};
  for (const t of tasks()) for (const x of t.hist || []) if (x.t >= cut) { const k = x.by || '?'; by[k] ||= { n: 0, m: 0 }; by[k].n++; by[k].m += (+t.mins || 5); }
  const ws = Object.entries(by).sort((a, b) => b[1].m - a[1].m), max = Math.max(1, ...ws.map(w => w[1].m));
  const lt = tasks().map(t => ({ t, Ln: learn(t) })).filter(x => x.Ln.slot).sort((a, b) => (b.t.hist || []).length - (a.t.hist || []).length);
  view.innerHTML = `<div data-raw class="hh">
    <h1>${L('Gewohnheiten', 'Habits')}</h1>
    <h2>${L('Vorschläge', 'Suggestions')}</h2>
    <div class="hh-sugs">${sg.length ? sg.map((s, i) => `<div class="hh-sug" data-s="${i}"><b>${h(s.title)}</b><p>${h(s.text)}</p><div class="row"><button class="primary" type="button" data-act="yes">${h(s.yes)}</button>${s.alt ? `<button type="button" data-act="alt">${h(s.alt)}</button>` : ''}<button type="button" data-act="no">${L('So lassen', 'Keep as is')}</button></div></div>`).join('')
      : `<p class="note">${L('Noch nichts vorzuschlagen. Nach ein paar Wochen Abhaken schlägt die App hier passendere Abstände, Tage und Tageszeit vor.', 'Nothing to suggest yet. After a couple of weeks of ticking things off, this is where the app proposes better intervals, days and daily time.')}</p>`}</div>
    <div class="grid">
      <section class="card"><h2>${L('Wer hat was gemacht · 30 Tage', 'Who did what · last 30 days')}</h2>
        ${ws.length ? `<div class="bars">${ws.map(([n, w]) => `<div class="brow"><span class="bl">${h(n === '?' ? L('Unbekannt', 'Unknown') : n)}</span><span class="bt"><i style="width:${Math.round(w.m / max * 100)}%"></i></span><span class="bv">${w.m} ${L('Min.', 'min')}</span><span class="bs">${L(`${w.n} ${w.n === 1 ? 'Aufgabe' : 'Aufgaben'}`, `${w.n} job${w.n === 1 ? '' : 's'}`)}</span></div>`).join('')}</div>` : `<p class="muted">${L('Noch nichts abgehakt.', 'Nothing ticked yet.')}</p>`}</section>
      <section class="card"><div class="row between"><h2>${L('Zeit pro Tag', 'Daily time')}</h2><button type="button" data-act="budget">${L('Ändern', 'Change')}</button></div>
        <div class="hh-week">${[1, 2, 3, 4, 5, 6, 0].map(g => `<div><small>${WD()[g]}</small><b>${+st.budget[g] || 0}</b><small>${L('Min.', 'min')}</small></div>`).join('')}</div>
        <p class="small muted">${L('Der Tagesplan füllt so viele Minuten, das Überfälligste zuerst. Wochenend-Aufgaben warten aufs Wochenende, außer sie sind stark überfällig.', 'Today’s plan fills this many minutes, most overdue first. Weekend jobs wait for the weekend unless they get badly overdue.')}</p></section>
      <section class="card"><div class="row between"><h2>${L('Personen', 'People')}</h2><button type="button" data-act="members">${L('Ändern', 'Change')}</button></div>
        <p>${st.members.map(m => h(m)).join(', ') || '—'}</p>
        <p class="small muted">${L('Dieses Gerät:', 'This device:')} <b>${h(who || '—')}</b> · <button class="link" type="button" data-act="who">${L('wechseln', 'switch')}</button></p></section>
    </div>
    <h2>${L('Was die App gelernt hat', 'What it has learned')}</h2>
    <div class="card"><ul class="hh-learn">${lt.length ? lt.map(({ t, Ln }) => `<li><b>${h(t.name)}</b><small>${[Ln.when === 'weekend' ? L('meist am Wochenende', 'usually at the weekend') : Ln.when === 'weekday' ? L('meist werktags', 'usually on weekdays') : L('an beliebigen Tagen', 'any day'), L(`meist ${({ morning: 'morgens', afternoon: 'nachmittags', evening: 'abends' })[Ln.slot]}`, `mostly in the ${Ln.slot}`), Ln.every ? L(`tatsächlich alle ~${Ln.every} Tage (eingestellt: ${+t.every || 7})`, `really every ~${Ln.every} days (set: ${+t.every || 7})`) : ''].filter(Boolean).join(' · ')}</small></li>`).join('')
      : `<li class="muted">${L('Muster erscheinen hier, sobald eine Aufgabe dreimal abgehakt wurde.', 'Patterns appear here once a job has been ticked three times.')}</li>`}</ul></div></div>`;
  bind(view, sg);
}

// ---------- Klicks ----------
function bind(view, sg) {
  view.onclick = e => {
    const step = e.target.closest('[data-step]');
    if (step) { const on = !step.classList.contains('on'); step.classList.toggle('on', on); step.setAttribute('aria-pressed', on); setStep(step.closest('[data-r]').dataset.r, step.dataset.step, on); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act, tEl = a.closest('[data-t]'), rEl = a.closest('[data-r]'), sEl = a.closest('[data-s]');
    if (act === 'fold' && rEl) { const id = rEl.dataset.r; openRt.has(id) ? openRt.delete(id) : openRt.add(id); today(view); return; }
    if (tEl && act === 'done') { tEl.classList.add('done'); complete(tEl.dataset.t); }
    if (tEl && act === 'skip') skip(tEl.dataset.t);
    if (tEl && act === 'edit') taskForm(tEl.dataset.t);
    if (rEl && act === 'editr') routineForm(rEl.dataset.r);
    if (act === 'newr') routineForm();
    if (act === 'new') taskForm();
    if (act === 'budget') budgetForm();
    if (act === 'members') membersForm();
    if (act === 'who') pickWho(true).then(() => Vt().emit('home'));
    if (act === 'rooms') roomsWizard();
    if (act === 'room') roomForm(a.dataset.room);
    if (sEl && sg) { const s = sg[+sEl.dataset.s]; if (s) act === 'no' ? dismiss(s) : accept(s, act === 'alt'); }
  };
}

// ---------- Formulare ----------
const opt = (v, cur, label) => `<option value="${h(v)}"${String(v) === String(cur) ? ' selected' : ''}>${h(label)}</option>`;
const roomNames = () => [...new Set(tasks().map(t => t.room).filter(Boolean))].sort();
const clamp = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(+v || d)));

export function addTask() { if (!homeDoc()) { location.hash = '#haushalt'; return; } taskForm(); }
function taskForm(id) {
  const t = id ? H().tasks[id] : null;
  const d = modal(`<form data-raw id="hhf"><h2>${t ? L('Aufgabe bearbeiten', 'Edit task') : L('Neue Aufgabe', 'New task')}</h2>
    <label>${L('Aufgabe', 'Task')}<input name="name" required maxlength="80" value="${h(t?.name || '')}" placeholder="${h(L('z. B. Treppe saugen', 'e.g. Vacuum the stairs'))}"></label>
    <label>${L('Raum', 'Room')}<input name="room" list="hhrl" maxlength="40" value="${h(t?.room || '')}"><datalist id="hhrl">${roomNames().map(r => `<option value="${h(r)}">`).join('')}</datalist></label>
    <div class="g2"><label>${L('Alle … Tage', 'Every … days')}<input name="every" type="number" inputmode="numeric" min="1" max="365" value="${+t?.every || 7}"></label>
    <label>${L('Dauer (Min.)', 'Takes (min)')}<input name="mins" type="number" inputmode="numeric" min="1" max="240" value="${+t?.mins || 10}"></label></div>
    <label>${L('An welchen Tagen', 'Which days')}<select name="pref">${opt('auto', t?.pref || 'auto', L('Aus unseren Gewohnheiten lernen', 'Learn from when we do it'))}${opt('any', t?.pref, L('Beliebig', 'Any day'))}${opt('weekday', t?.pref, L('Werktags', 'Weekdays'))}${opt('weekend', t?.pref, L('Am Wochenende', 'Weekends'))}</select></label>
    ${t ? '' : `<label>${L('Zuletzt erledigt', 'Last done')}<select name="last">${opt('', '', L('Noch nie / weiß nicht', 'Not yet / don’t know'))}${opt(0, '', L('Heute', 'Today'))}${opt(3, '', L('Vor ein paar Tagen', 'A few days ago'))}${opt(7, '', L('Vor etwa einer Woche', 'About a week ago'))}${opt(14, '', L('Vor etwa zwei Wochen', 'About two weeks ago'))}${opt(30, '', L('Vor etwa einem Monat', 'About a month ago'))}</select></label>`}
    <div class="row between"><div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div>${t ? `<button type="button" class="danger" id="hhdel">${L('Löschen', 'Delete')}</button>` : ''}</div></form>`);
  const f = $('#hhf', d);
  f.onsubmit = e => {
    e.preventDefault(); const name = f.name.value.trim(); if (!name) return f.name.focus();
    const body = { name, room: f.room.value.trim() || L('Allgemein', 'General'), every: clamp(f.every.value, 1, 365, 7), mins: clamp(f.mins.value, 1, 240, 10), pref: f.pref.value };
    if (t) save(o => { if (o.tasks[id]) Object.assign(o.tasks[id], body); });
    else { const nid = newId('t'), v = f.last.value; save(o => { o.tasks[nid] = { id: nid, ...body, last: v === '' ? null : Date.now() - (+v) * DAY, lastBy: null, hist: [], skips: [] }; }); }
    d.close();
  };
  $('#hhdel', d)?.addEventListener('click', async () => { d.close(); if (await confirmBox(L(`„${t.name}“ löschen?`, `Delete “${t.name}”?`), { ok: L('Löschen', 'Delete'), danger: true })) save(o => { delete o.tasks[id]; }); });
}

function routineForm(id) {
  const r = id ? H().routines[id] : null, days = r?.days || [0, 1, 2, 3, 4, 5, 6];
  const d = modal(`<form data-raw id="hhf"><h2>${r ? L('Routine bearbeiten', 'Edit routine') : L('Neue Routine', 'New routine')}</h2>
    <label>${L('Name', 'Name')}<input name="name" required maxlength="60" value="${h(r?.name || '')}" placeholder="${h(L('z. B. Abendrunde', 'e.g. Evening reset'))}"></label>
    <label>${L('Wann', 'When')}<select name="slot">${opt('morning', r?.slot || 'morning', SLOT('morning'))}${opt('anytime', r?.slot, SLOT('anytime'))}${opt('evening', r?.slot, SLOT('evening'))}</select></label>
    <fieldset><legend>${L('Tage', 'Days')}</legend><div class="hh-days">${[1, 2, 3, 4, 5, 6, 0].map(g => `<label><input type="checkbox" value="${g}"${days.includes(g) ? ' checked' : ''}><span>${WD()[g]}</span></label>`).join('')}</div></fieldset>
    <label>${L('Schritte – einer pro Zeile, in eurer Reihenfolge', 'Steps – one per line, in the order you do them')}<textarea name="steps" rows="8">${h((r?.steps || []).map(s => s.text).join('\n'))}</textarea></label>
    <div class="row between"><div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div>${r ? `<button type="button" class="danger" id="hhdel">${L('Löschen', 'Delete')}</button>` : ''}</div></form>`);
  const f = $('#hhf', d);
  f.onsubmit = e => {
    e.preventDefault(); const name = f.name.value.trim(); if (!name) return f.name.focus();
    const old = r?.steps || [];
    const steps = f.steps.value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 30).map(text => ({ id: old.find(o => o.text === text)?.id || newId('s'), text }));
    const ds = $$('.hh-days input:checked', d).map(i => +i.value).sort();
    const body = { name, slot: f.slot.value, days: ds.length ? ds : [0, 1, 2, 3, 4, 5, 6], steps };
    const rid = id || newId('r');
    save(o => { o.routines[rid] = { dis: [], ...(o.routines[rid] || {}), id: rid, ...body }; });
    d.close();
  };
  $('#hhdel', d)?.addEventListener('click', async () => { d.close(); if (await confirmBox(L(`Routine „${r.name}“ löschen?`, `Delete routine “${r.name}”?`), { ok: L('Löschen', 'Delete'), danger: true })) save(o => { delete o.routines[id]; }); });
}

function budgetForm() {
  const b = settings().budget;
  const d = modal(`<form data-raw id="hhf"><h2>${L('Zeit fürs Putzen pro Tag', 'Daily time for chores')}</h2><p class="muted">${L('So viele Minuten füllt der Tagesplan. Routinen zählen nicht mit.', 'Minutes the Today plan fills on each day. Routines don’t count towards it.')}</p>
    <div class="g2">${[1, 2, 3, 4, 5, 6, 0].map(g => `<label>${WDL()[g]}<input name="b${g}" type="number" inputmode="numeric" min="0" max="480" value="${+b[g] || 0}"></label>`).join('')}</div>
    <div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div></form>`);
  const f = $('#hhf', d);
  f.onsubmit = e => { e.preventDefault(); const nb = [0, 1, 2, 3, 4, 5, 6].map(g => clamp(f['b' + g].value, 0, 480, 0)); save(o => { o.settings.budget = nb; }); d.close(); };
}

function membersForm() {
  const ms = settings().members;
  const d = modal(`<form data-raw id="hhf"><h2>${L('Wer wohnt mit?', 'Who is in the household?')}</h2><p class="muted">${L('Ihr teilt euch einen Zugang; jedes Handy merkt sich, wer es benutzt.', 'You share one login; each phone remembers who uses it.')}</p>
    ${[0, 1, 2, 3].map(i => `<label>${L('Person', 'Person')} ${i + 1}<input name="m${i}" maxlength="30" value="${h(ms[i] || '')}"></label>`).join('')}
    <div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div></form>`);
  const f = $('#hhf', d);
  f.onsubmit = e => {
    e.preventDefault(); const nm = [0, 1, 2, 3].map(i => f['m' + i].value.trim()).filter(Boolean);
    save(o => {
      const old = o.settings.members || [];
      o.settings.members = nm;
      // umbenannte Personen in der Historie mitziehen
      old.forEach((n, i) => { const nn = f['m' + i]?.value.trim(); if (nn && nn !== n) for (const t of Object.values(o.tasks)) { if (t.lastBy === n) t.lastBy = nn; (t.hist || []).forEach(x => { if (x.by === n) x.by = nn; }); } });
    });
    if (who && !nm.includes(who)) { const i = ms.indexOf(who); who = nm[i] || null; device.set(whoKey(), who); }
    d.close();
  };
}

function roomForm(room) {
  const d = modal(`<form data-raw id="hhf"><h2>${h(room)}</h2>
    <label>${L('Name des Raums', 'Room name')}<input name="name" maxlength="40" value="${h(room)}"></label>
    <div class="row between"><div class="row"><button class="primary" type="submit">${L('Umbenennen', 'Rename')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div><button type="button" class="danger" id="hhdel">${L('Raum löschen', 'Delete room')}</button></div></form>`);
  const f = $('#hhf', d);
  f.onsubmit = e => { e.preventDefault(); const nn = f.name.value.trim(); if (nn && nn !== room) save(o => { for (const t of Object.values(o.tasks)) if (t.room === room) t.room = nn; o.settings.roomOrder = (o.settings.roomOrder || []).map(r => r === room ? nn : r); }); d.close(); };
  $('#hhdel', d).onclick = async () => {
    const n = tasks().filter(t => t.room === room).length; d.close();
    if (await confirmBox(L(`„${room}“ mit ${n} Aufgaben löschen?`, `Delete “${room}” and its ${n} tasks?`), { ok: L('Löschen', 'Delete'), danger: true }))
      save(o => { for (const [k, t] of Object.entries(o.tasks)) if (t.room === room) delete o.tasks[k]; o.settings.roomOrder = (o.settings.roomOrder || []).filter(r => r !== room); });
  };
}

// ---------- Vorlagen: Aufgaben je Raumtyp ----------
// [Deutsch, Englisch, alle n Tage, Minuten]
const T = {
  kitchen: [['Spüle & Abfluss reinigen', 'Clean sink & drain', 7, 5], ['Kühlschrank auswischen, Altes aussortieren', 'Wipe fridge & clear old food', 7, 10], ['Küchenboden wischen', 'Mop kitchen floor', 7, 15],
    ['Mikrowelle reinigen', 'Clean microwave', 14, 5], ['Mülleimer auswaschen', 'Wash out bins', 14, 10], ['Wasserkocher entkalken', 'Descale kettle', 30, 5], ['Schrankfronten abwischen', 'Wipe cupboard fronts', 30, 15],
    ['Spülmaschine reinigen (Sieb, Reinigungsprogramm)', 'Clean dishwasher (filter, cleaning cycle)', 30, 10], ['Dunstabzugsfilter reinigen', 'Clean extractor hood filter', 60, 15], ['Backofen reinigen', 'Clean oven', 60, 40], ['Kühlschrank gründlich reinigen', 'Deep-clean fridge', 90, 30]],
  wc: [['Toilette putzen', 'Clean toilet', 7, 10], ['Waschbecken & Spiegel putzen', 'Clean sink & mirror', 7, 5], ['Handtuch wechseln', 'Change hand towel', 7, 2], ['Boden wischen', 'Mop floor', 14, 5]],
  bath: [['Toilette putzen', 'Clean toilet', 7, 10], ['Waschbecken & Spiegel putzen', 'Clean sink & mirror', 7, 10], ['Dusche / Badewanne putzen', 'Clean shower / bath', 7, 20], ['Boden wischen', 'Mop floor', 7, 10],
    ['Handtücher & Badematten waschen', 'Wash towels & bath mats', 7, 5], ['Duschkopf & Armaturen entkalken', 'Descale shower head & taps', 60, 15], ['Fugen & Silikon reinigen', 'Clean grout & silicone', 90, 30]],
  living: [['Staubsaugen', 'Vacuum', 7, 15], ['Staub wischen', 'Dust surfaces', 14, 15], ['Sofa absaugen', 'Vacuum the sofa', 30, 10], ['Kissenbezüge & Decken waschen', 'Wash cushion covers & throws', 30, 10], ['Fenster putzen', 'Clean windows', 60, 30]],
  dining: [['Tisch & Stühle abwischen', 'Wipe table & chairs', 7, 10], ['Staubsaugen', 'Vacuum', 7, 10], ['Fenster putzen', 'Clean windows', 60, 20]],
  bedroom: [['Staubsaugen', 'Vacuum', 7, 10], ['Bettwäsche wechseln', 'Change bed linen', 14, 15], ['Staub wischen', 'Dust surfaces', 14, 10], ['Matratze wenden', 'Rotate mattress', 90, 10],
    ['Kleiderschrank ausmisten', 'Sort out the wardrobe', 180, 45], ['Bettdecken & Kissen waschen', 'Wash duvets & pillows', 180, 20]],
  kids: [['Spielzeug aufräumen & sortieren', 'Tidy & sort toys', 7, 20], ['Staubsaugen', 'Vacuum', 7, 10], ['Bettwäsche wechseln', 'Change bed linen', 14, 15], ['Staub wischen', 'Dust surfaces', 14, 10], ['Zu kleine Kleidung aussortieren', 'Sort out outgrown clothes', 90, 30]],
  office: [['Schreibtisch aufräumen & abwischen', 'Tidy & wipe the desk', 7, 10], ['Staubsaugen', 'Vacuum', 14, 10], ['Papierkram ablegen', 'File paperwork', 14, 15], ['Tastatur & Bildschirm reinigen', 'Clean keyboard & screen', 30, 5]],
  hall: [['Staubsaugen & wischen', 'Vacuum & mop', 7, 15], ['Schuhe aufräumen', 'Tidy shoes', 14, 10], ['Fußmatte ausschütteln', 'Shake out the doormat', 14, 5], ['Türgriffe & Lichtschalter abwischen', 'Wipe door handles & light switches', 14, 10]],
  stairs: [['Treppe saugen', 'Vacuum the stairs', 7, 10], ['Geländer abwischen', 'Wipe the banister', 30, 5]],
  utility: [['Flusensieb des Trockners reinigen', 'Clean dryer lint filter', 7, 5], ['Boden wischen', 'Mop floor', 14, 10], ['Waschmaschine reinigen (Dichtung & Fach)', 'Clean washing machine seal & drawer', 30, 10], ['Putzmittel-Vorrat prüfen', 'Check cleaning supplies', 14, 5]],
  garden: [['Terrasse / Balkon fegen', 'Sweep patio / balcony', 14, 15], ['Unkraut jäten', 'Weed the beds', 21, 30], ['Gartenmöbel abwischen', 'Wipe garden furniture', 30, 20], ['Mülltonnen auswaschen', 'Wash out the wheelie bins', 60, 20]],
  garage: [['Fegen', 'Sweep', 30, 20], ['Aufräumen', 'Tidy up', 90, 45]],
  guest: [['Staubsaugen', 'Vacuum', 14, 10], ['Staub wischen', 'Dust surfaces', 30, 10], ['Bettwäsche frisch beziehen', 'Fresh bed linen', 60, 10]],
  basement: [['Fegen', 'Sweep', 30, 15], ['Aufräumen & aussortieren', 'Tidy & sort out', 90, 45]],
  generic: [['Staubsaugen', 'Vacuum', 7, 10], ['Staub wischen', 'Dust surfaces', 14, 10], ['Aufräumen', 'Tidy up', 7, 10]],
  general: [['Pflanzen gießen', 'Water plants', 7, 5], ['Rauchmelder testen', 'Test smoke alarms', 180, 10], ['Lichtschalter & Türgriffe im ganzen Haus abwischen', 'Wipe switches & handles around the house', 30, 15]]
};
const KINDS = [ // Reihenfolge zählt: Spezielleres zuerst
  ['wc', /\bwc\b|gäste-?(wc|toilette|klo)|toilet|cloakroom|\bloo\b|powder/i], ['kids', /kind|kids?\b|child|baby|nursery|jugend|teen|boys?\b|girls?\b/i],
  ['guest', /gäste|guest/i], ['bath', /bad\b|badezimmer|bath|dusche|shower|ensuite|en-suite/i], ['kitchen', /küche|kitchen|kochnische/i],
  ['dining', /esszimmer|essbereich|essecke|dining/i], ['living', /wohn|living|lounge|sitting|family room|tv/i], ['bedroom', /schlaf|bedroom|master|eltern/i],
  ['office', /büro|arbeitszimmer|office|study|homeoffice/i], ['stairs', /treppe|stair/i], ['hall', /flur|diele|hall|eingang|entrance|landing|gang|windfang/i],
  ['utility', /hauswirtschaft|hwr|waschküche|utility|laundry|wasch/i], ['garden', /garten|terrasse|balkon|garden|patio|terrace|balcony|outside|außen|yard/i],
  ['garage', /garage|carport|schuppen|shed/i], ['basement', /keller|basement|cellar|dachboden|attic/i]
];
const kindOf = name => (KINDS.find(([, re]) => re.test(name)) || ['generic'])[0];
const ROUTINES = [
  ['morning', 'Morgenrunde', 'Morning reset', [0, 1, 2, 3, 4, 5, 6], [['Bett machen', 'Make the bed'], ['Lüften', 'Open windows to air the rooms'], ['Spülmaschine ausräumen', 'Empty the dishwasher'], ['Waschbecken kurz abwischen', 'Quick wipe of the bathroom sink'], ['Wäsche anstellen, wenn der Korb voll ist', 'Start a wash if the basket is full']]],
  ['evening', 'Abendrunde', 'Evening reset', [0, 1, 2, 3, 4, 5, 6], [['Spülmaschine einräumen & anstellen', 'Load and run the dishwasher'], ['Arbeitsflächen & Herd abwischen', 'Wipe counters and hob'], ['10 Minuten Wohnzimmer aufräumen', '10-minute tidy of the living room'], ['Spielzeug an seinen Platz', 'Toys back in their place'], ['Taschen & Kleidung für morgen bereitlegen', 'Bags and clothes ready for tomorrow'], ['Müll rausbringen, wenn voll', 'Take out rubbish if full']]],
  ['anytime', 'Sonntagsplanung', 'Sunday planning', [0], [['Essen für die Woche planen', 'Plan meals for the week'], ['Einkaufsliste schreiben', 'Write the shopping list'], ['Familienkalender der Woche durchgehen', 'Check the family calendar for the week'], ['Mülltonnen-Termine prüfen', 'Check which bins go out this week'], ['Reste im Kühlschrank aufbrauchen oder aussortieren', 'Use up or clear leftovers in the fridge']]]
];
function tasksForRooms(list, withGeneral) {
  const out = [], en = lang() === 'en', rnd = () => 0.15 + Math.random() * 0.85;
  const add = (room, kind) => { for (const [de, e, every, mins] of T[kind]) { const id = newId('t'); out.push({ id, name: en ? e : de, room, every, mins, pref: 'auto', last: Date.now() - Math.round(every * rnd()) * DAY, lastBy: null, hist: [], skips: [] }); } };
  for (const r of list) add(r, kindOf(r));
  if (withGeneral) add(L('Allgemein', 'General'), 'general');
  return out;
}
const parseRooms = s => [...new Set(String(s).split(/\n|,|;/).map(x => x.trim()).filter(Boolean))].slice(0, 40);
const previewRooms = (s, el) => { const rs = parseRooms(s); el.innerHTML = rs.length ? rs.map(r => { const k = kindOf(r); return `<li><b>${h(r)}</b> <span class="muted">· ${T[k].length} ${L('Aufgaben', 'tasks')}${k === 'generic' ? L(' (allgemein – danach anpassen)', ' (general – adjust afterwards)') : ''}</span></li>`; }).join('') : ''; };

function roomsWizard() {
  const have = roomNames();
  const d = modal(`<form data-raw id="hhf"><h2>${L('Räume hinzufügen', 'Add rooms')}</h2>
    <p class="muted">${L('Ein Raum pro Zeile. Die App legt typische Aufgaben je Raum an – danach könnt ihr alles anpassen oder löschen.', 'One room per line. The app adds typical jobs for each room – you can change or delete anything afterwards.')}</p>
    <label>${L('Räume', 'Rooms')}<textarea name="rooms" rows="8" placeholder="${h(L('Küche\nBad oben\nGäste-WC\nKinderzimmer Aubin', 'Kitchen\nMain bathroom\nDownstairs WC\nAubin’s room'))}"></textarea></label>
    <ul class="small hh-prev"></ul>
    ${have.length ? `<p class="small muted">${L('Schon vorhanden: ', 'Already set up: ')}${have.map(h).join(', ')}</p>` : ''}
    <div class="row"><button class="primary" type="submit">${L('Hinzufügen', 'Add')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div></form>`, { wide: true });
  const f = $('#hhf', d), pv = $('.hh-prev', d);
  f.rooms.oninput = () => previewRooms(f.rooms.value, pv);
  f.onsubmit = e => {
    e.preventDefault(); const rs = parseRooms(f.rooms.value).filter(r => !have.includes(r)); if (!rs.length) return d.close();
    const ts = tasksForRooms(rs, false);
    save(o => { for (const t of ts) o.tasks[t.id] = t; o.settings.roomOrder = [...(o.settings.roomOrder || []), ...rs]; });
    toast(L(`${ts.length} Aufgaben in ${rs.length} Räumen angelegt`, `${ts.length} tasks added in ${rs.length} rooms`)); d.close();
  };
}

// ---------- Ersteinrichtung ----------
function setup(view) {
  view.innerHTML = `<div data-raw class="hh"><section class="card hh-setup"><h1>${L('Haushalt einrichten', 'Set up the household')}</h1>
    <p class="muted">${L('Einmal ausfüllen – danach plant die App jeden Tag eine machbare Liste und lernt, wann ihr was wirklich erledigt.', 'Fill this in once – then the app plans a doable list every day and learns when you actually do things.')}</p>
    <form id="hhs">
      <div class="g2"><label>${L('Dein Name', 'Your name')}<input name="m0" required maxlength="30" autocomplete="off"></label><label>${L('Partner/in', 'Partner')}<input name="m1" maxlength="30" autocomplete="off"></label></div>
      <label>${L('Eure Räume – einer pro Zeile', 'Your rooms – one per line')}<textarea name="rooms" rows="9">${h(L('Küche\nWohnzimmer\nBad\nGäste-WC\nSchlafzimmer\nKinderzimmer\nFlur\nHauswirtschaftsraum\nGarten', 'Kitchen\nLiving room\nBathroom\nDownstairs WC\nBedroom\nKids’ room\nHallway\nUtility room\nGarden'))}</textarea></label>
      <ul class="small hh-prev"></ul>
      <div class="g2"><label>${L('Minuten pro Werktag', 'Minutes per weekday')}<input name="wd" type="number" inputmode="numeric" min="0" max="480" value="20"></label><label>${L('Minuten pro Wochenendtag', 'Minutes per weekend day')}<input name="we" type="number" inputmode="numeric" min="0" max="480" value="60"></label></div>
      <fieldset><legend>${L('Routinen zum Start', 'Starter routines')}</legend>${ROUTINES.map((r, i) => `<label class="check"><input type="checkbox" name="r${i}" checked> ${h(L(r[1], r[2]))}</label>`).join('')}</fieldset>
      <p><button class="primary" type="submit">${L('Haushalt anlegen', 'Create household')}</button></p>
    </form></section></div>`;
  const f = $('#hhs', view), pv = $('.hh-prev', view);
  previewRooms(f.rooms.value, pv); f.rooms.oninput = () => previewRooms(f.rooms.value, pv);
  f.onsubmit = async e => {
    e.preventDefault();
    const members = [f.m0.value.trim(), f.m1.value.trim()].filter(Boolean); if (!members.length) return f.m0.focus();
    const rs = parseRooms(f.rooms.value), ts = tasksForRooms(rs, true), wd = clamp(f.wd.value, 0, 480, 20), we = clamp(f.we.value, 0, 480, 60);
    const rts = ROUTINES.filter((_, i) => f['r' + i].checked).map(([slot, de, en, days, steps]) => { const id = newId('r'); return { id, name: L(de, en), slot, days, steps: steps.map(([a, b]) => ({ id: newId('s'), text: L(a, b) })), dis: [] }; });
    f.querySelector('button[type=submit]').disabled = true;
    who = members[0]; await device.set(whoKey(), who);
    await save(o => {
      if (Object.keys(o.tasks).length) return; // anderes Gerät war schneller
      for (const t of ts) o.tasks[t.id] = t; for (const r of rts) o.routines[r.id] = r;
      o.settings = { budget: [we, wd, wd, wd, wd, wd, we], members, roomOrder: [...rs, L('Allgemein', 'General')] };
    });
    toast(L(`Fertig: ${ts.length} Aufgaben in ${rs.length + 1} Räumen`, `Done: ${ts.length} tasks in ${rs.length + 1} rooms`));
  };
}

export const NAV = [['heute', 'Heute', 'Today', today], ['routinen', 'Routinen', 'Routines', routinesView], ['raeume', 'Räume', 'Rooms', rooms], ['gewohnheiten', 'Gewohnheiten', 'Habits', habits, 'Tipps', 'Habits']];
export const ROUTES = Object.fromEntries(NAV.map(([k, , , f]) => [k, f]));
