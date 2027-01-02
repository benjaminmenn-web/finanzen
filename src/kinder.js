// Kinder: je Kind eine eigene, kindgerechte Seite mit dem Entwicklungsplan. Im Code stehen bewusst keine Namen oder Inhalte.
// Die Daten sind dieselben wie bisher unter „Ziele › Familie“: Tresor-Dokument "goals", lists mit kind "child" (siehe ziele.js).
// Zusätzlich je Liste: emoji, color (Index in COLORS); je Punkt: a (Bereichs-ID), dn: "JJJJ-MM-TT" (geschafft am).
// Zwei Ansichten: für das Kind (anfangen und fertig melden) und für Eltern (alles bearbeiten).
// Meldet ein Kind etwas fertig, steht der Punkt auf s: "check", bis ein Elternteil ihn unter „Ziele › Heute“ bestätigt.
// Danach: s: "done", by: Personen-ID, fresh: true, bis das Kind seinen neuen Stern gesehen hat.
// Ein Punkt kann ein Projekt über Wochen sein: steps: [{id, text, s: open|check|done, dn, by}], gedacht ist einer pro Woche.
// Das Kind meldet immer den nächsten Schritt fertig; mit dem letzten bestätigten Schritt ist das Projekt geschafft.
// kidPin (optional): Eltern-PIN. Ist sie gesetzt, kommt man vom Kinderbereich nur damit weiter (Merker je Gerät).
import { app, lock } from './app.js';
import { h, $, modal, confirmBox, toast } from './ui.js';
import { device } from './store.js';
import { newId } from './vault.js';
import { sortPeriods } from './zeitraum.js';
import { L, goalsDoc, lists, save, saveL, patch, NEXT, ST, me, personName, today, dLong, isOpen, rememberOpen } from './ziele.js';

// Bereiche: eigene stehen verschlüsselt in kidAreas: [{id, icon, name}], sonst gelten diese allgemeinen
const AREAS0 = () => [['moral', '❤️', L('Werte', 'Values')], ['school', '📚', L('Schule', 'School')], ['social', '🤝', L('Familie und Freunde', 'Family and friends')], ['skills', '🔨', L('Können und Hobbys', 'Skills and hobbies')]].map(([id, icon, name]) => ({ id, icon, name }));
const areas = () => goalsDoc()?.kidAreas?.length ? goalsDoc().kidAreas : AREAS0();
const ICONS = ['❤️', '📚', '🤝', '🔨', '⚽', '🎨', '🎵', '🌱', '🍳', '🧩', '🧹'];
const COLORS = [['blue', 'Blau', 'Blue'], ['orange', 'Orange', 'Orange'], ['green', 'Grün', 'Green'], ['purple', 'Lila', 'Purple'], ['red', 'Rot', 'Red'], ['teal', 'Türkis', 'Teal']];
const EMOJIS = ['🦊', '🐱', '🦁', '🐻', '🐯', '🐸', '🐬', '🦅', '🐢', '🦖', '🚀', '🚜', '🚂', '⛵', '🦄', '🦋', '🐝'];
const area = k => areas().find(a => a.id === k);
const icon = x => area(x.a)?.icon || '⭐';
const kids = () => lists().filter(l => (l.kind || 'child') === 'child');
const face = (l, i) => EMOJIS.includes(l.emoji) ? l.emoji : EMOJIS[i % EMOJIS.length];
const color = (l, i) => COLORS[l.color]?.[0] || COLORS[i % COLORS.length][0];
const count = (l, s) => (l.items || []).filter(x => x.s === s).length;
const stars = n => L(`${n} ${n === 1 ? 'Stern' : 'Sterne'}`, `${n} ${n === 1 ? 'star' : 'stars'}`);
let parent = false; // Elternansicht; gilt nur, solange die Seite des Kindes offen ist

// ---------- Bestätigung durch die Eltern ----------
const steps = x => x.steps || [];
const nextStep = x => x.s === 'done' ? null : steps(x).find(t => t.s !== 'done') || null;
const stepNo = (x, t) => L(`Schritt ${steps(x).indexOf(t) + 1} von ${steps(x).length}`, `Step ${steps(x).indexOf(t) + 1} of ${steps(x).length}`);
const waitingAll = () => kids().flatMap(l => (l.items || []).flatMap(x => x.s === 'check' ? [{ l, x }] : x.s === 'done' ? [] : steps(x).filter(t => t.s === 'check').map(t => ({ l, x, t }))));
export const waiting = () => { const n = waitingAll().length; return n ? L(` · ${n} zu bestätigen`, ` · ${n} to confirm`) : ''; };
export function confirmCard(only) {
  const ws = waitingAll().filter(w => !only || w.l.id === only); if (!ws.length) return '';
  return `<section class="card kd-conf-card"><h2>${L('Bitte bestätigen', 'Please confirm')}</h2><ul>${ws.map(({ l, x, t }) => { const d = `data-kl="${h(l.id)}" data-kx="${h(x.id)}" data-kt="${h(t?.id || '')}"`, name = (t || x).text; return `<li><span><b>${h(l.name)}</b><br>${h(icon(x))} ${h(name)}${t ? `<br><small class="muted">${h(x.text)} · ${stepNo(x, t)}</small>` : ''}</span><span class="row"><button type="button" class="primary" data-kyes ${d} aria-label="${h(L('Bestätigen', 'Confirm') + ': ' + name)}">${L('Bestätigen', 'Confirm')}</button><button type="button" data-kno ${d} aria-label="${h(L('Noch nicht', 'Not yet') + ': ' + name)}">${L('Noch nicht', 'Not yet')}</button></span></li>`; }).join('')}</ul></section>`;
}
const finish = x => { Object.assign(x, { s: 'done', dn: x.dn || today(), fresh: true }); const p = me(); if (p) x.by = p.id; };
const unfinish = x => { for (const k of ['dn', 'by', 'fresh']) delete x[k]; };
export function confirmClick(e) {
  const b = e.target.closest('[data-kyes],[data-kno]'); if (!b) return false;
  b.disabled = true; const yes = 'kyes' in b.dataset, { kl, kx, kt } = b.dataset;
  saveL(kl, o => {
    const x = (o.items || []).find(y => y.id === kx), t = kt ? steps(x || {}).find(y => y.id === kt) : null, y = kt ? t : x;
    if (y?.s !== 'check') return false;
    if (!yes) { unfinish(y); y.s = t ? 'open' : 'started'; } else { finish(y); if (t && steps(x).every(z => z.s === 'done')) finish(x); }
  });
  return true;
}

// ---------- Eltern-PIN ----------
const pin = () => goalsDoc()?.kidPin || '';
const lockKey = () => 'kidLock:' + (app.user?.id || 'x');
let locked = false;
export const loadLock = async () => { locked = !!(await device.get(lockKey())); };
export const isLocked = () => locked && !!pin();
const setLock = v => { if (locked !== v) { locked = v; device.set(lockKey(), v); } };
// fn läuft sofort, wenn keine PIN gesetzt ist, sonst nach richtiger Eingabe
export function gate(fn) {
  if (!pin()) return fn();
  if (document.querySelector('#kdpin')) return;
  const d = modal(`<form data-raw id="kdpin"><h2>${L('Für Eltern', 'For parents')}</h2><label>${L('Eltern-PIN', 'Parent PIN')}<input name="p" type="password" inputmode="numeric" autocomplete="off" maxlength="8" required></label>
    <div class="row"><button class="primary" type="submit">${L('Weiter', 'Continue')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div><p class="small"><button type="button" class="link" id="kdfor">${L('PIN vergessen? App sperren und neu entsperren', 'Forgot the PIN? Lock the app and unlock it again')}</button></p></form>`);
  const f = $('#kdpin', d);
  f.onsubmit = e => { e.preventDefault(); if (f.p.value !== pin()) { f.p.value = ''; return toast(L('Die PIN stimmt nicht.', 'Wrong PIN.'), 'err'); } setLock(false); d.close(); fn(); };
  $('#kdfor', d).onclick = async () => { await device.set(lockKey(), false); lock(); };
}
function pinForm() {
  const d = modal(`<form data-raw id="kdf"><h2>${L('Eltern-PIN', 'Parent PIN')}</h2><p class="muted small">${L('Mit PIN kommen die Kinder nicht aus ihrem Bereich heraus, also auch nicht an die Finanzen oder die Bestätigung. Ein leeres Feld schaltet die PIN aus.', 'With a PIN, the children cannot leave their area, so they cannot reach finances or the confirmation. An empty field turns the PIN off.')}</p>
    <label>${L('4 bis 8 Ziffern', '4 to 8 digits')}<input name="p" inputmode="numeric" autocomplete="off" pattern="[0-9]{4,8}" maxlength="8" value="${h(pin())}"></label>${buttons()}</form>`);
  const f = $('#kdf', d); f.onsubmit = e => { e.preventDefault(); const v = f.p.value.trim(); save(o => { if (v) o.kidPin = v; else delete o.kidPin; }); d.close(); };
}

export const nav = () => kids().map(l => [l.id, l.name]);
export function summary() {
  const ks = kids(); return ks.length ? ks.map(l => `${l.name} ${count(l, 'done')} ⭐`).join(' · ') : L('Entwicklungsplan für jedes Kind', 'A development plan for each child');
}

export function view(el, [id] = []) {
  el.onsubmit = el.onchange = el.onclick = null;
  const ks = kids(), i = ks.findIndex(l => l.id === id);
  if (i < 0) parent = false;
  if (!parent && ks.length && pin()) setLock(true);
  if (i >= 0) return parent ? parentView(el, ks[i], i) : childView(el, ks[i], i);
  el.innerHTML = `<div data-raw class="kd"><h1>${ks.length ? L('Wer bist du?', 'Who are you?') : L('Kinder', 'Children')}</h1>
    ${ks.length ? '' : `<p class="muted">${L('Lege für jedes Kind eine eigene Seite an.', 'Create a page for each child.')}</p>`}
    <div class="kd-who">${ks.map((l, n) => `<a class="kd-c ${color(l, n)}" href="#kinder/${h(l.id)}"><span class="kd-face" aria-hidden="true">${face(l, n)}</span><b>${h(l.name)}</b><span>⭐ ${stars(count(l, 'done'))}</span></a>`).join('')}</div>
    <p><button class="link" type="button" data-act="new">+ ${L('Kind hinzufügen', 'Add child')}</button></p></div>`;
  el.onclick = e => { if (e.target.closest('[data-act=new]')) gate(() => childForm(null, ks.length)); };
}

// ---------- Ansicht für das Kind ----------
function childView(el, l, i) {
  const it = l.items || [], order = sortPeriods([...new Set(it.map(x => x.g || ''))]), now = it.filter(x => x.s === 'started').sort((a, b) => order.indexOf(a.g || '') - order.indexOf(b.g || '')), wait = it.filter(x => x.s === 'check'), next = it.filter(x => !['started', 'check', 'done'].includes(x.s)), done = it.filter(x => x.s === 'done').reverse();
  const pct = it.length ? Math.round(done.length / it.length * 100) : 0;
  const used = areas().filter(a => it.some(x => x.a === a.id));
  const dots = x => `<span class="kd-dots" aria-hidden="true">${steps(x).map(t => `<i class="${t.s === 'done' ? 'on' : t.s === 'check' ? 'wait' : ''}"></i>`).join('')}</span>`;
  const card = (x, on) => {
    const t = on && nextStep(x), n = steps(x).length;
    const sub = t ? `<small>${stepNo(x, t)}</small>${dots(x)}<span class="kd-step"><small>${L('Diese Woche', 'This week')}</small>${h(t.text)}</span>` : `${x.note ? `<small>${h(x.note)}</small>` : ''}${n ? `<small>${L(`${n} Schritte`, `${n} steps`)}</small>` : ''}`;
    const label = on ? L('Geschafft!', 'Done!') : L('Anfangen', 'Start');
    return `<li class="kd-card${on ? ' on' : ''}"><span class="kd-ic" aria-hidden="true">${h(icon(x))}</span><span class="kd-t"><b>${h(x.text)}</b>${sub}</span>${t?.s === 'check' ? `<span class="kd-wait">⏳ ${L('Mama oder Papa schauen nach', 'Mum or Dad will check')}</span>` : `<button type="button" class="${on ? 'kd-do' : 'kd-go'}" data-${on ? 'done' : 'go'}="${h(x.id)}" aria-label="${h((t || x).text + ': ' + label)}">${label}</button>`}</li>`;
  };
  el.innerHTML = `<div data-raw class="kd ${color(l, i)}">
    <section class="kd-hero"><span class="kd-face" aria-hidden="true">${face(l, i)}</span><div><h1>${L(`Hallo ${h(l.name)}!`, `Hi ${h(l.name)}!`)}</h1><p>${L(`Du hast schon <b>${stars(done.length)}</b> gesammelt.`, `You have collected <b>${stars(done.length)}</b>.`)}</p>
      <div class="kd-bar" role="img" aria-label="${L(`${done.length} von ${it.length} geschafft`, `${done.length} of ${it.length} done`)}"><span style="width:${pct}%"></span></div></div></section>
    <h2>${L('Das mache ich gerade', 'What I am doing now')}</h2>
    ${now.length ? `<ul class="kd-l">${now.map(x => card(x, true)).join('')}</ul>` : `<p class="kd-none">${next.length ? L('Such dir unten etwas aus und tippe auf „Anfangen“.', 'Pick something below and tap “Start”.') : L('Gerade steht nichts an.', 'Nothing to do right now.')}</p>`}
    ${wait.length ? `<h2>${L('Mama oder Papa schauen nach', 'Mum or Dad will check')}</h2><ul class="kd-l">${wait.map(x => `<li class="kd-card wait"><span class="kd-ic" aria-hidden="true">${h(icon(x))}</span><span class="kd-t"><b>${h(x.text)}</b></span><span class="kd-ic" aria-hidden="true">⏳</span></li>`).join('')}</ul>` : ''}
    ${next.length ? `<h2>${L('Das kommt noch', 'Coming up')}</h2>${order.filter(g => next.some(x => (x.g || '') === g)).map(g => `${g ? `<h3>${h(g)}</h3>` : ''}<ul class="kd-l">${next.filter(x => (x.g || '') === g).map(x => card(x, false)).join('')}</ul>`).join('')}` : ''}
    ${used.length ? `<h2>${L('Meine Bereiche', 'My areas')}</h2><div class="kd-areas">${used.map(a => { const xs = it.filter(x => x.a === a.id), d = xs.filter(x => x.s === 'done').length; return `<div><span aria-hidden="true">${h(a.icon)}</span><b>${h(a.name)}</b><small>${L(`${d} von ${xs.length}`, `${d} of ${xs.length}`)}</small><div class="kd-bar"><span style="width:${Math.round(d / xs.length * 100)}%"></span></div></div>`; }).join('')}</div>` : ''}
    ${done.length ? `<h2>${L('Das kann ich schon', 'What I have done')}</h2><ul class="kd-wall">${done.map(x => `<li><span aria-hidden="true">${h(icon(x))}</span>${h(x.text)}</li>`).join('')}</ul>` : ''}
    <p class="kd-foot"><button type="button" class="link" data-act="parent">${L('Für Eltern: Plan bearbeiten', 'For parents: edit plan')}</button></p></div>`;
  el.onclick = async e => {
    if (e.target.closest('[data-act=parent]')) return gate(() => { parent = true; app.vault.emit('goals'); window.scrollTo(0, 0); });
    const go = e.target.closest('[data-go]'); if (go) { go.disabled = true; return void saveL(l.id, o => patch(o.items, go.dataset.go, { s: 'started' })); }
    const b = e.target.closest('[data-done]'); if (!b) return;
    b.disabled = true; const x = it.find(y => y.id === b.dataset.done);
    const t = nextStep(x), b2 = { s: 'check', dn: today() }, now2 = () => { const y = current(l.id, x.id); return t ? steps(y || {}).find(z => z.id === t.id) : y; };
    await saveL(l.id, o => patch(t ? o.items.find(y => y.id === x.id)?.steps : o.items, (t || x).id, b2));
    if (now2()?.s === 'check') handedIn(l, x, t);
  };
  const fresh = done.filter(x => x.fresh);
  if (fresh.length && !partying && !document.querySelector('dialog')) newStars(l, fresh, done.length);
}
const current = (lid, id) => lists().find(l => l.id === lid)?.items?.find(x => x.id === id);
// Fertig gemeldet: zählt erst, wenn ein Elternteil bestätigt hat
function handedIn(l, x, t) {
  const d = modal(`<div data-raw class="kd-party"><p class="kd-star" aria-hidden="true">👍</p><h2>${L('Toll gemacht!', 'Great job!')}</h2><p>${h((t || x).text)}</p><p><b>${!t || steps(x).every(z => z.id === t.id || z.s === 'done') ? L('Jetzt schauen Mama oder Papa nach. Dann bekommst du deinen Stern.', 'Mum or Dad will check now. Then you get your star.') : L('Jetzt schauen Mama oder Papa nach. Dann kommt der nächste Schritt.', 'Mum or Dad will check now. Then comes the next step.')}</b></p>
    <button type="button" class="primary kd-big" data-close>${L('Weiter', 'Continue')}</button><p><button type="button" class="link" id="kdundo">${L('Doch noch nicht fertig', 'Not finished yet')}</button></p></div>`, { onClose: () => app.vault.emit('goals') });
  $('#kdundo', d).onclick = async () => { await saveL(l.id, o => { const q = (o.items || []).find(z => z.id === x.id), y = t ? steps(q || {}).find(z => z.id === t.id) : q; if (y?.s !== 'check') return false; y.s = t ? 'open' : 'started'; unfinish(y); }); d.close(); };
}
// Bestätigte Punkte feiern, sobald das Kind seine Seite das nächste Mal sieht
let partying = false;
async function newStars(l, xs, n) {
  partying = true;
  try {
    await saveL(l.id, o => { for (const x of o.items || []) if (xs.some(y => y.id === x.id)) delete x.fresh; });
    if (xs.some(x => current(l.id, x.id)?.fresh)) return; // nicht gespeichert: später noch einmal
    modal(`<div data-raw class="kd-party"><div class="kd-conf" aria-hidden="true">${Array.from({ length: 24 }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 8) * 0.12}s;--h:${i * 47 % 360}"></i>`).join('')}</div>
      <p class="kd-star" aria-hidden="true">⭐</p><h2>${L(`Super, ${h(l.name)}!`, `Well done, ${h(l.name)}!`)}</h2>${xs.map(x => `<p>${h(x.text)}</p>`).join('')}<p><b>${L(`Du hast jetzt ${stars(n)}.`, `You now have ${stars(n)}.`)}</b></p>
      <button type="button" class="primary kd-big" data-close>${L('Weiter', 'Continue')}</button></div>`, { onClose: () => app.vault.emit('goals') });
  } finally { partying = false; }
}

// ---------- Ansicht für Eltern ----------
function parentView(el, l, i) {
  const it = l.items || [], dn = count(l, 'done'), pct = it.length ? Math.round(dn / it.length * 100) : 0, loose = it.filter(x => !area(x.a)).length;
  el.innerHTML = `<div data-raw class="kd zi gv hh ${color(l, i)}">
    <div class="row between"><h1>${face(l, i)} ${h(l.name)}</h1><button type="button" class="primary" data-act="child">${L('Fertig', 'Done')}</button></div>
    <p class="muted">${L(`${dn} von ${it.length} geschafft (${pct} %). Tippen wechselt: offen, angefangen, erledigt.`, `${dn} of ${it.length} done (${pct} %). Tap to change: open, started, done.`)}</p>
    ${confirmCard(l.id)}
    ${loose ? `<p class="note">${L(`${loose} Punkte haben noch keinen Bereich. Mit ✎ kannst du ihn wählen.`, `${loose} items have no area yet. Use ✎ to choose one.`)}</p>` : ''}
    <p><button type="button" data-act="add">+ ${L('Punkt', 'Item')}</button> <button type="button" data-act="edit">${L('Name, Bild und Farbe', 'Name, picture and colour')}</button> <button type="button" data-act="areas">${L('Bereiche', 'Areas')}</button> <button type="button" data-act="pin">${pin() ? L('Eltern-PIN ändern', 'Change parent PIN') : L('Eltern-PIN einrichten', 'Set parent PIN')}</button></p>
    <section class="card zi-list">${sortPeriods([...new Set(it.map(x => x.g || ''))], g => it.every(x => (x.g || '') !== g || x.s === 'done')).map(g => { const xs = it.filter(x => (x.g || '') === g), d = xs.filter(x => x.s === 'done').length, key = 'k-' + l.id + '-' + g;
      return `<details data-g="${h(key)}"${isOpen(key, d < xs.length) ? ' open' : ''}><summary>${h(g || L('Ohne Zeitraum', 'No period'))} <span class="muted small">${d}/${xs.length}</span></summary><ul>${xs.map(x => { const a = area(x.a), sn = steps(x).length, sub = [a?.name, sn && L(`${steps(x).filter(t => t.s === 'done').length} von ${sn} Schritten`, `${steps(x).filter(t => t.s === 'done').length} of ${sn} steps`), x.note, x.s === 'check' && ST(x.s), x.dn && x.s === 'done' && dLong(x.dn), x.s === 'done' && x.by && personName(x.by) && L(`bestätigt von ${personName(x.by)}`, `confirmed by ${personName(x.by)}`)].filter(Boolean).join(' · '); return `<li class="gv-li"><button class="hh-chk zi-st ${h(x.s)}${x.s === 'done' ? ' on' : ''}" type="button" data-st="${h(x.id)}" aria-label="${h(x.text + ': ' + ST(x.s))}"><i></i><span>${h(x.text)}${sub ? `<small class="muted">${h(sub)}</small>` : ''}</span></button><button class="gv-x" type="button" data-li="${h(x.id)}" aria-label="${h(L('Bearbeiten', 'Edit') + ': ' + x.text)}">✎</button></li>`; }).join('')}</ul></details>`; }).join('') || `<p class="muted">${L('Noch nichts eingetragen.', 'Nothing entered yet.')}</p>`}</section></div>`;
  el.querySelectorAll('details[data-g]').forEach(d => { d.ontoggle = () => rememberOpen(d.dataset.g, d.open); });
  el.onclick = e => {
    if (confirmClick(e)) return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'pin') return pinForm();
    if (act === 'child') { parent = false; app.vault.emit('goals'); window.scrollTo(0, 0); return; }
    if (act === 'add') return itemForm(l, null); if (act === 'edit') return childForm(l, i); if (act === 'areas') return areasForm();
    const s = e.target.closest('[data-st]'); if (s) return void saveL(l.id, o => { const x = o.items.find(y => y.id === s.dataset.st); if (!x) return false; const n = NEXT[x.s] || 'started'; if (n === 'done') finish(x); else { unfinish(x); x.s = n; } });
    const p = e.target.closest('[data-li]'); if (p) itemForm(l, it.find(x => x.id === p.dataset.li));
  };
}
// Bereiche gelten für alle Kinder. Ein leerer Name entfernt den Bereich, die Punkte bleiben erhalten.
function areasForm() {
  const d = modal(`<form data-raw id="kdf"><h2>${L('Bereiche', 'Areas')}</h2><p class="muted small">${L('Gelten für alle Kinder. Ein leerer Name entfernt den Bereich, die Punkte darin bleiben erhalten.', 'Shared by all children. An empty name removes the area; its items are kept.')}</p>
    ${[...areas(), { id: '', icon: '🌱', name: '' }, { id: '', icon: '🎵', name: '' }].map(a => `<div class="kd-ar" data-id="${h(a.id)}"><select aria-label="${L('Symbol', 'Icon')}">${[...new Set([a.icon, ...ICONS])].map(x => `<option${x === a.icon ? ' selected' : ''}>${h(x)}</option>`).join('')}</select><input maxlength="40" value="${h(a.name)}" placeholder="${L('Neuer Bereich', 'New area')}" aria-label="${L('Name des Bereichs', 'Area name')}"></div>`).join('')}${buttons()}</form>`);
  $('#kdf', d).onsubmit = e => { e.preventDefault(); const xs = [...d.querySelectorAll('.kd-ar')].map(r => ({ id: r.dataset.id || newId('a'), icon: $('select', r).value, name: $('input', r).value.trim() })).filter(a => a.name); save(o => { o.kidAreas = xs; }); d.close(); };
}
const buttons = del => `<div class="row between"><div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div>${del ? `<button type="button" class="danger" id="kddel">${L('Löschen', 'Delete')}</button>` : ''}</div>`;
// Text → Schritte: gleicher Text behält seinen Stand, eine umformulierte Zeile an derselben Stelle auch
export function mergeSteps(old, lines) {
  const left = new Set(old), take = t => { if (t) left.delete(t); return t; };
  const same = lines.map(text => take([...left].find(t => t.text === text)));
  return lines.map((text, i) => { const t = same[i] || (left.has(old[i]) ? take(old[i]) : null); return t ? { ...t, text } : { id: newId('s') + i, text, s: 'open' }; });
}
function itemForm(l, x) {
  const gs = [...new Set((l.items || []).map(y => y.g).filter(Boolean))];
  const d = modal(`<form data-raw id="kdf"><h2>${x ? L('Punkt bearbeiten', 'Edit item') : L('Neuer Punkt', 'New item')}</h2>
    <label>${L('Was', 'What')}<input name="text" required maxlength="200" value="${h(x?.text || '')}"></label>
    <label>${L('Bereich', 'Area')}<select name="a"><option value="">–</option>${areas().map(a => `<option value="${h(a.id)}"${x?.a === a.id ? ' selected' : ''}>${h(a.icon + ' ' + a.name)}</option>`).join('')}</select></label>
    <label>${L('Wann (z. B. ein Monat)', 'When (e.g. a month)')}<input name="g" maxlength="60" list="kdgl" value="${h(x?.g || '')}"><datalist id="kdgl">${gs.map(g => `<option value="${h(g)}">`).join('')}</datalist></label>
    <label>${L('Wochenschritte (einer pro Zeile, optional)', 'Weekly steps (one per line, optional)')}<textarea name="steps" rows="5" maxlength="4000">${h(steps(x || {}).map(t => t.text).join('\n'))}</textarea></label>
    <label>${L('Notiz', 'Note')}<input name="note" maxlength="200" value="${h(x?.note || '')}"></label>${buttons(x)}</form>`);
  const f = $('#kdf', d);
  f.onsubmit = e => { e.preventDefault(); const text = f.text.value.trim(); if (!text) return; const b = { text, a: f.a.value, g: f.g.value.trim(), note: f.note.value.trim() }; const lines = f.steps.value.split('\n').map(t => t.trim().slice(0, 200)).filter(Boolean); saveL(l.id, o => { b.steps = mergeSteps(o.items?.find(y => y.id === x?.id)?.steps || [], lines); if (x) patch(o.items, x.id, b); else (o.items ||= []).push({ id: newId('i'), s: 'open', ...b }); }); d.close(); };
  $('#kddel', d)?.addEventListener('click', () => { saveL(l.id, o => { o.items = o.items.filter(y => y.id !== x.id); }); d.close(); });
}
function childForm(l, i) {
  const pick = (name, opts, cur) => `<div class="kd-pick">${opts.map(([v, label, cl, text]) => `<label><input type="radio" name="${name}" value="${v}"${v === cur ? ' checked' : ''} aria-label="${h(text || label)}"><span class="${cl || ''}">${label}</span></label>`).join('')}</div>`;
  const cur = COLORS.findIndex(c => c[0] === color(l || {}, i));
  const d = modal(`<form data-raw id="kdf"><h2>${l ? L('Seite anpassen', 'Customise page') : L('Kind hinzufügen', 'Add child')}</h2>
    <label>${L('Name', 'Name')}<input name="name" required maxlength="60" autocomplete="off" value="${h(l?.name || '')}"></label>
    <fieldset><legend>${L('Bild', 'Picture')}</legend>${pick('emoji', EMOJIS.map(x => [x, x]), face(l || {}, i))}</fieldset>
    <fieldset><legend>${L('Farbe', 'Colour')}</legend>${pick('color', COLORS.map(([k, de, en], n) => [n, '', 'kd-dot ' + k, L(de, en)]), cur)}</fieldset>${buttons(l)}</form>`);
  const f = $('#kdf', d);
  f.onsubmit = e => { e.preventDefault(); const name = f.name.value.trim(); if (!name) return; const b = { name, emoji: f.emoji.value, color: +f.color.value };
    save(o => { if (l) { if (o.lists[l.id]) Object.assign(o.lists[l.id], b); } else { const id = newId('l'); o.lists[id] = { id, order: Object.keys(o.lists).length, kind: 'child', note: '', items: [], ...b }; } }); d.close(); };
  $('#kddel', d)?.addEventListener('click', async () => { d.close(); if (await confirmBox(L(`„${l.name}“ mit allen Punkten löschen?`, `Delete “${l.name}” and all its items?`), { ok: L('Löschen', 'Delete'), danger: true })) { location.hash = '#kinder'; save(o => { delete o.lists[l.id]; }); } });
}
