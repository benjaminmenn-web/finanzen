// Checkliste mit Durchgängen: jeden Punkt bewerten, mit Datum speichern, Entwicklung sehen, Ziele ableiten.
// Im Tresor-Dokument "goals" je Person: reviews: [{ id, d: "JJJJ-MM-TT", open: true solange unfertig, r: {Punkt-ID: 2 gut | 1 teils | 0 nicht}, n: {Punkt-ID: Notiz} }]
// Frühere Häkchen (person.check) bleiben gespeichert und dienen im ersten Durchgang als Vorschlag.
import { h, $, modal, confirmBox } from './ui.js';
import { newId } from './vault.js';
import { L, me, page, loc, dLong, today, goalsDoc, saveP, goalForm, isOpen, prog } from './ziele.js';

const R = [[2, 'Läuft gut', 'Going well', 'done', '✓'], [1, 'Teils', 'Partly', 'part', '~'], [0, 'Läuft nicht', 'Not working', 'miss', '×']];
const rInfo = v => R.find(x => x[0] === v), rName = v => { const x = rInfo(v); return x ? L(x[1], x[2]) : L('nicht bewertet', 'not rated'); };
const dot = v => { const x = rInfo(v); return `<span class="gw-dot cl-d ${x ? x[3] : 'open'}" aria-hidden="true">${x ? x[4] : ''}</span>`; };
const items = () => goalsDoc()?.checklist || [];
const finished = p => (p.reviews || []).filter(x => !x.open).sort((a, b) => a.d < b.d ? -1 : 1);
const draft = p => (p.reviews || []).find(x => x.open);
// Punktestand: gut = 1, teils = 1/2, nicht = 0, unbewertet zählt nicht
function score(r, xs = items()) { const v = xs.map(x => r.r[x.id]).filter(z => z != null); return v.length ? Math.round(v.reduce((s, z) => s + z, 0) / v.length / 2 * 100) : null; }
const pc = v => v === null ? '–' : v + ' %';
const dShort = s => new Date(s + 'T12:00:00').toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: '2-digit' });
export function checkSummary(p) { const f = finished(p).at(-1), c = items(); return !c.length ? '' : `${L('Checkliste', 'checklist')} ${f ? pc(score(f)) : c.filter(x => p.check?.[x.id]).length + '/' + c.length}`; }
const areaOf = g => [[/moral/i, 'moral'], [/famil/i, 'family'], [/finan/i, 'fin'], [/health|gesund/i, 'health'], [/care|communit|andere|gemein/i, 'care']].find(([re]) => re.test(g.replace(/^.*?–.*$/, m => m.split('–')[0])))?.[1] || 'moral';
const newGoal = (p, x) => goalForm(p, { text: '', a: areaOf(x.group), h: 'y', y: new Date().getFullYear(), p: 0, from: x.id, hint: x.text });
const goalsFor = (p, x) => (p.goals || []).filter(g => g.from === x.id);
const goalTags = (p, x) => goalsFor(p, x).map(g => `<small class="muted cl-g">${L('Ziel', 'Goal')}: ${h(g.text)} (${prog(g)} %)</small>`).join('');

function curve(rs) { // eine Reihe, Zeitachse, 0–100 %
  const W = 340, H = 150, l = 34, r = 14, t = 14, b = 24, T = s => +new Date(s + 'T12:00:00'), a = T(rs[0].d), z = T(rs.at(-1).d);
  const X = d => l + (z > a ? (T(d) - a) / (z - a) : .5) * (W - l - r), Y = v => t + (1 - v / 100) * (H - t - b), ps = rs.map(x => ({ x: X(x.d), y: Y(score(x)), v: score(x), d: x.d })), e = ps.at(-1);
  return `<svg class="cl-c" viewBox="0 0 ${W} ${H}" role="img" aria-label="${h(L('Punktestand je Durchgang', 'Score per review'))}">${[0, 50, 100].map(v => `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${l - 6}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
    <text x="${l}" y="${H - 5}">${h(dShort(rs[0].d))}</text><text x="${W - r}" y="${H - 5}" text-anchor="end">${h(dShort(rs.at(-1).d))}</text>
    <polyline points="${ps.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ')}"/>${ps.map(p => `<g data-pt="${h(dLong(p.d))}: ${p.v} %"><circle class="hit" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="16"/><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5"/></g>`).join('')}
    <text class="end" x="${e.x - 2}" y="${e.y < 30 ? e.y + 20 : e.y - 10}" text-anchor="end">${e.v} %</text></svg><p class="small muted cl-pt" aria-live="polite">${L('Punkt antippen für Datum und Wert.', 'Tap a point for date and value.')}</p>`;
}
function spark(rs, id) { // drei Stufen, letzte 12 Durchgänge
  const v = rs.filter(r => r.r[id] != null).slice(-12); if (!v.length) return '';
  const X = i => 7 + i * 12, Y = k => 22 - k * 8, w = 14 + (v.length - 1) * 12;
  return `<svg class="cl-s" width="${w}" height="28" viewBox="0 0 ${w} 28" role="img" aria-label="${h(v.map(r => dShort(r.d) + ': ' + rName(r.r[id])).join(', '))}">${v.length > 1 ? `<polyline points="${v.map((r, i) => X(i) + ',' + Y(r.r[id])).join(' ')}"/>` : ''}${v.map((r, i) => `<circle class="${rInfo(r.r[id])[3]}" cx="${X(i)}" cy="${Y(r.r[id])}" r="4"/>`).join('')}</svg>`;
}
const delta = (a, b) => a === null || b === null ? '' : `<span class="muted small">${a > b ? '▲ +' + (a - b) : a < b ? '▼ −' + (b - a) : '= 0'}</span>`;

let pos = null, posFor = null; // aktueller Punkt im Durchgang
export function checkView(view, [sub] = []) {
  const p = me(); if (p && sub === 'durchgang' && draft(p)) return runView(view, p);
  const cl = items(), rs = p ? finished(p) : [], cur = rs.at(-1), prev = rs.at(-2), dr = p && draft(p), groups = [...new Set(cl.map(x => x.group))], c = p?.check || {};
  const row = x => `<button type="button" class="cl-i" data-it="${h(x.id)}">${cur ? dot(cur.r[x.id]) : dot(c[x.id] ? 2 : null)}<span>${h(x.text)}${!cur && c[x.id] ? `<small class="muted">${L('abgehakt am ', 'ticked on ')}${h(dLong(c[x.id]))}</small>` : ''}${p ? goalTags(p, x) : ''}</span>${spark(rs, x.id)}</button>`;
  page(view, L('Checkliste', 'Checklist'), !p ? '' : !cl.length ? `<div class="note"><p>${L('Die Checkliste kommt aus der Importdatei.', 'The checklist comes from the import file.')}</p></div>` : `
    <section class="card">${cur ? `<p class="label">${L('Stand vom ', 'As of ')}${h(dLong(cur.d))}</p><p class="big" id="clsc">${pc(score(cur))} ${prev ? delta(score(cur), score(prev)) : ''}</p><p class="small muted">${R.map(x => `${cl.filter(i => cur.r[i.id] === x[0]).length} ${L(x[1], x[2])}`).join(' · ')}</p>`
      : `<p>${L('Geh die Liste einmal durch und bewerte jeden Punkt. Der Durchgang wird mit Datum gespeichert. Ab dem zweiten siehst du, wie du dich entwickelst.', 'Go through the list once and rate every point. The review is saved with its date. From the second one on you can see how you develop.')}</p>`}
      <button type="button" class="primary gw-wide" data-act="run">${dr ? L(`Durchgang fortsetzen (${Object.keys(dr.r).length} von ${cl.length})`, `Continue review (${Object.keys(dr.r).length} of ${cl.length})`) : cur?.d === today() ? L('Heutigen Durchgang ändern', 'Edit today’s review') : L('Neuen Durchgang starten', 'Start a new review')}</button></section>
    ${rs.length > 1 ? `<section class="card"><h2>${L('Entwicklung', 'Development')}</h2>${curve(rs)}</section>` : ''}
    ${groups.map((g, i) => { const xs = cl.filter(x => x.group === g), a = cur && score(cur, xs), b = prev ? score(prev, xs) : null; return `<details class="card zi-grp" data-g="c-${i}"${isOpen('c-' + i, false) ? ' open' : ''}><summary><b>${h(g)}</b><span class="muted small">${cur ? pc(a) + ' ' + delta(a, b) : `${xs.filter(x => c[x.id]).length}/${xs.length}`}</span></summary>${xs.map(row).join('')}</details>`; }).join('')}
    ${rs.length ? `<details data-g="c-all"${isOpen('c-all', false) ? ' open' : ''}><summary>${L(`Alle Durchgänge (${rs.length})`, `All reviews (${rs.length})`)}</summary>${[...rs].reverse().map(r => `<div class="row between"><span>${h(dLong(r.d))}</span><span>${pc(score(r))} <button type="button" class="gv-x" data-rdel="${h(r.id)}" aria-label="${h(L('Durchgang löschen', 'Delete review'))}">×</button></span></div>`).join('')}</details>` : ''}`);
  if (!p) return;
  view._click = async (e, act) => {
    if (act === 'run') {
      if (!dr) await saveP(p.id, q => { q.reviews ||= []; const same = q.reviews.find(x => !x.open && x.d === today()); if (same) { same.open = true; return; } const first = !q.reviews.length, r = {}; if (first) for (const x of cl) if (q.check?.[x.id]) r[x.id] = 2; q.reviews.push({ id: newId('r'), d: today(), open: true, r, n: {} }); });
      const d = draft(me()); pos = Math.max(0, cl.findIndex(x => d?.r[x.id] == null)); if (d && cl.every(x => d.r[x.id] != null)) pos = 0;
      if (!finished(p).length && !dr) pos = 0; posFor = d?.id;
      location.hash = '#ziele/check/durchgang'; return;
    }
    const pt = e.target.closest('[data-pt]'); if (pt) { $('.cl-pt', view).textContent = pt.dataset.pt; return; }
    const it = e.target.closest('[data-it]'); if (it) return itemBox(p, cl.find(x => x.id === it.dataset.it));
    const rd = e.target.closest('[data-rdel]'); if (rd) { const r = rs.find(x => x.id === rd.dataset.rdel); if (await confirmBox(L(`Durchgang vom ${dLong(r.d)} löschen?`, `Delete the review of ${dLong(r.d)}?`), { ok: L('Löschen', 'Delete'), danger: true })) saveP(p.id, q => { q.reviews = q.reviews.filter(x => x.id !== r.id); }); }
  };
  view.querySelectorAll('[data-pt]').forEach(g => { g.onmouseenter = () => { $('.cl-pt', view).textContent = g.dataset.pt; }; });
}

function itemBox(p, x) {
  const rs = finished(p).filter(r => r.r[x.id] != null).reverse();
  const m = modal(`<div data-raw><p class="label cl-t">${h(x.group)}</p><p>${h(x.text)}</p>
    ${rs.length ? `<h2>${L('Verlauf', 'History')}</h2>${spark([...rs].reverse(), x.id)}${rs.map(r => `<p class="cl-h">${dot(r.r[x.id])}<span>${h(dLong(r.d))}: ${rName(r.r[x.id])}${r.n?.[x.id] ? `<small class="muted">${h(r.n[x.id])}</small>` : ''}</span></p>`).join('')}` : `<p class="muted">${L('Noch nicht bewertet.', 'Not rated yet.')}</p>`}
    ${goalTags(p, x)}<div class="row"><button type="button" class="primary" id="clg">${L('Ziel daraus machen', 'Turn into a goal')}</button><button type="button" data-close>${L('Schließen', 'Close')}</button></div></div>`);
  $('#clg', m).onclick = () => { m.close(); newGoal(p, x); };
}

// ---------- Durchgang: ein Punkt nach dem anderen ----------
function runView(view, p) {
  const cl = items(), d = draft(p), last = finished(p).at(-1); if (pos === null || posFor !== d.id) { const i = cl.findIndex(x => d.r[x.id] == null); pos = i < 0 ? cl.length : i; posFor = d.id; }
  if (pos >= cl.length) return endView(view, p, d, last);
  const x = cl[pos], n = Object.keys(d.r).length, lv = last?.r[x.id];
  page(view, L('Durchgang', 'Review'), `<p class="small"><a href="#ziele/check">‹ ${L('Später weitermachen', 'Continue later')}</a></p>
    <div class="cl-p"><span class="hh-bar"><span style="width:${Math.round(n / cl.length * 100)}%"></span></span><span class="muted small">${pos + 1}/${cl.length}</span></div>
    <section class="card cl-run"><p class="label">${h(x.group)}</p><p class="lead">${h(x.text)}</p>${lv != null ? `<p class="small muted">${L('Letztes Mal: ', 'Last time: ')}${rName(lv)} (${h(dShort(last.d))})</p>` : p.check?.[x.id] && !last ? `<p class="small muted">${L('Abgehakt am ', 'Ticked on ')}${h(dLong(p.check[x.id]))}</p>` : ''}
      <label>${L('Notiz (optional)', 'Note (optional)')}<textarea id="cln" rows="2" maxlength="1000">${h(d.n?.[x.id] || '')}</textarea></label>
      <div class="gw-mark">${R.map(([v, de, en]) => `<button type="button" data-v="${v}" class="${d.r[x.id] === v ? 'on' : ''}" aria-pressed="${d.r[x.id] === v}">${dot(v)}${L(de, en)}</button>`).join('')}</div></section>
    <div class="row between"><button type="button" data-act="back"${pos ? '' : ' disabled'}>‹ ${L('Zurück', 'Back')}</button><button type="button" data-act="skip">${d.r[x.id] != null ? L('Weiter', 'Next') : L('Überspringen', 'Skip')} ›</button></div>
    <p><button type="button" class="link" data-act="end">${L('Zum Abschluss', 'Go to the end')}</button></p>`);
  const go = to => { pos = to; runView(view, me()); scrollTo(0, 0); };
  const keep = v => { const note = $('#cln', view).value.trim(); if (v === undefined && note === (d.n?.[x.id] || '')) return; return saveP(p.id, q => { const y = q.reviews.find(z => z.id === d.id); if (!y) return false; if (v !== undefined) y.r[x.id] = v; y.n ||= {}; if (note) y.n[x.id] = note; else delete y.n[x.id]; }); };
  let busy = false;
  view._click = async (e, act) => {
    const b = e.target.closest('[data-v]'); if (busy || (!b && !['back', 'skip', 'end'].includes(act))) return; busy = true;
    await keep(b ? +b.dataset.v : undefined); go(b || act === 'skip' ? pos + 1 : act === 'back' ? pos - 1 : cl.length);
  };
}
function endView(view, p, d, last) {
  const cl = items(), miss = cl.filter(x => d.r[x.id] == null).length, by = v => cl.filter(x => d.r[x.id] === v);
  const li = x => `<li><span>${h(x.text)}${d.n?.[x.id] ? `<small class="muted">${h(d.n[x.id])}</small>` : ''}${goalTags(p, x)}</span><button type="button" data-goal="${h(x.id)}">+ ${L('Ziel', 'Goal')}</button></li>`;
  page(view, L('Abschluss', 'Summary'), `<section class="card"><p class="label">${L('Dein Stand heute', 'Your score today')}</p><p class="big">${pc(score(d))} ${last ? delta(score(d), score(last)) : ''}</p>${miss ? `<p class="small muted">${L(`${miss} Punkte sind noch nicht bewertet.`, `${miss} points are not rated yet.`)}</p>` : ''}
      <div class="row"><button type="button" class="primary" data-act="finish"${Object.keys(d.r).length ? '' : ' disabled'}>${L('Mit heutigem Datum speichern', 'Save with today’s date')}</button><button type="button" data-act="again">${miss ? L('Offene bewerten', 'Rate open points') : L('Noch einmal ansehen', 'Look again')}</button></div></section>
    <p class="muted">${L('Aus jedem Punkt kannst du ein Ziel machen. Es erscheint dann unter „Ziele“.', 'You can turn any point into a goal. It then appears under “Goals”.')}</p>
    ${[0, 1, 2].map(v => by(v).length ? `<details class="card zi-grp" data-g="ce-${v}"${isOpen('ce-' + v, v === [0, 1, 2].find(z => by(z).length)) ? ' open' : ''}><summary><b>${dot(v)} ${rName(v)}</b><span class="muted small">${by(v).length}</span></summary><ul class="cl-e">${by(v).map(li).join('')}</ul></details>` : '').join('')}
    <p><button type="button" class="link" data-act="drop">${L('Durchgang verwerfen', 'Discard review')}</button></p>`);
  view._click = async (e, act) => {
    if (act === 'again') { const i = cl.findIndex(x => d.r[x.id] == null); pos = i < 0 ? 0 : i; return runView(view, p); }
    if (act === 'finish') { await saveP(p.id, q => { const y = q.reviews.find(z => z.id === d.id); if (y) { delete y.open; y.d = today(); } }); pos = null; location.hash = '#ziele/check'; return; }
    if (act === 'drop') { if (await confirmBox(L('Diesen Durchgang verwerfen? Die Bewertungen gehen verloren.', 'Discard this review? Its ratings will be lost.'), { ok: L('Verwerfen', 'Discard'), danger: true })) { await saveP(p.id, q => { q.reviews = q.reviews.filter(z => z.id !== d.id); }); pos = null; location.hash = '#ziele/check'; } return; }
    const g = e.target.closest('[data-goal]'); if (g) newGoal(p, cl.find(x => x.id === g.dataset.goal));
  };
}
