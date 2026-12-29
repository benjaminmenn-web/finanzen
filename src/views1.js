// Übersicht, Buchungen, Erfassen/Bearbeiten, Konten, Kontoauszug mit Abgleich.
import { app, autoBackup } from './app.js';
import { h, $, $$, eur, dDE, monDE, cls, toast, modal, confirmBox, accOptions, pickHtml, bindPick, parseNum, num2, bars, line } from './ui.js';
import { today, ym, r2, txAmount, addMonths } from './model.js';
import { newId } from './vault.js';
import { loanInfo, splitPayment } from './loans.js';
import { readReceipt } from './ai.js';
import { backupToFolder } from './backup.js';
import { analyzeFile, splitFromItems, itemKey } from './receipts.js';
import { bankKeys } from './bankimport.js';

const M = () => app.model, Vt = () => app.vault;
export const REFS = ['Karte', 'Lastschrift', 'Abbuchung', 'Umbuchung', 'Bar', 'Eingang', 'Einzahlung', 'Haushaltsgeld'];

// ---------- Übersicht ----------
export function start(view) {
  const m = M(), t = today(), mon = ym(t);
  const nw = m.netWorth();
  const money = m.accountsOf(2).map(a => ({ a, b: m.balance(a.id) })).filter(x => Math.abs(x.b) > 0.004 || x.a.id === m.meta.settings.defaultPay);
  const s = m.monthSummary(mon), sPrev = m.monthSummary(ym(addMonths(t, -1)));
  const due = m.dueRecurring(t), soon = m.meta.recur.filter(r => !r.paused && (m.inScope(r.from) || m.inScope(r.to)) && r.next > t && r.next <= addMonths(t, 0).slice(0, 8) + '31').slice(0, 6);
  const over = m.budgetRows(mon).filter(b => b.budget > 0 && b.spent > b.budget).sort((a, b) => (b.spent - b.budget) - (a.spent - a.budget)).slice(0, 5);
  const loanWarn = m.meta.loans.filter(l => !m.acc(l.acc)?.inactive && m.inScope(l.acc) && l.kind === 'in').map(l => ({ l, i: loanInfo(m, l) })).filter(x => !x.i.fixedPlan && (x.i.warn || !x.l.fixedUntil && x.l.rate > 0 && Math.abs(x.i.bal) > 1));
  const open = m.accountsOf(2).map(a => ({ a, n: m.openCount(a.id) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n);
  const series = m.months(24).map(mo => ({ l: monDE(mo), v: m.netWorth(mo + '-31').total }));
  view.innerHTML = `
  <section class="hero">
    <div><p class="label">Nettovermögen</p><p class="big">${eur(nw.total, true)}</p>
      <p class="muted">Geld ${eur(nw.money, true)} · Vermögenswerte ${eur(nw.assets, true)} · Darlehen ${eur(nw.debts, true)}${nw.lent ? ' · verliehen ' + eur(nw.lent, true) : ''}</p>
      ${m.hasGmbH && m.scope === 'all' ? (() => { const g = m.netWorth(today(), 'g').total, pr = r2(nw.total - g); return `<p class="split"><span><b>Privat</b> ${eur(pr, true)}</span><span><b>GmbH</b> ${eur(g, true)}</span></p>`; })() : ''}</div>
    <div class="chart">${line(series)}</div>
  </section>
  ${app.backupNeedsClick ? `<div class="note row between"><span>Backup in deinen Ordner ist fällig.</span><button class="primary" id="bkNow">Jetzt sichern</button></div>` : ''}
  <div class="grid">
    <section class="card"><h2>Geldkonten</h2><table class="list">${money.map(x => `<tr><td><a href="#konto/${x.a.id}">${h(x.a.name)}</a></td><td class="num ${x.b < 0 ? 'neg' : ''}">${eur(x.b)}</td></tr>`).join('')}
      <tr class="sum"><td>Summe</td><td class="num">${eur(nw.money)}</td></tr></table></section>
    <section class="card"><h2>${monDE(mon, true)}</h2>
      <div class="kpis"><div><p class="label">Einnahmen</p><p class="mid pos">${eur(s.inc, true)}</p></div><div><p class="label">Ausgaben</p><p class="mid">${eur(s.exp, true)}</p></div><div><p class="label">Saldo</p><p class="mid ${cls(s.net)}">${eur(s.net, true)}</p></div></div>
      <p class="small muted">Vormonat: Einnahmen ${eur(sPrev.inc, true)}, Ausgaben ${eur(sPrev.exp, true)}</p>
      ${over.length ? `<h3>Über Budget</h3>${bars(over.map(b => ({ label: b.acc.name, value: b.spent, cls: 'neg', sub: 'Budget ' + eur(b.budget, true) })))}` : '<p class="muted">Alle Budgets im Rahmen.</p>'}
      <p><a href="#budgets">Alle Budgets →</a></p></section>
    <section class="card"><h2>Daueraufträge</h2>
      ${due.length ? `<p><b>${due.length} fällig</b></p><table class="list">${due.map(r => `<tr><td>${dDE(r.next)}</td><td>${h(r.text)}</td><td class="num">${eur(r.amount)}</td></tr>`).join('')}</table><button class="primary" id="bookDue">Alle fälligen buchen</button>` : '<p class="muted">Nichts fällig.</p>'}
      ${soon.length ? `<h3>Demnächst</h3><table class="list">${soon.map(r => `<tr><td>${dDE(r.next)}</td><td>${h(r.text)}</td><td class="num">${eur(r.amount)}</td></tr>`).join('')}</table>` : ''}</section>
    <section class="card"><h2>Hinweise</h2><ul class="hints">
      ${loanWarn.map(x => x.l.fixedUntil ? `<li class="${x.i.warn === 'akut' ? 'neg' : ''}"><a href="#darlehen">${h(x.l.name)}</a>: Zinsbindung endet ${dDE(x.l.fixedUntil)} (in ${x.i.monthsToFixed} Monaten), Restschuld dann ca. ${eur(x.i.restAtFixed, true)}. Anschlussfinanzierung prüfen.</li>` : `<li><a href="#darlehen">${h(x.l.name)}</a>: Zinsbindung noch nicht eingetragen.</li>`).join('')}
      ${open.slice(0, 4).map(x => `<li><a href="#konto/${x.a.id}">${h(x.a.name)}</a>: ${x.n} Buchungen nicht abgeglichen</li>`).join('')}
      ${!loanWarn.length && !open.length ? '<li class="muted">Keine offenen Punkte.</li>' : ''}</ul></section>
  </div>`;
  $('#bookDue')?.addEventListener('click', () => bookRecurring(due));
  $('#bkNow')?.addEventListener('click', async e => { e.target.disabled = true; try { const r = await backupToFolder(app.store, { interactive: true }); app.backupNeedsClick = false; toast('Backup gespeichert: ' + r.name); start(view); } catch (err) { toast(err.message, 'err'); e.target.disabled = false; } });
}

// Daueraufträge buchen (alle Termine bis heute), Darlehensraten automatisch in Zins/Tilgung aufteilen
export async function bookRecurring(list) {
  const m = M(), t = today(), txs = [];
  const recur = structuredClone(m.meta.recur); let skipped = 0;
  for (const r0 of list) {
    const r = recur.find(x => x.id === r0.id);
    let guard = 0;
    while (r.next && r.next <= t && guard++ < 60) {
      // schon vorhanden (z. B. per Bank-Import)? Dann nur den Termin weiterschieben
      const dup = m.ledgerRaw(r.from).find(l => l.amt < 0 && Math.abs(-l.amt - r.amount) < 0.005 && Math.abs(Date.parse(l.tx.d) - Date.parse(r.next)) <= 5 * 864e5 && (l.tx.rec === r.id || l.tx.o.some(x => x[0] === r.to)));
      if (dup) { r.last = r.next; r.next = m.nextDate(r); skipped++; continue; }
      const loan = r.loan && m.meta.loans.find(l => l.acc === r.to || l.acc === r.from);
      const to = loan && loan.kind === 'in' ? splitPayment(m, loan, r.amount, r.next) : [[r.to, r.amount, '']];
      txs.push({ id: newId('t'), d: r.next, t: r.text, r: r.ref || 'Lastschrift', f: [[r.from, r.amount, '']], o: to, rec: r.id });
      r.last = r.next; r.next = m.nextDate(r);
    }
  }
  if (txs.length) await Vt().saveTx(txs);
  await Vt().saveMeta(meta => { for (const r of recur) { const x = meta.recur.find(y => y.id === r.id); if (x) { x.next = r.next; x.last = r.last; } } });
  toast(txs.length + ' Buchungen erzeugt' + (skipped ? `, ${skipped} waren schon gebucht` : ''));
}

// ---------- Buchungsliste ----------
const flt = { q: '', acc: '', from: '', to: '', open: false, rec: '', amin: '', amax: '', limit: 150 };
// Abgleich-Status einer Buchung: 'bank' = mit Bankumsatz verknüpft (Import), 'rec' = von Hand abgeglichen, 'open' = Geldkonto noch nicht abgeglichen, '' = kein Geldkonto
export function recOf(m, t, accId) {
  const money = [...t.f, ...t.o].filter(l => accId ? l[0] === accId : m.isMoney(l[0]));
  if (!money.length) return '';
  if (money.every(l => l[2] === 'R')) return bankKeys(t).length ? 'bank' : 'rec';
  return bankKeys(t).length ? 'bank' : 'open';
}
export const recBadge = s => s === 'bank' ? '<span class="tag recb" title="Mit dem Bankumsatz aus dem Kontoauszug-Import verknüpft">✓ Bank</span>'
  : s === 'rec' ? '<span class="tag recm" title="Abgeglichen (von Hand oder aus MoneyPlan)">✓ abgeglichen</span>' : '';
export function buchungen(view) {
  const m = M();
  view.innerHTML = `<div class="row between"><h1>Buchungen</h1><button class="primary" id="nb">+ Buchung</button></div>
  <form class="filters" id="ff"><input type="search" name="q" placeholder="Suchen: Text, Betrag, Notiz" value="${h(flt.q)}">
  <select name="acc">${accOptions(m, +flt.acc || null, { empty: 'Alle Konten', includeInactive: true })}</select>
  <input type="date" name="from" value="${flt.from}" aria-label="von"><input type="date" name="to" value="${flt.to}" aria-label="bis">
  <select name="rec" aria-label="Abgleich"><option value="">Alle Buchungen</option><option value="bank"${flt.rec === 'bank' ? ' selected' : ''}>✓ mit Bank verknüpft</option><option value="rec"${flt.rec === 'rec' ? ' selected' : ''}>✓ von Hand abgeglichen</option><option value="open"${flt.rec === 'open' ? ' selected' : ''}>noch nicht abgeglichen</option></select>
  <input name="amin" inputmode="decimal" placeholder="Betrag ab €" value="${h(flt.amin)}" aria-label="Betrag ab"><input name="amax" inputmode="decimal" placeholder="Betrag bis €" value="${h(flt.amax)}" aria-label="Betrag bis"></form>
  <div id="tl"></div>`;
  const f = $('#ff');
  const draw = () => {
    const q = flt.q.trim().toLowerCase(), qn = parseNum(flt.q), acc = +flt.acc;
    const num = s => { const x = parseNum(String(s).replace('-', '')); return s === '' || isNaN(x) ? null : Math.abs(x); }, amin = num(flt.amin), amax = num(flt.amax);
    let n = 0; const rows = [];
    for (const t of Vt().sortedTx()) {
      if (!m.txInScope(t)) continue;
      if (flt.from && t.d < flt.from) continue; if (flt.to && t.d > flt.to) continue;
      if (acc && !t.f.some(l => l[0] === acc) && !t.o.some(l => l[0] === acc)) continue;
      if (amin != null || amax != null) { const a = txAmount(t); if ((amin != null && a < amin - 0.004) || (amax != null && a > amax + 0.004)) continue; }
      if (flt.rec && recOf(m, t, acc && m.isMoney(acc) ? acc : null) !== flt.rec) continue;
      if (q && !(t.t.toLowerCase().includes(q) || (t.n || '').toLowerCase().includes(q) || (!isNaN(qn) && qn && (Math.abs(txAmount(t) - Math.abs(qn)) < 0.005 || [...t.f, ...t.o].some(l => Math.abs(l[1] - Math.abs(qn)) < 0.005))) || [...t.f, ...t.o].some(l => m.accName(l[0]).toLowerCase().includes(q)))) continue;
      n++; if (rows.length < flt.limit) rows.push(t);
    }
    $('#tl').innerHTML = `<p class="small muted">${n} Buchungen</p>${txTable(rows, acc)}${n > rows.length ? `<button id="more">Weitere anzeigen</button>` : ''}`;
    $('#more')?.addEventListener('click', () => { flt.limit += 300; draw(); });
    bindTxRows($('#tl'));
  };
  f.oninput = () => { Object.assign(flt, { q: f.q.value, acc: f.acc.value, from: f.from.value, to: f.to.value, rec: f.rec.value, amin: f.amin.value.trim(), amax: f.amax.value.trim(), limit: 150 }); clearTimeout(f._t); f._t = setTimeout(draw, 150); };
  f.onsubmit = e => e.preventDefault();
  $('#nb').onclick = () => editTx(null);
  draw();
}
// Art einer Buchung aus Sicht deines Geldes: −1 Ausgabe (rot), +1 Einnahme oder Erstattung (grün), 0 Umbuchung (neutral).
// Ausgabe = Geld geht AN ein Ausgaben-/Einnahmenkonto; Erstattung/Einnahme = Geld kommt VON einem solchen Konto.
export function txSign(m, t) {
  const pl = id => m.isExpense(id) || m.isIncome(id);
  const toPL = t.o.some(l => pl(l[0])), fromPL = t.f.some(l => pl(l[0]));
  return toPL && !fromPL ? -1 : fromPL && !toPL ? 1 : 0;
}

export function txTable(rows, ownAcc) {
  const m = M();
  return `<table class="tx stack"><thead><tr><th>Datum</th><th>Text</th><th>Von</th><th>An</th><th class="num">Betrag</th></tr></thead><tbody>${rows.map(t => {
    const legs = l => l.map(x => h(m.accName(x[0]))).join(', ');
    const sign = txSign(m, t);
    // Vorzeichen: bei gefiltertem Geldkonto aus dessen Sicht, sonst Ausgabe minus / Einnahme plus
    const inF = ownAcc && t.f.some(l => l[0] === ownAcc), inO = ownAcc && t.o.some(l => l[0] === ownAcc);
    const shown = ownAcc && m.isMoney(ownAcc) && inF !== inO ? (inF ? -1 : 1) : sign;
    const color = sign < 0 ? 'neg' : sign > 0 ? 'pos' : '';
    return `<tr data-id="${h(t.id)}"><td>${dDE(t.d)}</td><td>${h(t.t)}${t.docs?.length ? ' <span class="tag">Beleg</span>' : ''} ${recBadge(recOf(m, t, ownAcc && m.isMoney(ownAcc) ? ownAcc : null))}<div class="small muted">${h(t.r)}</div></td><td>${legs(t.f)}</td><td>${legs(t.o)}</td><td class="num ${color}">${shown > 0 ? '+' : ''}${eur(shown < 0 ? -txAmount(t) : txAmount(t))}${(t.f.length > 1 || t.o.length > 1) ? `<div class="small muted">geteilt: ${(t.o.length > 1 ? t.o : t.f).map(x => h(m.accName(x[0])) + ' ' + num2(x[1])).join(' · ')}</div>` : ''}</td></tr>`;
  }).join('')}</tbody></table>`;
}
// nur einmal je Liste binden (sonst öffnen sich bei jedem Neuzeichnen mehr Fenster übereinander)
export function bindTxRows(el) { if (!el || el._txRows) return; el._txRows = true; el.addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr && !e.target.closest('input,a,button')) editTx(Vt().tx.get(tr.dataset.id)); }); }

// Mögliche Doppelte auf einem Konto: Bankimport-Buchung + eigene Buchung(en) mit gleichem Betrag/gleicher Summe (±5 Tage),
// oder zwei gleiche Buchungen (Datum, Betrag, Text)
export function findDuplicates(m, id) {
  const from = addMonths(today(), -12), led = m.ledgerRaw(id).filter(l => l.tx.d >= from);
  const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5, out = [], seen = new Set();
  const imported = led.filter(l => bankKeys(l.tx).length), own = led.filter(l => !bankKeys(l.tx).length);
  for (const I of imported) {
    const near = own.filter(e => !seen.has(e.tx.id) && days(e.tx.d, I.tx.d) <= 5 && Math.sign(e.amt) === Math.sign(I.amt));
    const one = near.find(e => Math.abs(e.amt - I.amt) < 0.005);
    let grp = one ? [one] : null;
    if (!grp) for (let a = 0; a < near.length && !grp; a++) for (let b = a + 1; b < near.length; b++) if (Math.abs(r2(near[a].amt + near[b].amt) - I.amt) < 0.005) { grp = [near[a], near[b]]; break; }
    if (!grp) continue;
    grp.forEach(e => seen.add(e.tx.id));
    out.push({ why: `Bankimport ${dDE(I.tx.d)} · ${eur(I.amt)} – ${grp.length === 1 ? 'gleiche Buchung schon vorhanden' : 'schon als 2 Buchungen erfasst'}`, tx: [I.tx, ...grp.map(e => e.tx)] });
  }
  const byKey = new Map();
  for (const l of led) { if (seen.has(l.tx.id)) continue; const k = l.tx.d + '|' + l.amt + '|' + (l.tx.t || '').trim().toLowerCase(); (byKey.get(k) || byKey.set(k, []).get(k)).push(l.tx); }
  for (const [k, txs] of byKey) if (txs.length > 1) out.push({ why: `${dDE(txs[0].d)} · ${eur(+k.split('|')[1])} – ${txs.length}× gleiche Buchung`, tx: txs });
  return out.sort((a, b) => b.tx[0].d.localeCompare(a.tx[0].d));
}

// ---------- Erfassen / Bearbeiten ----------
export function editTx(tx, preset = {}) {
  // Dieselbe Buchung nie zweimal übereinander öffnen
  if (tx && [...document.querySelectorAll('dialog[open]')].some(x => x.dataset.tx === tx.id)) return;
  const m = M(), isNew = !tx;
  const settings = m.meta.settings;
  // Bereich der Buchung (Privat / GmbH): Konten verschiedener Bereiche dürfen nie gemischt werden
  const hasG = m.hasGmbH;
  const firstAcc = [...(tx?.f || preset.f || []), ...(tx?.o || preset.o || [])].find(l => l[0])?.[0];
  let ent = firstAcc ? m.ent(firstAcc) : m.scope === 'g' ? 'g' : 'p';
  const inEnt = id => !hasG || m.ent(id) === ent;
  const t = tx ? structuredClone(tx) : { id: newId('t'), d: today(), t: '', r: 'Karte', f: [[m.payAcc(ent) || '', 0, '']], o: [['', 0, '']], ...preset };
  let docs = t.docs ? [...t.docs] : [];
  const pending = [];
  const amt0 = txAmount(t) || '';
  const d = modal(`<h2>${isNew ? 'Neue Buchung' : 'Buchung bearbeiten'}</h2>
  ${hasG ? `<div class="row entrow"><span class="small muted">Bereich</span><div class="seg" id="entSeg">${['p', 'g'].map(e => `<button type="button" data-ent="${e}" class="${e === ent ? 'on' : ''}">${h(m.entName(e))}</button>`).join('')}</div></div>
  <div class="note" id="mixN" hidden></div>` : ''}
  <form id="tf" autocomplete="off">
    <div class="g2"><label>Betrag<input name="amt" inputmode="decimal" value="${amt0 ? num2(amt0) : ''}" required class="amt" placeholder="0,00"></label>
    <label>Datum<input type="date" name="d" value="${t.d}" required></label></div>
    <label>Text<input name="t" value="${h(t.t)}" list="txts" required placeholder="z. B. Globus, Strom, Tanken"></label><datalist id="txts">${m.textList().slice(0, 400).map(x => `<option value="${h(x)}">`).join('')}</datalist>
    <div class="side2"><fieldset><legend>Von</legend><div id="fL"></div><button type="button" class="link" data-add="f">+ aufteilen</button></fieldset>
    <fieldset><legend>An</legend><div id="oL"></div><button type="button" class="link" data-add="o">+ aufteilen</button></fieldset></div>
    <p class="small" id="chk"></p>
    <details id="itW" hidden><summary id="itS">Positionen</summary><div id="itL"></div></details>
    <div class="g2"><label>Art<select name="r">${[...new Set([...REFS, t.r].filter(Boolean))].map(r => `<option${r === t.r ? ' selected' : ''}>${h(r)}</option>`).join('')}</select></label>
    <label id="ccW" hidden>Kostenstelle<select name="cc"></select></label></div>
    <label>Notiz<input name="n" value="${h(t.n || '')}"></label>
    <div class="docs"><span class="label">Belege</span><div id="docL"></div>
      <div class="row wrap"><label class="btn">Foto / QR-Code<input type="file" id="docF" accept="image/*" capture="environment" hidden></label><label class="btn">PDF / Bild wählen<input type="file" id="docP" accept="image/*,application/pdf" multiple hidden></label></div><p class="small muted" id="rinfo"></p></div>
    <div class="row between">${isNew ? '<span></span>' : '<button type="button" class="danger" id="del">Löschen</button>'}
      <div class="row"><button type="button" data-close>Abbrechen</button>${isNew ? '<button type="submit" name="again" value="1">Speichern + neu</button>' : ''}<button type="submit" class="primary">Speichern</button></div></div>
  </form>`, { wide: true });
  if (tx) d.dataset.tx = tx.id;
  const f = $('#tf', d);
  const legHtml = (side, legs) => legs.map((l, i) => `<div class="leg">${pickHtml(`<select data-s="${side}" data-i="${i}" required>${accOptions(m, l[0] || null, { filter: a => inEnt(a.id) || a.id === l[0] })}</select>`)}${legs.length > 1 ? `<input data-a="${side}" data-i="${i}" inputmode="decimal" value="${l[1] ? num2(l[1]) : ''}" placeholder="Betrag"><button type="button" class="link" data-rm="${side}" data-i="${i}">×</button>` : ''}</div>`).join('');
  const showMix = () => { // Hinweis, wenn eine (alte) Buchung Privat und GmbH mischt
    const n = $('#mixN', d); if (!n) return;
    const mixed = m.isMixed(t); n.hidden = !mixed;
    if (mixed) n.innerHTML = `<b>Diese Buchung mischt Privat und GmbH.</b> <span>${isNew ? 'Bitte Konten aus nur einem Bereich wählen.' : 'Ändere die Konten so, dass alle zu einem Bereich gehören, oder teile sie auf:'}</span>${isNew ? '' : ' <button type="button" id="splitMix">In zwei Buchungen aufteilen</button>'}`;
  };
  const drawLegs = () => { $('#fL', d).innerHTML = legHtml('f', t.f); $('#oL', d).innerHTML = legHtml('o', t.o); check(); cc(); showMix(); };
  const amount = () => parseNum(f.amt.value);
  const fill = () => { const a = amount(); for (const s of ['f', 'o']) { if (t[s].length === 1) t[s][0][1] = a; else { const rest = r2(a - t[s].slice(1).reduce((x, l) => x + (l[1] || 0), 0)); t[s][0][1] = rest; const inp = $(`input[data-a="${s}"][data-i="0"]`, d); if (inp) inp.value = num2(rest); } } check(); };
  const check = () => {
    const a = amount(), sf = r2(t.f.reduce((x, l) => x + (l[1] || 0), 0)), so = r2(t.o.reduce((x, l) => x + (l[1] || 0), 0));
    const ok = !isNaN(a) && a > 0 && Math.abs(sf - a) < 0.005 && Math.abs(so - a) < 0.005;
    $('#chk', d).innerHTML = ok || !f.amt.value.trim() ? '' : `<span class="neg">Aufteilung stimmt nicht: Von ${eur(sf)}, An ${eur(so)}, Betrag ${eur(a || 0)}</span>`;
    return ok;
  };
  const cc = () => { // Kostenstellen, wenn auf ein Projekt gebucht wird
    const p = m.meta.projects.find(p => t.o.some(l => l[0] === p.acc));
    $('#ccW', d).hidden = !p?.centres.length;
    if (p) f.cc.innerHTML = '<option value="">—</option>' + p.centres.map(c => `<option value="${c.id}"${c.id === t.cc ? ' selected' : ''}>${h(c.name)}</option>`).join('');
  };
  const drawDocs = () => {
    $('#docL', d).innerHTML = [...docs.map((x, i) => `<span class="chip"><a href="#" data-open="${i}">${h(x.name)}</a> <button type="button" class="link" data-rmdoc="${i}">×</button></span>`),
      ...pending.map((x, i) => `<span class="chip new">${h(x.name)} <button type="button" class="link" data-ai="${i}">KI lesen</button> <button type="button" class="link" data-rmp="${i}">×</button></span>`)].join('') || '<span class="muted small">keine</span>';
  };
  // Positionen (aus PDF-Beleg): je Artikel ein Konto; ergibt die Aufteilung der Gegenseite
  let items = (t.items || []).map(([n, a, acc]) => ({ name: n, amt: a, acc: acc || null }));
  const itemDefaults = () => { const map = m.meta.itemMap || {}; const fb = t.o.find(l => l[0] && !m.isMoney(l[0]))?.[0] || null; for (const it of items) if (!it.acc) it.acc = (map[itemKey(it.name)] && m.acc(map[itemKey(it.name)])) ? map[itemKey(it.name)] : fb; };
  const applyItems = () => {
    if (!items.length) return; const tot = amount() || items.reduce((s, i) => s + i.amt, 0);
    const fb = items.find(i => i.acc)?.acc || t.o[0][0];
    const by = new Map(); for (const i of items) { const a = i.acc || fb; by.set(a, r2((by.get(a) || 0) + i.amt)); }
    let legs = [...by].filter(([a, v]) => a && v > 0.004).map(([a, v]) => [a, v, '']);
    if (legs.length) { legs.sort((x, y) => y[1] - x[1]); legs[0][1] = r2(legs[0][1] + r2(tot - legs.reduce((s, l) => s + l[1], 0))); t.o = legs; drawLegs(); check(); }
  };
  const drawItems = () => {
    $('#itW', d).hidden = !items.length; if (!items.length) return;
    const unk = items.filter(i => !(m.meta.itemMap || {})[itemKey(i.name)]).length;
    $('#itS', d).textContent = `${items.length} Positionen${unk ? ` · ${unk} neu – bitte Konto prüfen` : ' · alle bekannt'}`;
    $('#itL', d).innerHTML = `<table class="list">${items.map((i, k) => `<tr><td>${h(i.name)}</td><td class="num">${eur(i.amt)}</td><td>${pickHtml(`<select data-it="${k}">${accOptions(m, i.acc, { filter: a => (m.isExpense(a.id) || m.clsOf(a.id) === 7) && inEnt(a.id) })}</select>`)}</td></tr>`).join('')}</table><p class="small muted">Die App merkt sich die Zuordnung je Artikel für künftige Belege.</p>`;
  };
  d.addEventListener('change', e => { const k = e.target.dataset.it; if (k != null) { items[+k].acc = +e.target.value || null; applyItems(); } });
  bindPick(d);
  drawLegs(); drawDocs(); if (items.length) { itemDefaults(); drawItems(); }
  f.amt.addEventListener('input', fill);
  f.t.addEventListener('change', () => { // Vorschlag aus gleichem Text übernehmen
    if (!isNew) return; const last = m.suggestFromText(f.t.value); if (!last) return;
    const a = amount() || txAmount(last), tot = txAmount(last);
    // Inaktive Konten (z. B. alte Kreditkarte) nicht übernehmen: Zahlkonto bleibt das gewählte, sonst leer zum Auswählen
    // Konten aus dem anderen Bereich (Privat/GmbH) ebenfalls nicht übernehmen
    const cur = t.f.length === 1 && t.f[0][0] && !m.acc(t.f[0][0])?.inactive && inEnt(t.f[0][0]) ? t.f[0][0] : m.payAcc(ent);
    const live = (id, money) => !m.acc(id)?.inactive && inEnt(id) ? id : money && m.isMoney(id) ? cur : '';
    const scale = (legs, money) => legs.map(l => [live(l[0], money), r2(l[1] / tot * a), '']);
    t.f = scale(last.f, true); t.o = scale(last.o, false); t.r = last.r; f.r.value = last.r;
    if (!amount()) f.amt.value = num2(a);
    drawLegs(); fill();
  });
  d.addEventListener('change', e => { const s = e.target.dataset.s; if (s) { t[s][+e.target.dataset.i][0] = +e.target.value || ''; cc(); showMix(); } });
  d.addEventListener('input', e => { const s = e.target.dataset.a; if (s) { t[s][+e.target.dataset.i][1] = parseNum(e.target.value) || 0; if (+e.target.dataset.i > 0) fill(); else check(); } });
  d.addEventListener('click', async e => {
    const b = e.target.closest('button,a,[data-ent],[data-add],[data-rm],[data-rmdoc],[data-rmp],[data-open],[data-ai]') || e.target; // auch Klick auf Text/Symbol im Button
    if (b.dataset.ent && b.dataset.ent !== ent) { // Bereich wechseln: Konten des anderen Bereichs leeren
      ent = b.dataset.ent; $$('#entSeg button', d).forEach(x => x.classList.toggle('on', x.dataset.ent === ent));
      const a = amount() || 0;
      t.f = t.f.every(l => !l[0] || !inEnt(l[0])) ? [[m.payAcc(ent) || '', a, '']] : t.f.map(l => inEnt(l[0]) ? l : ['', l[1], '']);
      t.o = t.o.map(l => l[0] && inEnt(l[0]) ? l : ['', l[1], '']);
      for (const i of items) if (i.acc && !inEnt(i.acc)) i.acc = null;
      drawLegs(); if (items.length) drawItems(); fill();
    }
    if (b.id === 'splitMix') splitMixed();
    if (b.dataset.add) { t[b.dataset.add].push(['', 0, '']); drawLegs(); fill(); }
    if (b.dataset.rm) { t[b.dataset.rm].splice(+b.dataset.i, 1); drawLegs(); fill(); }
    if (b.dataset.rmdoc) { docs.splice(+b.dataset.rmdoc, 1); drawDocs(); }
    if (b.dataset.rmp) { pending.splice(+b.dataset.rmp, 1); drawDocs(); }
    if (b.dataset.open) { e.preventDefault(); openDoc(docs[+b.dataset.open]); }
    if (b.dataset.ai) {
      b.textContent = 'liest …';
      try {
        const r = await readReceipt(m.meta.settings, pending[+b.dataset.ai], m.accountsOf(4).filter(a => inEnt(a.id)));
        if (r.total) f.amt.value = num2(r.total); if (r.date) f.d.value = r.date; if (r.merchant && !f.t.value) f.t.value = r.merchant;
        if (r.split?.length) { t.o = r.split.filter(s => m.acc(+s.acc) && inEnt(+s.acc)).map(s => [+s.acc, r2(s.amount), '']); if (!t.o.length) t.o = [['', 0, '']]; }
        drawLegs(); fill(); b.textContent = 'gelesen';
      } catch (err) { toast(err.message, 'err'); b.textContent = 'KI lesen'; }
    }
  });
  let qrSerial = null;
  const onFiles = async e => {
    const files = [...e.target.files]; e.target.value = ''; if (!files.length) return;
    pending.push(...files); drawDocs();
    $('#rinfo', d).textContent = 'Lese Beleg …';
    const info = await analyzeFile(files[0]);
    if (!info || !info.total) { $('#rinfo', d).textContent = files[0].type.startsWith('image/') ? 'Kein Kassen-QR-Code erkannt – Beleg ist trotzdem angehängt.' : 'Betrag nicht erkannt – Beleg ist trotzdem angehängt.'; return; }
    if (!amount()) f.amt.value = num2(info.total);
    if (info.date) f.d.value = info.date;
    const mapped = info.serial && (m.meta.qrMap || {})[info.serial];
    if (mapped && isNew) { // diese Kasse kennen wir schon
      f.t.value = mapped.t; f.r.value = mapped.r || f.r.value;
      if (mapped.f) t.f = [[mapped.f, info.total, '']];
      t.o = mapped.o.map(([a, sh]) => [a, r2(info.total * sh), '']);
      drawLegs();
    } else if (isNew && !f.t.value && info.merchant) { f.t.value = info.merchant; f.t.dispatchEvent(new Event('change')); }
    if (info.pay === 'Bar' && isNew) f.r.value = 'Bar';
    if (info.items?.length) {
      const { classifyUnknownItems } = await import('./views2.js');
      await classifyUnknownItems(info.items);
      items = info.items.map(i => ({ name: i.name, amt: i.amt, acc: null })); itemDefaults(); drawItems(); applyItems();
    }
    qrSerial = info.serial || null;
    fill();
    $('#rinfo', d).textContent = `Erkannt: ${eur(info.total)}${info.date ? ' vom ' + dDE(info.date) : ''}${info.merchant ? ' · ' + info.merchant : ''}${info.pay ? ' · ' + (info.pay === 'Bar' ? 'bar' : 'Karte') : ''}${mapped ? ' · Kasse bekannt' : info.serial ? ' · neue Kasse – wird nach dem Speichern gemerkt' : ''}`;
  };
  $('#docF', d).addEventListener('change', onFiles);
  $('#docP', d).addEventListener('change', onFiles);
  $('#del', d)?.addEventListener('click', async () => {
    if (!(await confirmBox('Diese Buchung löschen?', { ok: 'Löschen', danger: true }))) return;
    await Vt().saveTx([], [t.id]); for (const x of docs) Vt().delFile(x).catch(() => {}); d.close(); toast('Gelöscht');
  });
  // Gemischte Buchung in zwei Buchungen (je Bereich) aufteilen; das Geld läuft über je ein Gegenkonto
  const splitMixed = () => {
    // Vorschlag: Privat „Beteiligung …“ (in Gesamt herausgerechnet) und GmbH „Stammkapital“; fehlen sie, per Klick anlegen
    const stake = m.meta.accounts.find(a => !a.inactive && m.ent(a.id) === 'p' && a.elim && m.clsOf(a.id) === 5);
    const stamm = m.meta.accounts.find(a => !a.inactive && m.ent(a.id) === 'g' && /stammkapital/i.test(a.name));
    const dd = modal(`<h2>Buchung aufteilen</h2>
      ${stake && stamm ? '' : `<div class="note"><span>Für eine Einzahlung von Stammkapital fehlen noch Konten:</span> <b>${[stake ? '' : 'Beteiligung ' + m.entName('g') + ' (Privat)', stamm ? '' : 'Stammkapital (GmbH)'].filter(Boolean).map(h).join(', ')}</b> <button type="button" id="mkSc">Jetzt anlegen</button></div>`}
      <p>Aus dieser Buchung werden zwei: eine nur mit Privat-Konten und eine nur mit GmbH-Konten. Wähle je ein Gegenkonto, über das das Geld zwischen den Bereichen läuft.</p>
      <p class="small muted">Beispiele: Einzahlung Stammkapital → Privat „Beteiligung …“ / GmbH „Stammkapital“ · Darlehen an die GmbH → Privat „Verrechnungskonto GmbH“ / GmbH „Verrechnungskonto Gesellschafter“ · Ausschüttung → Privat „Dividenden“ / GmbH „Gewinnausschüttungen“.</p>
      <form id="sf"><label>Gegenkonto Privat${pickHtml(`<select name="p" required>${accOptions(m, stake?.id ?? null, { filter: a => m.ent(a.id) === 'p' })}</select>`)}</label>
      <label>Gegenkonto GmbH${pickHtml(`<select name="g" required>${accOptions(m, stamm?.id ?? null, { filter: a => m.ent(a.id) === 'g' })}</select>`)}</label>
      <div class="row end"><button type="button" data-close>Abbrechen</button><button class="primary">Aufteilen</button></div></form>`, { wide: true });
    bindPick(dd);
    $('#mkSc', dd)?.addEventListener('click', async () => {
      await Vt().saveMeta(meta => {
        let cid = Math.max(...meta.cats.map(c => c.id)), aid = Math.max(...meta.accounts.map(a => a.id));
        const cat = (cls, ent, name) => (meta.cats.find(c => c.cls === cls && (c.ent || 'p') === ent) || (meta.cats.push({ id: ++cid, cls, name, inactive: false, ...(ent === 'g' ? { ent } : {}) }), meta.cats[meta.cats.length - 1])).id;
        if (!stake) meta.accounts.push({ id: ++aid, cat: cat(5, 'p', 'Vermögenswerte'), name: 'Beteiligung ' + (meta.entities.find(x => x.id === 'g')?.name || 'GmbH'), inactive: false, ob: 0, ent: 'p', elim: true });
        if (!stamm) {
          if (!meta.classes.some(c => c.id === 8)) meta.classes.push({ id: 8, name: 'Eigenkapital' });
          meta.accounts.push({ id: ++aid, cat: cat(8, 'g', 'GmbH Eigenkapital'), name: 'Stammkapital', inactive: false, ob: 0, ent: 'g' });
        }
      });
      m.invalidate(); dd.close(); splitMixed();
    });
    $('#sf', dd).onsubmit = async e => {
      e.preventDefault(); fill(); if (!check()) return toast('Beträge prüfen', 'err');
      const cp = { p: +e.target.p.value, g: +e.target.g.value };
      const base = { d: f.d.value, t: f.t.value.trim(), r: f.r.value, n: f.n.value.trim() || undefined };
      const parts = [];
      for (const e2 of ['p', 'g']) {
        const F = t.f.filter(l => l[0] && m.ent(l[0]) === e2).map(l => [l[0], r2(l[1]), l[2] || '']);
        const O = t.o.filter(l => l[0] && m.ent(l[0]) === e2).map(l => [l[0], r2(l[1]), l[2] || '']);
        if (!F.length && !O.length) continue;
        const sf = r2(F.reduce((s, l) => s + l[1], 0)), so = r2(O.reduce((s, l) => s + l[1], 0));
        if (sf > so) O.push([cp[e2], r2(sf - so), '']); else if (so > sf) F.push([cp[e2], r2(so - sf), '']);
        parts.push({ f: F, o: O });
      }
      const out = parts.map((x, i) => i === 0
        ? { ...t, ...base, f: x.f, o: x.o, items: undefined, docs: docs.length ? docs : undefined }
        : { ...base, id: newId('t'), f: x.f, o: x.o });
      try { await Vt().saveTx(out); dd.close(); d.close(); toast('In ' + out.length + ' Buchungen aufgeteilt'); }
      catch (err) { toast(err.message, 'err'); }
    };
  };
  f.onsubmit = async e => {
    e.preventDefault(); fill();
    if (!check()) return toast('Beträge prüfen', 'err');
    if ([...t.f, ...t.o].some(l => !l[0])) return toast('Bitte alle Konten wählen', 'err');
    if (m.isMixed(t)) return toast('Privat und GmbH dürfen nicht in einer Buchung gemischt werden – bitte Konten anpassen oder aufteilen.', 'err');
    const again = e.submitter?.name === 'again';
    const btns = $$('button[type=submit]', d); btns.forEach(b => b.disabled = true);
    try {
      for (const file of pending) docs.push(await Vt().putFile(file));
      const keepStatus = (legs, old) => legs.map(l => { const o = old?.find(x => x[0] === l[0]); return [l[0], r2(l[1]), o ? o[2] : (l[2] || '')]; });
      const out = { ...t, d: f.d.value, t: f.t.value.trim(), r: f.r.value, n: f.n.value.trim() || undefined, f: keepStatus(t.f, tx?.f), o: keepStatus(t.o, tx?.o), docs: docs.length ? docs : undefined, cc: f.cc.value ? +f.cc.value : undefined };
      if (items.length) out.items = items.map(i => [i.name, i.amt, i.acc]);
      await Vt().saveTx([out]);
      if (items.length) await Vt().saveMeta(meta => { meta.itemMap = meta.itemMap || {}; for (const i of items) if (i.acc) meta.itemMap[itemKey(i.name)] = i.acc; });
      if (qrSerial) { const tot = txAmount(out); await Vt().saveMeta(meta => { meta.qrMap = meta.qrMap || {}; meta.qrMap[qrSerial] = { t: out.t, r: out.r, f: out.f.length === 1 ? out.f[0][0] : null, o: out.o.map(l => [l[0], tot ? l[1] / tot : 1 / out.o.length]) }; }); }
      d.close(); toast('Gespeichert');
      if (again) editTx(null, { f: out.f.map(l => [l[0], 0, '']), r: out.r, d: out.d });
    } catch (err) { toast(err.message, 'err'); btns.forEach(b => b.disabled = false); }
  };
  setTimeout(() => f.amt.focus(), 50);
}
export async function openDoc(x) {
  try {
    const blob = await Vt().getFile(x); const url = URL.createObjectURL(blob);
    const dd = modal(blob.type.startsWith('image/') ? `<img class="docimg" src="${url}" alt="${h(x.name)}">` : `<p>${h(x.name)}</p><p><a href="${url}" download="${h(x.name)}">Herunterladen</a></p>`, { wide: true, onClose: () => URL.revokeObjectURL(url) });
    if (blob.type === 'application/pdf') { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.textContent = 'Im neuen Tab öffnen'; dd.append(a); }
  } catch (e) { toast('Beleg konnte nicht geladen werden: ' + e.message, 'err'); }
}

// ---------- Kontenübersicht ----------
export function konten(view) {
  const m = M();
  const sect = (cls, title, val = a => m.balance(a.id)) => {
    const list = m.accountsOf(cls).map(a => ({ a, b: val(a) })).filter(x => cls !== 4 && cls !== 1 || true);
    const byCat = new Map(); for (const x of list) { const c = m.catMap().get(x.a.cat)?.name || ''; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(x); }
    return `<section class="card"><h2>${title}</h2>${[...byCat].map(([c, xs]) => `<h3>${h(c)}</h3><table class="list">${xs.map(x => `<tr><td><a href="#konto/${x.a.id}">${h(x.a.name)}</a></td><td class="num ${cls === 2 || cls === 3 ? (x.b < 0 ? 'neg' : '') : ''}">${eur(x.b)}</td></tr>`).join('')}</table>`).join('')}</section>`;
  };
  const yr = today().slice(0, 4);
  const ytd = a => { let s = 0; const mm = m.flows().get(a.id); if (mm) for (const [mo, x] of mm) if (mo.startsWith(yr)) s += x; return m.clsOf(a.id) === 1 ? -s : s; };
  const mx = m.mixedTx();
  view.innerHTML = `<div class="row between"><h1>Konten</h1><a class="btn" href="#einstellungen/konten">Konten verwalten</a></div>
  ${mx.length ? `<section class="card"><div class="note"><b>${mx.length} ${mx.length === 1 ? 'Buchung mischt' : 'Buchungen mischen'} Privat und GmbH.</b> <span>Das darf nicht sein: Öffne die Buchung und ändere die Konten oder teile sie in zwei Buchungen auf.</span></div><div id="mixL">${txTable(mx.slice(0, 100))}</div></section>` : ''}
  <div class="grid">${sect(2, 'Geldkonten')}${sect(3, 'Darlehen')}${sect(5, 'Vermögenswerte', a => m.assetValue(a.id))}${m.accountsOf(8).length ? sect(8, 'Eigenkapital', a => -m.balance(a.id)) : ''}${sect(7, 'Projekte (Ausgaben gesamt)')}
  ${sect(4, 'Ausgaben ' + yr, ytd)}${sect(1, 'Einnahmen ' + yr, ytd)}</div>`;
  if (mx.length) bindTxRows($('#mixL'));
}

// ---------- Kontoauszug + Abgleich ----------
const recState = new Map(); // accId -> {ticked:Set, stmt, date}
export function konto(view, [idS]) {
  const m = M(), id = +idS, a = m.acc(id);
  if (!a) { view.innerHTML = '<p>Konto nicht gefunden.</p>'; return; }
  const money = m.isMoney(id), isAsset = m.clsOf(id) === 5;
  const led = m.ledgerRaw(id);
  const bal = m.balance(id);
  let limit = 200;
  const rs = recState.get(id);
  const lastRec = m.meta.recon.filter(r => r.acc === id && r.done).sort((x, y) => x.d < y.d ? -1 : 1).at(-1);
  view.innerHTML = `<p><a href="#konten">← Konten</a></p>
  <div class="row between wrap"><div><h1>${h(a.name)}</h1><p class="muted">${h(m.catMap().get(a.cat)?.name)}${a.iban ? ' · ' + h(a.iban) : ''}${a.inactive ? ' · inaktiv' : ''}</p></div>
    <div class="right"><p class="label">${isAsset ? 'Wert' : 'Saldo'}</p><p class="big ${cls(bal)}">${eur(isAsset ? m.assetValue(id) : bal)}</p>${m.isOwnStake(id) ? '<p class="small muted">automatisch = Nettovermögen der GmbH</p>' : ''}</div></div>
  <div class="row wrap">${money ? `<button id="rec" class="${rs ? 'on' : ''}">${rs ? 'Abgleich läuft' : 'Abgleichen'}</button><a class="btn" href="#import/${id}">Kontoauszug importieren</a>` : ''}
    ${isAsset ? '<button id="val">Wert erfassen</button>' : ''}${money ? '<button id="dup">Doppelte prüfen</button>' : ''}<button id="nb">+ Buchung</button></div>
  <div id="dupBox"></div>
  ${lastRec ? `<p class="small muted">Zuletzt abgeglichen: ${dDE(lastRec.d)} mit ${eur(lastRec.balance)}</p>` : ''}
  <div id="recBox"></div>
  <div class="row wrap small"><label class="check"><input type="checkbox" id="noDoc"> nur Buchungen ohne Beleg</label><label class="check"><input type="checkbox" id="onlyOpen"> nur nicht abgeglichene</label><span class="muted" id="ledInfo"></span></div>
  <div id="led"></div>`;
  const drawRec = () => {
    const st = recState.get(id); const box = $('#recBox');
    if (!st) { box.innerHTML = ''; return; }
    const cleared = r2((a.ob || 0) + led.filter(l => m.legStatus(l.tx, id) === 'R' || st.ticked.has(l.tx.id)).reduce((s, l) => s + l.amt, 0));
    const diff = r2((parseNum(st.stmt) || 0) - cleared);
    box.innerHTML = `<section class="card rec"><div class="g3"><label>Kontoauszug vom<input type="date" id="rd" value="${st.date}"></label><label>Saldo laut Bank<input id="rb" inputmode="decimal" value="${h(st.stmt)}"></label>
      <div><p class="label">Abgeglichen</p><p class="mid">${eur(cleared)}</p></div></div>
      <p>Differenz: <b class="${diff ? 'neg' : 'pos'}">${eur(diff)}</b> ${diff ? '– hake die Buchungen an, die auf dem Auszug stehen.' : '– passt.'}</p>
      <div class="row"><button class="primary" id="rf" ${diff ? 'disabled' : ''}>Abgleich abschließen</button><button id="rx">Abbrechen</button></div></section>`;
    $('#rd').onchange = e => { st.date = e.target.value; };
    $('#rb').onchange = e => { st.stmt = e.target.value; drawRec(); };
    $('#rx').onclick = () => { recState.delete(id); konto(view, [idS]); };
    $('#rf').onclick = async () => {
      const ups = led.filter(l => st.ticked.has(l.tx.id)).map(l => { const t = structuredClone(l.tx); for (const leg of [...t.f, ...t.o]) if (leg[0] === id) leg[2] = 'R'; return t; });
      if (ups.length) await Vt().saveTx(ups);
      await Vt().saveMeta(meta => { meta.recon.push({ id: newId('r'), acc: id, d: st.date, balance: parseNum(st.stmt), done: true }); });
      recState.delete(id); toast('Abgeglichen'); konto(view, [idS]);
    };
  };
  const drawLed = () => {
    const st = recState.get(id);
    const noDoc = $('#noDoc')?.checked, onlyOpen = $('#onlyOpen')?.checked || !!st;
    const all = led.slice().reverse().filter(l => (!onlyOpen || m.legStatus(l.tx, id) !== 'R') && (!noDoc || !l.tx.docs?.length));
    const rows = all.slice(0, limit);
    $('#ledInfo').textContent = `${all.length} Buchungen · ${led.filter(l => l.tx.docs?.length).length} mit Beleg`;
    $('#led').innerHTML = `<table class="tx stack"><thead><tr>${st ? '<th></th>' : ''}<th>Datum</th><th>Text</th><th>Gegenkonto</th><th class="num">Betrag</th><th class="num">Saldo</th><th>Beleg</th><th>Abgleich</th></tr></thead><tbody>${rows.map(l => {
      const other = (l.amt < 0 ? l.tx.o : l.tx.f).filter(x => x[0] !== id).map(x => h(m.accName(x[0]))).join(', ');
      const s = m.legStatus(l.tx, id);
      return `<tr data-id="${h(l.tx.id)}">${st ? `<td><input type="checkbox" data-tick="${h(l.tx.id)}" ${st.ticked.has(l.tx.id) ? 'checked' : ''} aria-label="abhaken"></td>` : ''}<td>${dDE(l.tx.d)}</td><td>${h(l.tx.t)}</td><td>${other}</td><td class="num ${cls(l.amt)}">${eur(l.amt)}</td><td class="num">${eur(l.bal)}</td><td>${l.tx.docs?.length ? `<button class="link" data-doc="${h(l.tx.id)}">ansehen</button>` : '<span class="muted small">–</span>'}</td><td>${recBadge(recOf(m, l.tx, id))}</td></tr>`;
    }).join('')}</tbody></table>${led.length > limit && !st ? '<button id="more">Weitere anzeigen</button>' : ''}`;
    $('#more')?.addEventListener('click', () => { limit += 500; drawLed(); });
  };
  $('#noDoc').onchange = $('#onlyOpen').onchange = () => drawLed();
  $('#led').addEventListener('click', e => { const tid = e.target.dataset.doc; if (tid) { e.stopPropagation(); const t = Vt().tx.get(tid); if (t?.docs?.length) openDoc(t.docs[0]); } }, true);
  $('#led').addEventListener('change', e => { const tid = e.target.dataset.tick; if (!tid) return; const st = recState.get(id); e.target.checked ? st.ticked.add(tid) : st.ticked.delete(tid); drawRec(); });
  bindTxRows($('#led'));
  $('#rec')?.addEventListener('click', () => { if (!recState.get(id)) recState.set(id, { ticked: new Set(), stmt: '', date: today() }); konto(view, [idS]); });
  $('#nb').onclick = () => editTx(null, money ? { f: [[id, 0, '']] } : { o: [[id, 0, '']] });
  $('#dup')?.addEventListener('click', () => {
    const groups = findDuplicates(m, id), box = $('#dupBox');
    box.innerHTML = `<section class="card"><div class="row between"><h2>Mögliche Doppelte (letzte 12 Monate)</h2><button id="dupx">Schließen</button></div>
      ${groups.length ? `<p class="small muted">Je Gruppe: Die Buchung aus dem Bankimport und eigene Buchungen mit gleichem Betrag bzw. gleicher Summe in ±5 Tagen, oder zwei gleiche Buchungen am selben Tag. Antippen öffnet die Buchung, dort kannst du die überzählige löschen.</p>
        ${groups.map(g => `<p class="small"><b>${h(g.why)}</b></p><div class="dupg">${txTable(g.tx, id)}</div>`).join('')}` : '<p>Keine möglichen Doppelten gefunden.</p>'}</section>`;
    $$('.dupg', box).forEach(bindTxRows); $('#dupx').onclick = () => { box.innerHTML = ''; };
  });
  $('#val')?.addEventListener('click', () => {
    const asset = m.meta.assets.find(x => x.acc === id);
    const d = modal(`<h2>Wert erfassen: ${h(a.name)}</h2><form id="vf"><div class="g2"><label>Datum<input type="date" name="d" value="${today()}"></label><label>Wert<input name="v" inputmode="decimal" required></label></div>
      ${asset?.values.length ? `<table class="list">${asset.values.slice().reverse().map(v => `<tr><td>${dDE(v.d)}</td><td class="num">${eur(v.amt)}</td></tr>`).join('')}</table>` : ''}
      <div class="row end"><button class="primary">Speichern</button></div></form>`);
    $('#vf', d).onsubmit = async e => { e.preventDefault(); const v = parseNum(e.target.v.value), dt = e.target.d.value;
      await Vt().saveMeta(meta => { let x = meta.assets.find(y => y.acc === id); if (!x) meta.assets.push(x = { acc: id, values: [] }); x.values.push({ d: dt, amt: v }); x.values.sort((p, q) => p.d < q.d ? -1 : 1); });
      d.close(); toast('Gespeichert'); };
  });
  drawRec(); drawLed();
}
