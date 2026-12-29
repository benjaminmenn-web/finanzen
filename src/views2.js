// Bank-Import, Budgets, Darlehen, Projekte, Daueraufträge, Auswertung, Belege.
import { app } from './app.js';
import { h, $, $$, eur, dDE, monDE, cls, toast, modal, confirmBox, accOptions, pickHtml, bindPick, parseNum, num2, bars, columns, line } from './ui.js';
import { today, ym, r2, txAmount, addMonths } from './model.js';
import { newId } from './vault.js';
import { encryptJSON, decryptJSON } from './crypto.js';
import { loanInfo, genPlan, splitPayment as splitLoan, interestAccOf } from './loans.js';
import { readStatement, propose, toTx, bankKeys, rematch, ledgerIds, cleanPayee, statementEnd, balanceCheck } from './bankimport.js';
import { categorize, readReceipt } from './ai.js';
import { analyzeFile, findMatch, splitFromItems, itemKey } from './receipts.js';
import { classifyItems } from './ai.js';
import { editTx, txTable, bindTxRows, bookRecurring, openDoc, REFS } from './views1.js';

const M = () => app.model, Vt = () => app.vault;

// ---------- Bank-Import ----------
let imp = null; // {acc, rows, file}
// Angefangener Import bleibt auf diesem Gerät erhalten (mit deinem Schlüssel verschlüsselt), bis er übernommen oder verworfen ist
const DRAFT = 'impDraft';
async function saveDraft() {
  try {
    if (!imp) { localStorage.removeItem(DRAFT); return; }
    const data = { ...imp, rows: imp.rows.map(r => ({ ...r, match: r.match?.id || null, matches: r.matches?.map(t => t.id) })) };
    localStorage.setItem(DRAFT, await encryptJSON(Vt().dek, data, DRAFT));
  } catch (e) { console.warn('Import-Entwurf nicht gespeichert', e); }
}
async function loadDraft() {
  try {
    const s = localStorage.getItem(DRAFT); if (!s) return null;
    const d = await decryptJSON(Vt().dek, s, DRAFT);
    const keys = new Set([...Vt().tx.values()].flatMap(t => bankKeys(t)));
    for (const r of d.rows) {
      r.match = r.match ? Vt().tx.get(r.match) || null : null;
      if (r.matches) { const ms = r.matches.map(id => Vt().tx.get(id)); if (ms.some(t => !t)) { r.match = null; r.matches = undefined; } else r.matches = ms; }
      if (r.action === 'match' && !r.match) r.action = 'new';
      if (r.action === 'new' && keys.has(r.key)) { r.action = 'skip'; r.why = 'bereits importiert'; }
    }
    d.known ||= ledgerIds(M(), d.acc, d.rows); // ältere Entwürfe: alles Vorhandene gilt als bekannt
    return d;
  } catch { return null; }
}
export function bankImport(view, [accS]) {
  const m = M();
  const acc = +accS || imp?.acc || m.payAcc(m.scope === 'g' ? 'g' : 'p');
  view.innerHTML = `<div class="row between"><h1>Kontoauszug importieren</h1><span class="small muted" data-raw>v ${__BUILD__}</span></div>
  <section class="card"><p>CSV-Export deiner Bank hochladen (ING: Umsätze → Export → CSV; andere Banken ähnlich). Bereits gebuchte Umsätze werden erkannt und abgehakt, neue Umsätze bekommen einen Kontierungsvorschlag aus deiner Historie und deinen Regeln.</p>
    <div class="g2"><label>Bankkonto${pickHtml(`<select id="ia">${accOptions(m, acc, { filter: a => m.isMoney(a.id) })}</select>`)}</label>
    <label class="btn primary">CSV-Datei wählen<input type="file" id="if" accept=".csv,text/csv,.txt" hidden></label></div></section>
  <div id="ir"></div>`;
  $('#if').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    let text = await file.text(); if (text.includes('�')) text = new TextDecoder('windows-1252').decode(await file.arrayBuffer());
    try {
      const st = readStatement(text);
      let a = +$('#ia').value, ibanHit = false;
      if (st.iban) { const hit = m.meta.accounts.find(x => x.iban && x.iban.replace(/\s/g, '') === st.iban); if (hit) { a = hit.id; $('#ia').value = a; ibanHit = true; } }
      if (!a) return toast('Bitte Bankkonto wählen', 'err');
      if (imp && imp.acc === a && imp.rows.length) { // gleiche Datei (oder neuere) für einen angefangenen Import: Bearbeitung behalten
        const fresh = propose(m, a, st.rows), pool = new Map();
        for (const r of fresh) (pool.get(r.key) || pool.set(r.key, []).get(r.key)).push(r);
        let hit = 0; for (const r of imp.rows) { const f = pool.get(r.key)?.shift(); if (f) { hit++; if (f.bal != null) r.bal = f.bal; } }
        if (hit >= imp.rows.length * 0.6) {
          const add = [...pool.values()].flat();
          imp.rows = [...imp.rows, ...add].map((r, i) => ({ ...r, i })); imp.hdrBal = st.hdrBal ?? imp.hdrBal; imp.stmtBal = null;
          imp.known = [...new Set([...(imp.known || []), ...ledgerIds(m, a, add)])];
          drawImport(); saveDraft(); toast(`Datei mit dem angefangenen Import zusammengeführt – deine Bearbeitung bleibt${add.length ? `, ${add.length} neue Umsätze` : ''}.`); e.target.value = ''; return;
        }
      }
      imp = { acc: a, rows: propose(m, a, st.rows), file: file.name, bank: st.bank, iban: st.iban, ibanHit, hdrBal: st.hdrBal };
      imp.known = ledgerIds(m, a, imp.rows);
      drawImport(); saveDraft();
    } catch (err) { toast(err.message, 'err'); }
  };
  bindPick(view);
  $('#ia').onchange = () => { if (imp) { imp.acc = +$('#ia').value; imp.ibanHit = imp.ibanHit || false; imp.rows = propose(m, imp.acc, imp.rows); drawImport(); saveDraft(); } };
  if (imp) { imp.known ||= ledgerIds(m, imp.acc, imp.rows); if (rematch(m, imp.acc, imp.rows, imp.known)) saveDraft(); drawImport(); } // z. B. nach neu erfasster Buchung
  else loadDraft().then(d => { if (d && !imp && $('#ir')) { imp = d; $('#ia').value = imp.acc; imp.known ||= ledgerIds(m, imp.acc, imp.rows); if (rematch(m, imp.acc, imp.rows, imp.known)) saveDraft(); drawImport(); toast('Angefangener Import wiederhergestellt'); } });
}
// Kontostand-Prüfung: stimmt die App nach dem Übernehmen mit der Bank überein?
function stmtBal() {
  const se = statementEnd(imp.rows, imp.hdrBal);
  return imp.stmtBal != null && se ? { d: se.d, bal: imp.stmtBal, src: 'manual' } : se;
}
function looseHint(l) {
  if (l.kind === 'dup' && l.part) { const t = l.twin[0];
    return `<b>Doppelt:</b> steckt schon in „${h(t.t || '')}“ vom ${dDE(t.d)} (Aufteilung: ${h(M().accName(l.part.acc))} ${eur(l.part.amt)}), die mit der Bank verknüpft ist → <b>diese hier löschen</b>.`; }
  if (l.kind === 'dup' && l.with) {
    const t = l.twin[0];
    return `Zusammen mit „${h(l.with.t || '')}“ (${dDE(l.with.d)}) doppelt zu ${dDE(t.d)} „${h(t.t || '')}“ (mit Bank verknüpft). `
      + (l.richer && l.row ? `Diese beiden sind genauer aufgeteilt → <button type="button" class="link" data-swap2="${l.row.i}" data-from="${h(t.id)}" data-to="${h(l.tx.id)},${h(l.with.id)}">die beiden verknüpfen</button> und dann „${h(t.t || '')}“ löschen.` : `→ <b>diese beiden löschen</b> oder „${h(t.t || '')}“ löschen und die beiden stattdessen abhaken.`);
  }
  if (l.kind === 'dup') {
    const tw = l.twin.map(t => `${dDE(t.d)} „${h(t.t || '')}“`).join(' + ');
    return l.richer && l.row
      ? `Doppelt zu ${tw} (mit Bank verknüpft). Diese hier hat mehr Details (Beleg/Aufteilung) → <button type="button" class="link" data-swap="${l.row.i}" data-from="${h(l.twin[0].id)}" data-to="${h(l.tx.id)}">diese stattdessen verknüpfen</button> und dann die andere löschen.`
      : `<b>Doppelt</b> zu ${tw}, die schon mit der Bank verknüpft ${l.twin.length > 1 ? 'sind' : 'ist'} → <b>diese hier löschen</b>.${l.richer ? ' Achtung: diese hat einen Beleg oder eine Aufteilung – vorher übertragen.' : ''}`;
  }
  if (l.kind === 'row' && l.txs) return `<b>Nicht löschen:</b> zusammen mit ${l.txs.length - 1} weiteren Buchung${l.txs.length > 2 ? 'en' : ''} (${l.txs.map(t => eur(Math.abs(t.f.concat(t.o).filter(z => z[0] === imp.acc).reduce((s, z) => s + z[1], 0)))).join(' + ')}) genau der Bankumsatz ${dDE(l.row.d)} ${h(l.row.payee)} über ${eur(l.row.amt)}, der gerade neu gebucht würde → <button type="button" class="link" data-tickg="${l.row.i}" data-txs="${l.txs.map(t => h(t.id)).join(',')}">stattdessen diese ${l.txs.length} Buchungen abhaken</button>`;
  if (l.kind === 'pend') return 'Noch nicht bei der Bank: Kartenzahlungen kommen oft erst ein paar Tage später an. Kommt wahrscheinlich mit dem nächsten Kontoauszug – <b>nichts tun</b>.';
  if (l.kind === 'row') return `<b>Nicht löschen:</b> passt zum Bankumsatz ${dDE(l.row.d)} ${h(l.row.payee)}, der gerade neu gebucht würde → <button type="button" class="link" data-tick="${l.row.i}" data-tx="${h(l.tx.id)}">stattdessen diese Buchung abhaken</button>`;
  return 'Kein Gegenstück bei der Bank: falsches Datum, Betrag oder Konto? (z. B. Barzahlung, die aufs Bargeldkonto gehört)';
}
function checkHtml(m) {
  const se = stmtBal(); if (!se) return '';
  const c = balanceCheck(m, imp.acc, imp.rows, se);
  if (!c) return `<section class="card balchk"><h2>Kontostand prüfen</h2><p class="small muted">Die Datei enthält keinen Kontostand. Trag ihn aus der Banking-App ein, dann prüft die App vor dem Übernehmen, ob alles passt.</p>
    <form id="sbf" class="row wrap"><label>Kontostand laut Bank am ${dDE(se.d)} (nach dem letzten Umsatz)<input name="b" inputmode="decimal" required placeholder="z. B. 964,00"></label><button class="primary">Prüfen</button></form></section>`;
  const ok = Math.abs(c.diff) < 0.005 || c.okPend;
  const src = c.src === 'csv' ? 'aus der Saldo-Spalte der Datei' : c.src === 'head' ? 'aus dem Kopf der Datei' : 'von dir eingetragen';
  const row = (l, v, cl = '') => `<tr><td>${l}</td><td class="num ${cl}">${eur(v)}</td></tr>`;
  const explains = !ok && c.loose.length && Math.abs(c.diff + c.looseSum) < 0.005;
  return `<section class="card balchk ${ok ? 'ok' : 'bad'}"><div class="row between wrap"><h2>${ok ? '✓ Kontostand stimmt' : 'Kontostand stimmt noch nicht'}</h2><button class="link" type="button" id="sbEdit">Bankstand ändern</button></div>
    <table class="list">${row(`Laut Bank am ${dDE(c.d)} <span class="small muted">(${src})</span>`, c.bank)}
      ${row(`In der App am ${dDE(c.d)} nach dem Übernehmen${c.open ? ` <span class="small muted">(inkl. ${c.open} Umsätze ohne Konto: ${eur(c.openSum)})</span>` : ''}`, c.afterAll)}
      ${row('<b>Differenz</b>', c.diff, ok ? 'pos' : 'neg')}</table>
    ${c.okPend ? `<p class="small">Die Differenz von ${eur(c.diff)} sind genau ${c.pend} Kartenzahlung${c.pend > 1 ? 'en' : ''} aus den letzten Tagen, die bei der Bank noch nicht angekommen ${c.pend > 1 ? 'sind' : 'ist'} (unten aufgelistet). Das ist in Ordnung – ${c.pend > 1 ? 'sie werden' : 'sie wird'} beim nächsten Import abgehakt.${c.open ? '' : ' Beim Übernehmen wird der Abgleich zum ' + dDE(c.d) + ' gespeichert.'}</p>
      <details><summary>Noch nicht bei der Bank (${eur(c.pendSum)})</summary><table class="list loose">${c.loose.filter(l => l.kind === 'pend').map(l => `<tr data-etx="${h(l.tx.id)}" class="click"><td>${dDE(l.tx.d)}</td><td>${h(l.tx.t || '')}</td><td class="num ${cls(l.amt)}">${eur(l.amt)}</td></tr>`).join('')}</table></details>` : ok ? `<p class="small">Nach dem Übernehmen passt das Konto auf den Cent.${c.open ? ' Die Umsätze ohne Konto müssen dafür aber noch gebucht werden.' : ' Beim Übernehmen wird der Abgleich zum ' + dDE(c.d) + ' gespeichert.'}</p>` : `
      <p class="small">Die App hätte ${c.diff > 0 ? eur(c.diff) + ' zu wenig' : eur(-c.diff) + ' zu viel'} auf dem Konto. Mögliche Gründe:</p>
      ${c.loose.length ? `<details${explains ? ' open' : ''}><summary>${c.loose.length} Buchungen in der App (${dDE(c.start)}–${dDE(c.d)}), zu denen es keinen Bankumsatz gibt: ${eur(c.looseSum)}${explains ? ' – <b>erklärt genau die Differenz</b>' : ''}</summary>
        <p class="small muted">Angezeigt wird immer die Buchung, die mit <b>keiner</b> Bankzeile verknüpft ist. Darunter steht, was die App dazu gefunden hat. Antippen öffnet die Buchung zum Bearbeiten oder Löschen.</p>
        <table class="list loose">${c.loose.map(l => `<tr data-etx="${h(l.tx.id)}" class="click"><td>${dDE(l.tx.d)}</td><td>${h(l.tx.t || '')} <span class="small muted">${h(l.tx.f.concat(l.tx.o).filter(x => x[0] !== imp.acc).map(x => m.accName(x[0])).join(', '))}</span>
          <div class="small lhint ${l.kind}">${looseHint(l)}</div></td><td class="num ${cls(l.amt)}">${eur(l.amt)}</td></tr>`).join('')}</table></details>` : ''}
      ${c.skipped.length ? `<p class="small">${c.skipped.length} von dir übersprungene Umsätze (${eur(c.skipped.reduce((s, r) => s + r.amt, 0))}) – sind die wirklich schon gebucht?</p>` : ''}
      <p class="small muted">Außerdem möglich: Buchungen vor dem ${dDE(c.start)}, die nicht stimmen (letzter Abgleich am Konto prüfen).</p>`}</section>`;
}
function drawImport() {
  const m = M(), el = $('#ir'); if (!el) return;
  const rows = imp.rows;
  const n = k => rows.filter(r => r.action === k).length;
  const open = rows.filter(r => r.action === 'new' && !r.contra).length;
  const ia = m.acc(imp.acc);
  // Filter oben: nur die Zeilen zeigen, um die du dich kümmern musst
  const view = imp.view || 'all';
  const vis = r => view === 'all' || (view === 'open' ? r.action === 'new' && !r.contra : view === 'todo' ? r.action === 'new' && !r.done : r.action === view);
  const todo = rows.filter(r => r.action === 'new' && !r.done).length;
  const chips = [['all', 'Alle', rows.length], ['new', 'Neu buchen', n('new')], ['todo', 'Noch nicht bearbeitet', todo], ['open', 'Ohne Konto', open], ['match', 'Schon gebucht', n('match')], ['skip', 'Übersprungen', n('skip')]]
    .map(([k, l, c]) => `<button type="button" data-view="${k}" class="${view === k ? 'on' : ''}">${l} (${c})</button>`).join('');
  const head = `<div class="note"><b>Import auf: ${h(ia?.name || '?')}${m.hasGmbH ? ' · ' + h(m.entName(m.ent(imp.acc))) : ''}</b>
    ${imp.iban && !imp.ibanHit ? ` <span>Die IBAN aus der Datei (${h(imp.iban)}) ist keinem Konto zugeordnet – bitte oben prüfen, ob das richtige Bankkonto gewählt ist.</span> <button type="button" id="saveIban">IBAN bei diesem Konto speichern</button>` : ''}</div>`;
  el.innerHTML = `${head}${checkHtml(m)}<section class="card"><div class="row between wrap"><p><b>${rows.length}</b> Umsätze · ${n('match')} schon gebucht · ${n('new')} neu${open ? ` (<span class="neg">${open} ohne Konto</span>)` : ''} · ${n('skip')} übersprungen${open ? '<br><span class="small muted">Umsätze ohne Konto bleiben offen und können später gebucht werden.</span>' : ''}</p>
    <div class="row"><button id="drop">Import verwerfen</button><button id="rm" title="Nach dem Erfassen von Belegen erneut nach passenden Buchungen suchen">Abgleich aktualisieren</button>${m.meta.settings.aiKey && open ? '<button id="ai">Offene per KI kontieren</button>' : ''}<button class="primary" id="go">Übernehmen</button></div></div>
  <div class="seg impf">${chips}</div>
  <table class="tx stack imp"><thead><tr><th>Datum</th><th>Umsatz</th><th class="num">Betrag</th><th>Aktion</th><th>Konto / Text</th></tr></thead><tbody>${rows.filter(vis).map(r => `
    <tr class="${r.action}${r.action === 'new' && r.done ? ' done' : ''}"><td>${dDE(r.d)}</td><td>${h(r.payee)}<div class="small muted">${h(r.purpose.slice(0, 120))}</div></td><td class="num ${cls(r.amt)}">${eur(r.amt)}</td>
    <td><select data-act="${r.i}"><option value="new"${r.action === 'new' ? ' selected' : ''}>neu buchen</option>${r.match ? `<option value="match"${r.action === 'match' ? ' selected' : ''}>abhaken (${dDE(r.match.d)})</option>` : ''}<option value="skip"${r.action === 'skip' ? ' selected' : ''}>überspringen</option></select>
      ${r.why ? `<div class="small muted">${h(r.why)}</div>` : ''}${r.action === 'new' ? `<label class="small donechk"><input type="checkbox" data-done="${r.i}"${r.done ? ' checked' : ''}> bearbeitet</label>` : ''}</td>
    <td>${r.action === 'match' ? (r.matches || [r.match]).map(t => `<span class="small">${dDE(t.d)} · ${h(t.t)}${r.matches ? ' · ' + eur(t.f.concat(t.o).filter(l => l[0] === imp.acc).reduce((s, l) => s + l[1], 0)) : ''}</span>`).join('<br>') : r.action === 'skip' ? '' : `
      ${pickHtml(`<select data-con="${r.i}">${accOptions(m, r.contra, { filter: a => a.id !== imp.acc && m.sameEnt(a.id, imp.acc) })}</select>`)}${r.split ? '<span class="tag">aufgeteilt</span>' : ''}
      <input data-txt="${r.i}" value="${h(r.text)}" placeholder="Buchungstext">
      <label class="check small"><input type="checkbox" data-rule="${r.i}" ${r.rule ? 'checked' : ''}> als Regel merken</label>
      <button type="button" class="link small" data-book="${r.i}">Mit Beleg / Rechnungsdatum erfassen …</button>`}</td></tr>`).join('')}</tbody></table></section>`;
  $('#saveIban')?.addEventListener('click', async () => {
    await Vt().saveMeta(meta => { const x = meta.accounts.find(y => y.id === imp.acc); if (x) x.iban = imp.iban; });
    imp.ibanHit = true; toast('IBAN gespeichert – künftige Importe wählen das Konto automatisch'); drawImport();
  });
  el.onchange = e => {
    const t = e.target, d = t.dataset;
    if (d.act) { rows[+d.act].action = t.value; drawImport(); }
    if (d.con) { const r = rows[+d.con]; r.contra = +t.value || null; r.split = null;
      const loan = r.contra && r.amt < 0 && m.meta.loans.find(l => l.acc === r.contra && l.kind === 'in');
      if (loan) { const sp = splitLoan(m, loan, Math.abs(r.amt), r.d); if (sp.length > 1) { r.split = sp.map(([a, x]) => [a, x / Math.abs(r.amt)]); drawImport(); } } }
    if (d.txt) rows[+d.txt].text = t.value;
    if (d.rule) rows[+d.rule].rule = t.checked;
    if (d.done) { rows[+d.done].done = t.checked; saveDraft(); drawImport(); return; }
    if (d.act || d.con || d.txt || d.rule) saveDraft();
  };
  $('#rm').onclick = () => { const n = rematch(m, imp.acc, rows, imp.known); saveDraft(); drawImport(); toast(n ? n + ' Umsätze jetzt zugeordnet' : 'Keine weiteren Treffer'); };
  $('#sbf')?.addEventListener('submit', e => { e.preventDefault(); const v = parseNum(e.target.b.value); if (isNaN(v)) return toast('Betrag nicht lesbar', 'err'); imp.stmtBal = v; saveDraft(); drawImport(); });
  el.onclick = e => {
    if (e.target.closest('#sbEdit')) { const v = prompt('Kontostand laut Bank (nach dem letzten Umsatz der Datei):', num2(stmtBal()?.bal ?? 0)); if (v != null) { const x = parseNum(v); if (!isNaN(x)) { imp.stmtBal = x; saveDraft(); drawImport(); } } return; }
    const tk = e.target.closest('[data-tick]');
    if (tk) { const r = imp.rows[+tk.dataset.tick], t = Vt().tx.get(tk.dataset.tx); if (r && t) { Object.assign(r, { action: 'match', match: structuredClone(t), matches: null, why: 'von dir zugeordnet' }); saveDraft(); drawImport(); } return; }
    const tg = e.target.closest('[data-tickg]');
    if (tg) { const r = imp.rows[+tg.dataset.tickg], ts = tg.dataset.txs.split(',').map(id => Vt().tx.get(id)).filter(Boolean); if (r && ts.length > 1) { Object.assign(r, { action: 'match', match: structuredClone(ts[0]), matches: ts.map(t => structuredClone(t)), contra: null, why: 'von dir zugeordnet' }); saveDraft(); drawImport(); } return; }
    const sw = e.target.closest('[data-swap]');
    if (sw) { const r = imp.rows[+sw.dataset.swap], t = Vt().tx.get(sw.dataset.to); if (r && t) { if (r.matches) r.matches = r.matches.map(x => x.id === sw.dataset.from ? structuredClone(t) : x); else r.match = structuredClone(t); saveDraft(); drawImport(); toast('Verknüpfung getauscht – jetzt die andere Buchung löschen.'); } return; }
    const s2 = e.target.closest('[data-swap2]');
    if (s2) { const r = imp.rows[+s2.dataset.swap2], ts = s2.dataset.to.split(',').map(id => Vt().tx.get(id)).filter(Boolean); if (r && ts.length === 2) { Object.assign(r, { match: structuredClone(ts[0]), matches: ts.map(t => structuredClone(t)), why: 'von dir zugeordnet' }); saveDraft(); drawImport(); toast('Verknüpfung getauscht – jetzt die andere Buchung löschen.'); } return; }
    const et = e.target.closest('[data-etx]'); if (et) { const t = Vt().tx.get(et.dataset.etx); if (t) editTx(t); return; }
    const vb = e.target.closest?.('[data-view]'); if (vb) { imp.view = vb.dataset.view; saveDraft(); drawImport(); return; }
    // Buchung zu diesem Umsatz selbst erfassen (Datum = Rechnungsdatum, Beleg anhängen); danach wird automatisch abgeglichen
    const k = e.target.dataset?.book; if (k == null) return;
    const r = rows[+k], a = Math.abs(r.amt), own = [[imp.acc, a, '']], other = [[r.contra || '', a, '']];
    editTx(null, { d: r.d, t: r.text || cleanPayee(r.payee) || r.purpose.slice(0, 40), r: r.ref, f: r.amt < 0 ? own : other, o: r.amt < 0 ? other : own, n: [r.payee, r.purpose].filter(Boolean).join(' · ').slice(0, 300) });
  };
  $('#drop').onclick = async () => {
    if (!(await confirmBox('Diesen Import verwerfen? Bereits übernommene Umsätze bleiben gebucht.', { ok: 'Verwerfen', danger: true }))) return;
    imp = null; saveDraft(); el.innerHTML = '';
  };
  $('#ai')?.addEventListener('click', async e => {
    e.target.disabled = true; e.target.textContent = 'KI arbeitet …';
    try {
      const todo = rows.filter(r => r.action === 'new' && !r.contra);
      const res = await categorize(m.meta.settings, todo, m.activeAccounts().filter(a => !m.isMoney(a.id) && m.sameEnt(a.id, imp.acc)));
      for (const x of res) { const r = todo[x.i]; if (r && m.acc(+x.acc) && m.sameEnt(+x.acc, imp.acc)) { r.contra = +x.acc; r.text = x.text || r.text; r.why = 'KI-Vorschlag'; } }
      drawImport(); saveDraft();
    } catch (err) { toast(err.message, 'err'); e.target.disabled = false; }
  });
  $('#go').onclick = async () => {
    // Übernommen wird, was fertig ist; Umsätze ohne Konto bleiben im Import offen
    const neu = rows.filter(r => r.action === 'new' && r.contra), rest = rows.filter(r => r.action === 'new' && !r.contra);
    if (!neu.length && !rows.some(r => r.action === 'match')) return toast('Noch nichts zu übernehmen: gib Umsätzen ein Konto oder hake gebuchte ab.', 'err');
    const ups = [];
    const byTx = new Map(); // mehrere Bankzeilen können dieselbe Buchung abhaken
    for (const r of rows.filter(r => r.action === 'match')) for (const mt0 of r.matches || [r.match]) { const mt = Vt().tx.get(mt0.id); if (!mt) continue; const t = byTx.get(mt.id) || structuredClone(mt); for (const l of [...t.f, ...t.o]) if (l[0] === imp.acc) l[2] = 'R'; const k = [...new Set([...bankKeys(t), r.key])]; t.bank = k.length === 1 ? k[0] : k; byTx.set(t.id, t); }
    ups.push(...byTx.values());
    for (const r of neu) ups.push(toTx(m, imp.acc, r));
    const chk = balanceCheck(m, imp.acc, rows, stmtBal()); // vor dem Speichern berechnen (Stand der Zeilen)
    await Vt().saveTx(ups);
    if (chk && (Math.abs(chk.diff) < 0.005 || chk.okPend) && !rest.length) await Vt().saveMeta(meta => { meta.recon.push({ id: newId('r'), acc: imp.acc, d: chk.d, balance: chk.bank, done: true }); });
    const newRules = neu.filter(r => r.rule).map(r => ({ id: newId('rule'), q: (r.payee || r.purpose).slice(0, 40), acc: r.contra, text: r.text, sign: Math.sign(r.amt) }));
    if (newRules.length) await Vt().saveMeta(meta => { meta.rules = [...(meta.rules || []), ...newRules]; });
    const mi = await matchInbox();
    toast(`${ups.length} Umsätze übernommen` + (mi ? `, ${mi} Beleg(e) zugeordnet` : '') + (rest.length ? ` · ${rest.length} offen` : ''));
    if (rest.length) { imp.rows = rest.map((r, i) => ({ ...r, i })); saveDraft(); drawImport(); return; }
    const acc = imp.acc; imp = null; saveDraft(); location.hash = '#konto/' + acc;
  };
}

// ---------- Budgets ----------
// Budgets sind Monatsbudgets (wie in MoneyPlan). Jahresansicht: Jahresbudget = Summe der 12 Monatsbudgets,
// „Verfügbar“ = Jahresbudget − Ausgaben im Jahr (entspricht MoneyPlans „Available“).
let bMon = null, bMode = 'monat';
export function budgets(view) {
  const m = M(); bMon = bMon || ym(today());
  const head = `<div class="row between wrap"><h1>Budgets</h1><div class="row"><div class="seg"><button data-mode="monat" class="${bMode === 'monat' ? 'on' : ''}">Monat</button><button data-mode="jahr" class="${bMode === 'jahr' ? 'on' : ''}">Jahr</button></div>
    <button id="pm">‹</button><b>${bMode === 'jahr' ? bMon.slice(0, 4) : monDE(bMon, true)}</b><button id="nm">›</button></div></div>`;
  if (bMode === 'jahr') return budgetYear(view, head);
  const rows = m.budgetRows(bMon);
  const tb = r2(rows.reduce((s, r) => s + r.budget, 0)), ts = r2(rows.reduce((s, r) => s + r.spent, 0));
  const byCat = new Map(); for (const r of rows) { const c = r.cat?.name || ''; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(r); }
  view.innerHTML = `${head}
  <div class="kpis card"><div><p class="label">Budget Monat</p><p class="mid">${eur(tb, true)}</p></div><div><p class="label">Ausgegeben</p><p class="mid ${ts > tb ? 'neg' : ''}">${eur(ts, true)}</p></div><div><p class="label">Verfügbar</p><p class="mid ${cls(tb - ts)}">${eur(tb - ts, true)}</p></div></div>
  <p class="small muted">Beträge sind Monatsbudgets. Klick auf einen Budgetbetrag zum Ändern (gilt ab diesem Monat). „Jahr bis heute“ = Budget seit Januar minus Ausgaben seit Januar.</p>
  ${[...byCat].map(([c, rs]) => `<section class="card"><h2>${h(c)}</h2><table class="tx stack bud"><thead><tr><th>Konto</th><th class="num">Budget</th><th class="num">Ausgegeben</th><th>Verbrauch</th><th class="num">Ø 3 M</th><th class="num">Ø 12 M</th><th class="num">Jahr bis heute</th></tr></thead><tbody>
  ${rs.map(r => { const p = r.budget ? Math.min(150, r.spent / r.budget * 100) : (r.spent ? 150 : 0); return `<tr><td><a href="#konto/${r.acc.id}">${h(r.acc.name)}</a></td><td class="num"><button class="link" data-b="${r.acc.id}">${r.budget ? eur(r.budget) : '—'}</button></td><td class="num">${eur(r.spent)}</td>
    <td><span class="meter"><i class="${p > 100 ? 'neg' : p > 85 ? 'warn' : ''}" style="width:${Math.min(100, p)}%"></i></span></td><td class="num">${eur(r.avg3)}</td><td class="num">${eur(r.avg12)}</td><td class="num ${cls(r.ytdLeft)}">${eur(r.ytdLeft)}</td></tr>`; }).join('')}
  </tbody></table></section>`).join('')}`;
  bindBudget(view, rows);
}
function budgetYear(view, head) {
  const m = M(), y = bMon.slice(0, 4), t = today(), curY = t.slice(0, 4);
  const months = Array.from({ length: 12 }, (_, i) => y + '-' + String(i + 1).padStart(2, '0'));
  const elapsed = y < curY ? 12 : y > curY ? 0 : +t.slice(5, 7) - 1 + (+t.slice(8, 10)) / new Date(+y, +t.slice(5, 7), 0).getDate();
  const rows = [];
  for (const a of m.accountsOf(4)) {
    const bud = months.map(mo => m.budgetFor(a.id, mo)), sp = months.map(mo => m.monthFlow(a.id, mo));
    const B = r2(bud.reduce((s, x) => s + x, 0)), S = r2(sp.reduce((s, x) => s + x, 0));
    if (!B && !S) continue;
    const soll = r2(months.reduce((s, mo, i) => s + bud[i] * Math.max(0, Math.min(1, elapsed - i)), 0));
    const fc = elapsed > 0.5 ? r2(S / elapsed * 12) : null;
    rows.push({ acc: a, cat: m.catMap().get(a.cat), B, S, left: r2(B - S), soll, fc, monthly: m.budgetFor(a.id, y === curY ? ym(t) : months[11]), sp });
  }
  const TB = r2(rows.reduce((s, r) => s + r.B, 0)), TS = r2(rows.reduce((s, r) => s + r.S, 0)), TF = r2(rows.reduce((s, r) => s + (r.fc || 0), 0));
  const byCat = new Map(); for (const r of rows) { const c = r.cat?.name || ''; if (!byCat.has(c)) byCat.set(c, []); byCat.get(c).push(r); }
  view.innerHTML = `${head}
  <div class="kpis card"><div><p class="label">Jahresbudget</p><p class="mid">${eur(TB, true)}</p></div><div><p class="label">Ausgegeben ${y}</p><p class="mid">${eur(TS, true)}</p></div><div><p class="label">Verfügbar im Jahr</p><p class="mid ${cls(TB - TS)}">${eur(TB - TS, true)}</p></div>${y === curY ? `<div><p class="label">Hochrechnung Jahresende</p><p class="mid ${TF > TB ? 'neg' : ''}">${eur(TF, true)}</p></div>` : ''}</div>
  <p class="small muted">Jahresbudget = Summe der Monatsbudgets (normalerweise 12 × Monatsbudget). „Verfügbar“ = Jahresbudget minus Ausgaben im Jahr – wie „Available“ in MoneyPlan. „Soll bis heute“ = anteiliges Budget bis heute; liegt „Ausgegeben“ darüber, bist du über Plan. Klick auf das Monatsbudget zum Ändern.</p>
  ${[...byCat].map(([c, rs]) => `<section class="card"><h2>${h(c)}</h2><table class="tx stack bud"><thead><tr><th>Konto</th><th class="num">Monat</th><th class="num">Jahresbudget</th><th class="num">Soll bis heute</th><th class="num">Ausgegeben</th><th>Verbrauch</th><th class="num">Verfügbar</th>${y === curY ? '<th class="num">Hochrechnung</th>' : ''}</tr></thead><tbody>
  ${rs.map(r => { const p = r.B ? Math.min(150, r.S / r.B * 100) : (r.S ? 150 : 0), over = r.S > r.soll + 0.005; return `<tr><td><a href="#konto/${r.acc.id}">${h(r.acc.name)}</a></td><td class="num"><button class="link" data-b="${r.acc.id}">${r.monthly ? eur(r.monthly) : '—'}</button></td><td class="num">${eur(r.B)}</td><td class="num">${eur(r.soll)}</td><td class="num ${over ? 'neg' : ''}">${eur(r.S)}</td>
    <td><span class="meter"><i class="${p > 100 ? 'neg' : over ? 'warn' : ''}" style="width:${Math.min(100, p)}%"></i></span></td><td class="num ${cls(r.left)}">${eur(r.left)}</td>${y === curY ? `<td class="num ${r.fc > r.B ? 'neg' : ''}">${r.fc != null ? eur(r.fc) : '–'}</td>` : ''}</tr>`; }).join('')}
  </tbody></table></section>`).join('')}`;
  bindBudget(view, rows.map(r => ({ acc: r.acc, budget: r.monthly, avg3: null, avg6: null, avg12: r2(r.S / Math.max(1, elapsed)) })));
}
function bindBudget(view, rows) {
  $('#pm').onclick = () => { bMon = ym(addMonths(bMon + '-01', bMode === 'jahr' ? -12 : -1)); budgets(view); };
  $('#nm').onclick = () => { bMon = ym(addMonths(bMon + '-01', bMode === 'jahr' ? 12 : 1)); budgets(view); };
  view.onclick = e => {
    if (e.target.dataset.mode) { bMode = e.target.dataset.mode; budgets(view); return; }
    const id = +e.target.dataset.b; if (!id) return;
    const r = rows.find(x => x.acc.id === id);
    const fromMon = bMode === 'jahr' ? (bMon.slice(0, 4) === today().slice(0, 4) ? ym(today()) : bMon.slice(0, 4) + '-01') : bMon;
    const d = modal(`<h2>Budget: ${h(r.acc.name)}</h2><form id="bf"><div class="g2"><label>Monatsbudget<input name="v" inputmode="decimal" value="${num2(r.budget)}"></label><label>entspricht im Jahr<input name="y" inputmode="decimal" value="${num2(r.budget * 12)}"></label></div>
      <p class="small muted">Gilt ab ${monDE(fromMon, true)}.${r.avg3 != null ? ` Ø 3 Monate ${eur(r.avg3)} · Ø 6 Monate ${eur(r.avg6)} · Ø 12 Monate ${eur(r.avg12)}` : ` Ø bisher ${eur(r.avg12)} / Monat`}</p><div class="row end"><button class="primary">Speichern</button></div></form>`);
    const f = $('#bf', d);
    f.v.oninput = () => { f.y.value = num2(r2(parseNum(f.v.value) * 12)); };
    f.y.oninput = () => { f.v.value = num2(r2(parseNum(f.y.value) / 12)); };
    f.onsubmit = async ev => {
      ev.preventDefault(); const v = parseNum(f.v.value); const from = fromMon + '-01';
      await Vt().saveMeta(meta => {
        for (const b of meta.budgets) if (b.acc === id && !b.to) b.to = from;
        meta.budgets = meta.budgets.filter(b => !(b.acc === id && b.from >= from));
        meta.budgets.push({ acc: id, amt: v, from, to: null });
      });
      d.close(); toast('Budget gespeichert');
    };
  };
}

// ---------- Darlehen ----------
export function darlehen(view) {
  const m = M();
  const list = m.meta.loans.filter(l => !m.acc(l.acc)?.inactive && m.inScope(l.acc)).map(l => ({ l, i: loanInfo(m, l) }));
  const ins = list.filter(x => x.l.kind === 'in'), outs = list.filter(x => x.l.kind === 'out');
  const sumRest = r2(ins.reduce((s, x) => s + x.i.rest, 0));
  view.innerHTML = `<div class="row between"><h1>Darlehen</h1><button id="nl">+ Darlehen</button></div>
  <div class="kpis card"><div><p class="label">Restschuld gesamt</p><p class="mid">${eur(sumRest, true)}</p></div><div><p class="label">Raten / Monat</p><p class="mid">${eur(ins.filter(x => !x.i.fixedPlan).reduce((s, x) => s + (x.i.payment || 0), 0), true)}</p></div><div><p class="label">davon Zinsen</p><p class="mid">${eur(ins.filter(x => !x.i.fixedPlan).reduce((s, x) => s + (x.i.zinsNow || 0), 0), true)}</p></div></div>
  <div class="grid">${ins.map(card).join('')}</div>
  ${outs.length ? `<h2>Verliehenes Geld</h2><div class="grid">${outs.map(card).join('')}</div>` : ''}
  <p class="small muted">Restschuld = tatsächlicher Kontostand aus deinen Buchungen. Prognosen rechnen mit gleichbleibender Rate ab heute. Monatliche Raten aus Daueraufträgen werden automatisch in Tilgung und Zinsen aufgeteilt.</p>`;
  function card({ l, i }) {
    const fixed = l.fixedUntil ? `<tr><td>Zinsbindung bis</td><td class="num ${i.warn ? 'neg' : ''}">${dDE(l.fixedUntil)} (${i.monthsToFixed} Mon.)</td></tr><tr><td>Restschuld bei Ablauf</td><td class="num"><b>${eur(i.restAtFixed)}</b></td></tr><tr><td>Zinsen bis dahin</td><td class="num">${eur(i.intToFixed)}</td></tr>` : `<tr><td colspan="2"><span class="neg">Zinsbindung fehlt</span> – bitte eintragen</td></tr>`;
    return `<section class="card loan"><div class="row between"><h2><a href="#konto/${l.acc}">${h(l.name)}</a></h2><button class="link" data-edit="${l.id}">Bearbeiten</button></div>
    ${l.bank ? `<p class="muted small">${h(l.bank)}</p>` : ''}
    <p class="big">${eur(i.rest)}</p><p class="label">${l.kind === 'in' ? 'Restschuld' : 'Offen'}</p>
    <table class="list"><tr><td>Sollzins</td><td class="num">${l.rate != null ? num2(l.rate) + ' %' : '—'}</td></tr>
    <tr><td>${i.fixedPlan ? 'Nächste Rate' + (i.nextDate ? ' (' + dDE(i.nextDate) + ')' : '') : 'Rate'}</td><td class="num">${i.payment ? eur(i.payment) : '—'}${i.tilgNow != null && l.rate ? `<div class="small muted">Zins ${eur(i.zinsNow)} · Tilgung ${eur(i.tilgNow)}</div>` : ''}</td></tr>
    ${i.fixedPlan ? `<tr><td>Zinsen bis Ende</td><td class="num">${eur(i.sumInt)}</td></tr>` : ''}
    ${l.kind === 'in' && !i.fixedPlan ? fixed : ''}
    ${i.endDate ? `<tr><td>${i.fixedPlan ? 'Schuldenfrei laut Plan' : 'Schuldenfrei (bei gleicher Rate)'}</td><td class="num">${monDE(i.endDate.slice(0, 7), true)}</td></tr>` : i.never ? '<tr><td colspan="2" class="neg">Rate deckt die Zinsen nicht</td></tr>' : ''}
    ${i.sonderMax ? `<tr><td>Sondertilgung erlaubt / Jahr</td><td class="num">${eur(i.sonderMax)}</td></tr>` : ''}
    ${i.kuendigungAb ? `<tr><td>Kündigungsrecht § 489 BGB ab</td><td class="num">${dDE(i.kuendigungAb)}<div class="small muted">Frist 6 Monate</div></td></tr>` : ''}
    </table>${i.plan.length ? `<details><summary>Tilgungsplan nach Jahren</summary>${planByYear(i.plan, l.fixedUntil)}</details>` : ''}</section>`;
  }
  view.onclick = e => { const id = e.target.dataset.edit; if (id) editLoan(m.meta.loans.find(l => String(l.id) === id)); };
  $('#nl').onclick = () => editLoan(null);
}
function planByYear(plan, fixed) {
  const y = new Map(); for (const r of plan) { const k = r.d.slice(0, 4); const o = y.get(k) || { z: 0, t: 0, rest: 0 }; o.z += r.zins; o.t += r.tilg + r.sonder; o.rest = r.rest; y.set(k, o); }
  return `<table class="list"><tr><th>Jahr</th><th class="num">Zinsen</th><th class="num">Tilgung</th><th class="num">Rest</th></tr>${[...y].map(([k, o]) => `<tr class="${fixed && k === fixed.slice(0, 4) ? 'hl' : ''}"><td>${k}</td><td class="num">${eur(o.z, true)}</td><td class="num">${eur(o.t, true)}</td><td class="num">${eur(o.rest, true)}</td></tr>`).join('')}</table>`;
}
function editLoan(l) {
  const m = M(), isNew = !l;
  l = l || { id: Math.max(0, ...m.meta.loans.map(x => +x.id || 0)) + 1, acc: null, name: '', kind: 'in', rate: null, amount: null, start: today(), fixedUntil: null, payment: null, payDay: null, extraPct: null, bank: '', note: '' };
  const d = modal(`<h2>${isNew ? 'Neues Darlehen' : h(l.name)}</h2><form id="lf">
    <div class="g2"><label>Bezeichnung<input name="name" value="${h(l.name)}" required></label><label>Bank / Gläubiger<input name="bank" value="${h(l.bank)}"></label></div>
    <div class="g2"><label>Art<select name="kind"><option value="in"${l.kind === 'in' ? ' selected' : ''}>aufgenommen (ich schulde)</option><option value="out"${l.kind === 'out' ? ' selected' : ''}>verliehen (mir wird geschuldet)</option></select></label>
    <label>Darlehenskonto<select name="acc">${accOptions(m, l.acc, { filter: a => m.isLoan(a.id), empty: isNew ? '— neues Konto anlegen —' : '— wählen —' })}</select></label></div>
    <div class="g3"><label>Darlehensbetrag<input name="amount" inputmode="decimal" value="${l.amount ? num2(l.amount) : ''}"></label><label>Auszahlung am<input type="date" name="start" value="${l.start || ''}"></label><label>Sollzins % p. a.<input name="rate" inputmode="decimal" value="${l.rate != null ? num2(l.rate) : ''}"></label></div>
    <div class="g3"><label>Monatsrate<input name="payment" inputmode="decimal" value="${l.payment ? num2(l.payment) : ''}" placeholder="aus Buchungen"></label><label>Zinsbindung bis<input type="date" name="fixedUntil" value="${l.fixedUntil || ''}"></label><label>Sondertilgung % / Jahr<input name="extraPct" inputmode="decimal" value="${l.extraPct != null ? num2(l.extraPct) : ''}"></label></div>
    <div class="g2"><label>Tilgungsart<select name="ptype"><option value="ann"${l.plan?.length ? '' : ' selected'}>Monatsrate (Annuität)</option><option value="plan"${l.plan?.length ? ' selected' : ''}>Fester Tilgungsplan (z. B. Verkäuferdarlehen)</option></select></label>
    <label>Zinskonto<select name="intAcc">${accOptions(m, l.intAcc || null, { filter: a => m.isExpense(a.id), empty: '— automatisch —' })}</select></label></div>
    <fieldset id="pf" ${l.plan?.length ? '' : 'hidden'}><legend>Tilgungsplan</legend>
      <div class="g3"><label>Tilgung je Rate<input name="ptilg" inputmode="decimal" value="${l.plan?.[0] ? num2(l.plan[0].tilg) : ''}"></label><label>Erste Rate am<input type="date" name="pfirst" value="${l.plan?.[0]?.d || ''}"></label><label>Anzahl Raten<input name="pcount" inputmode="numeric" value="${l.plan?.length || ''}"></label></div>
      <p class="small muted">Zinsen: Restschuld × Zinssatz für den Zeitraum seit der letzten Rate (erster Zeitraum ab Auszahlung, angefangener Monat zählt voll). Werte kannst du an den Vertrag anpassen.</p>
      <table class="list" id="pt"></table></fieldset>
    <label>Notiz<input name="note" value="${h(l.note || '')}" placeholder="z. B. Forward-Darlehen angefragt"></label>
    <div class="row end"><button type="button" data-close>Abbrechen</button><button class="primary">Speichern</button></div></form>`, { wide: true });
  let plan = structuredClone(l.plan || []);
  const drawPlan = () => { $('#pt', d).innerHTML = plan.length ? `<tr><th>Termin</th><th class="num">Tilgung</th><th class="num">Zinsen</th><th class="num">Rate</th></tr>${plan.map((x, k) => `<tr><td>${dDE(x.d)}</td><td class="num"><input data-pt="${k}" data-k="tilg" inputmode="decimal" value="${num2(x.tilg)}"></td><td class="num"><input data-pt="${k}" data-k="zins" inputmode="decimal" value="${num2(x.zins)}"></td><td class="num">${eur(x.tilg + x.zins)}</td></tr>`).join('')}` : ''; };
  const regen = () => { const f = $('#lf', d), amount = parseNum(f.amount.value) || Math.abs(m.balance(+f.acc.value || 0)), tilg = parseNum(f.ptilg.value), cnt = +f.pcount.value;
    if (f.ptype.value === 'plan' && amount && tilg && cnt && f.pfirst.value && f.start.value) { plan = genPlan({ amount, start: f.start.value, rate: parseNum(f.rate.value) || 0, firstDue: f.pfirst.value, count: cnt, tilg }); drawPlan(); } };
  drawPlan();
  $('#lf', d).addEventListener('change', e => {
    const t = e.target;
    if (t.name === 'ptype') $('#pf', d).hidden = t.value !== 'plan';
    if (['ptype', 'ptilg', 'pfirst', 'pcount', 'amount', 'start', 'rate'].includes(t.name)) regen();
    if (t.dataset.pt) { plan[+t.dataset.pt][t.dataset.k] = parseNum(t.value) || 0; drawPlan(); }
  });
  $('#lf', d).onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    const v = { name: f.name.value.trim(), bank: f.bank.value.trim(), kind: f.kind.value, amount: parseNum(f.amount.value) || null, start: f.start.value || null, rate: f.rate.value ? parseNum(f.rate.value) : null,
      payment: parseNum(f.payment.value) || null, fixedUntil: f.fixedUntil.value || null, extraPct: f.extraPct.value ? parseNum(f.extraPct.value) : null, note: f.note.value.trim(),
      intAcc: +f.intAcc.value || null, plan: f.ptype.value === 'plan' && plan.length ? plan : undefined };
    if (v.intAcc && +f.acc.value && !m.sameEnt(v.intAcc, +f.acc.value)) return toast('Das Zinskonto muss zum selben Bereich gehören wie das Darlehen (Privat oder GmbH).', 'err');
    let acc = +f.acc.value || null;
    await Vt().saveMeta(meta => {
      if (!acc) { const le = M().hasGmbH && M().scope === 'g' ? 'g' : 'p', inLe = c => c.cls === 3 && (c.ent || 'p') === le;
        const cat = meta.cats.find(c => inLe(c) && (v.kind === 'in' ? /aufgenommen|darlehen/i.test(c.name) : /verliehen/i.test(c.name))) || meta.cats.find(inLe) || meta.cats.find(c => c.cls === 3);
        acc = Math.max(...meta.accounts.map(a => a.id)) + 1; meta.accounts.push({ id: acc, cat: cat.id, ent: le, name: v.name, inactive: false, ob: v.kind === 'in' ? -(v.amount || 0) : (v.amount || 0), obDate: v.start, iban: '', bic: '' }); }
      const x = meta.loans.find(y => y.id === l.id);
      if (x) Object.assign(x, v, { acc }); else meta.loans.push({ ...l, ...v, acc });
    });
    d.close(); toast('Gespeichert');
  };
}

// ---------- Projekte ----------
export function projekte(view) {
  const m = M(); const rows = m.projectRows();
  const act = rows.filter(r => !r.p.inactive);
  view.innerHTML = `<div class="row between"><h1>Projekte</h1><button id="np">+ Projekt</button></div>
  <section class="card">${bars(act.map(r => ({ label: r.p.name, value: r.spent, sub: r.funded ? `von ${eur(r.funded, true)} · Rest <span class="${cls(r.left)}">${eur(r.left, true)}</span>` : '' })), { fmt: x => eur(x, true) })}</section>
  <table class="tx stack"><thead><tr><th>Projekt</th><th>Start</th><th class="num">Zugeteilt</th><th class="num">Ausgegeben</th><th class="num">Rest</th></tr></thead><tbody>
  ${rows.map(r => `<tr><td><a href="#projekt/${r.p.id}">${h(r.p.name)}</a>${r.p.inactive ? ' <span class="tag">abgeschlossen</span>' : ''}</td><td>${dDE(r.p.start)}</td><td class="num">${eur(r.funded)}</td><td class="num">${eur(r.spent)}</td><td class="num ${cls(r.left)}">${eur(r.left)}</td></tr>`).join('')}
  </tbody></table>`;
  $('#np').onclick = () => editProject(null);
}
export function projekt(view, [idS]) {
  const m = M(); const r = m.projectRows().find(x => String(x.p.id) === idS); if (!r) { view.innerHTML = 'Nicht gefunden'; return; }
  const p = r.p; const led = m.ledgerRaw(p.acc);
  const byCc = new Map(); for (const l of led) { const k = l.tx.cc || 0; byCc.set(k, r2((byCc.get(k) || 0) + l.amt)); }
  view.innerHTML = `<p><a href="#projekte">← Projekte</a></p><div class="row between"><h1>${h(p.name)}</h1><button id="ep">Bearbeiten</button></div>
  <div class="kpis card"><div><p class="label">Zugeteilt</p><p class="mid">${eur(r.funded, true)}</p></div><div><p class="label">Ausgegeben</p><p class="mid">${eur(r.spent, true)}</p></div><div><p class="label">Rest</p><p class="mid ${cls(r.left)}">${eur(r.left, true)}</p></div></div>
  <div class="grid"><section class="card"><h2>Nach Kostenstelle / Handwerker</h2>${bars([...byCc].map(([k, v]) => ({ label: p.centres.find(c => c.id === k)?.name || 'ohne Zuordnung', value: v })).sort((a, b) => b.value - a.value))}</section>
  <section class="card"><h2>Mittel zugeteilt</h2><table class="list">${p.funds.map(f => `<tr><td>${dDE(f.d)}</td><td class="num">${eur(f.amt)}</td></tr>`).join('') || '<tr><td class="muted">noch keine</td></tr>'}</table>
    <form id="ff" class="row"><input type="date" name="d" value="${today()}"><input name="a" inputmode="decimal" placeholder="Betrag" required><button>Zuteilen</button></form></section></div>
  <h2>Buchungen</h2><div id="pl">${txTable(led.slice().reverse().map(l => l.tx))}</div>`;
  bindTxRows($('#pl'));
  $('#ep').onclick = () => editProject(p);
  $('#ff').onsubmit = async e => { e.preventDefault(); const a = parseNum(e.target.a.value), d = e.target.d.value; await Vt().saveMeta(meta => { meta.projects.find(x => x.id === p.id).funds.push({ d, amt: a }); }); toast('Zugeteilt'); };
}
function editProject(p) {
  const m = M(), isNew = !p;
  p = p || { id: Math.max(0, ...m.meta.projects.map(x => x.id)) + 1, name: '', start: today(), inactive: false, funds: [], centres: [], fundAcc: null };
  const d = modal(`<h2>${isNew ? 'Neues Projekt' : h(p.name)}</h2><form id="pf"><div class="g2"><label>Name<input name="name" value="${h(p.name)}" required></label><label>Start<input type="date" name="start" value="${p.start || ''}"></label></div>
    <label>Finanziert aus<select name="fundAcc">${accOptions(m, p.fundAcc, { filter: a => m.isMoney(a.id), empty: '—' })}</select></label>
    <label>Kostenstellen / Handwerker (eine pro Zeile)<textarea name="cc" rows="4">${h(p.centres.map(c => c.name).join('\n'))}</textarea></label>
    <label class="check"><input type="checkbox" name="inactive" ${p.inactive ? 'checked' : ''}> abgeschlossen</label>
    <div class="row end"><button class="primary">Speichern</button></div></form>`);
  $('#pf', d).onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    const names = f.cc.value.split('\n').map(s => s.trim()).filter(Boolean);
    await Vt().saveMeta(meta => {
      let x = meta.projects.find(y => y.id === p.id);
      if (!x) { const cat = meta.cats.find(c => c.cls === 7); const acc = Math.max(...meta.accounts.map(a => a.id)) + 1; meta.accounts.push({ id: acc, cat: cat.id, name: f.name.value.trim(), inactive: false, ob: 0 }); x = { ...p, acc }; meta.projects.push(x); }
      let maxId = Math.max(0, ...meta.projects.flatMap(q => q.centres.map(c => c.id)));
      x.name = f.name.value.trim(); x.start = f.start.value; x.fundAcc = +f.fundAcc.value || null; x.inactive = f.inactive.checked;
      x.centres = names.map(n => x.centres.find(c => c.name === n) || { id: ++maxId, name: n });
      const a = meta.accounts.find(a => a.id === x.acc); if (a) { a.name = x.name; a.inactive = x.inactive; }
    });
    d.close(); toast('Gespeichert');
  };
}

// ---------- Daueraufträge ----------
export function dauerauftraege(view) {
  const m = M(); const t = today();
  const list = m.meta.recur.filter(r => m.inScope(r.from) || m.inScope(r.to)).sort((a, b) => (a.paused - b.paused) || (a.next || '9') .localeCompare(b.next || '9'));
  const perMonth = r => r.period === 'Monat' ? r.amount / r.every : r.period === 'Jahr' ? r.amount / 12 / r.every : r.period === 'Quartal' ? r.amount / 3 / r.every : r.period === 'Woche' ? r.amount * 52 / 12 / r.every : 0;
  const out = r2(list.filter(r => !r.paused && m.isMoney(r.from) && !m.isMoney(r.to)).reduce((s, r) => s + perMonth(r), 0));
  const inc = r2(list.filter(r => !r.paused && m.isIncome(r.from)).reduce((s, r) => s + perMonth(r), 0));
  const due = m.dueRecurring(t);
  view.innerHTML = `<div class="row between wrap"><h1>Daueraufträge</h1><div class="row">${due.length ? `<button class="primary" id="bd">${due.length} fällige buchen</button>` : ''}<button id="nr">+ Dauerauftrag</button></div></div>
  <div class="kpis card"><div><p class="label">Feste Ausgaben / Monat</p><p class="mid">${eur(out, true)}</p></div><div><p class="label">Feste Einnahmen / Monat</p><p class="mid pos">${eur(inc, true)}</p></div></div>
  <table class="tx stack"><thead><tr><th>Nächste</th><th>Text</th><th>Von → An</th><th>Rhythmus</th><th class="num">Betrag</th><th></th></tr></thead><tbody>
  ${list.map(r => `<tr class="${r.paused ? 'muted' : r.next <= t ? 'due' : ''}"><td>${r.paused ? 'pausiert' : dDE(r.next)}</td><td>${h(r.text)}${r.loan ? ' <span class="tag">Darlehen</span>' : ''}</td><td>${h(m.accName(r.from))} → ${h(m.accName(r.to))}</td><td>${r.every > 1 ? 'alle ' + r.every + ' ' : ''}${h(r.period)}</td><td class="num">${eur(r.amount)}</td>
    <td class="row"><button class="link" data-book="${h(r.id)}" ${r.paused ? 'disabled' : ''}>buchen</button><button class="link" data-edit="${h(r.id)}">bearbeiten</button></td></tr>`).join('')}</tbody></table>`;
  $('#bd')?.addEventListener('click', () => bookRecurring(due));
  $('#nr').onclick = () => editRecur(null);
  view.onclick = async e => {
    const b = e.target.dataset.book, ed = e.target.dataset.edit;
    if (b) { const r = m.meta.recur.find(x => x.id === b); if (r.next <= t) await bookRecurring([r]); else if (await confirmBox(`„${r.text}“ schon jetzt für den ${dDE(r.next)} buchen?`, { ok: 'Buchen' })) await bookOne(r); }
    if (ed) editRecur(m.meta.recur.find(x => x.id === ed));
  };
}
async function bookOne(r) { // vorzeitig buchen (einen Termin)
  const m = M(); const { splitPayment } = await import('./loans.js');
  const loan = r.loan && m.meta.loans.find(l => l.acc === r.to);
  await Vt().saveTx([{ id: newId('t'), d: r.next, t: r.text, r: r.ref, f: [[r.from, r.amount, '']], o: loan ? splitPayment(m, loan, r.amount, r.next) : [[r.to, r.amount, '']], rec: r.id }]);
  await Vt().saveMeta(meta => { const x = meta.recur.find(y => y.id === r.id); x.last = x.next; x.next = m.nextDate(x); });
  toast('Gebucht');
}
function editRecur(r) {
  const m = M(), isNew = !r;
  r = r || { id: newId('r'), from: m.payAcc(m.scope === 'g' ? 'g' : 'p'), to: null, amount: 0, every: 1, period: 'Monat', next: today(), text: '', ref: 'Lastschrift', paused: false, loan: false };
  const d = modal(`<h2>${isNew ? 'Neuer Dauerauftrag' : h(r.text)}</h2><form id="rf">
    <div class="g2"><label>Text<input name="text" value="${h(r.text)}" required></label><label>Betrag<input name="amount" inputmode="decimal" value="${num2(r.amount)}" required></label></div>
    <div class="g2"><label>Von${pickHtml(`<select name="from" required>${accOptions(m, r.from)}</select>`)}</label><label>An${pickHtml(`<select name="to" required>${accOptions(m, r.to)}</select>`)}</label></div>
    <div class="g3"><label>Nächster Termin<input type="date" name="next" value="${r.next || ''}" required></label><label>Alle<input name="every" type="number" min="1" value="${r.every}"></label>
    <label>Rhythmus<select name="period">${['Monat', 'Quartal', 'Jahr', 'Woche', 'Tag'].map(p => `<option${p === r.period ? ' selected' : ''}>${p}</option>`).join('')}</select></label></div>
    <div class="g2"><label>Art<select name="ref">${REFS.map(x => `<option${x === r.ref ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
    <div><label class="check"><input type="checkbox" name="loan" ${r.loan ? 'checked' : ''}> Darlehensrate (Zins/Tilgung aufteilen)</label><label class="check"><input type="checkbox" name="paused" ${r.paused ? 'checked' : ''}> pausiert</label></div></div>
    <div class="row between">${isNew ? '<span></span>' : '<button type="button" class="danger" id="rd">Löschen</button>'}<button class="primary">Speichern</button></div></form>`, { wide: true });
  bindPick(d);
  $('#rf', d).onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if (!m.sameEnt(+f.from.value, +f.to.value)) return toast('Von und An müssen zum selben Bereich gehören (Privat oder GmbH).', 'err');
    const v = { text: f.text.value.trim(), amount: parseNum(f.amount.value), from: +f.from.value, to: +f.to.value, next: f.next.value, every: +f.every.value || 1, period: f.period.value, ref: f.ref.value, loan: f.loan.checked, paused: f.paused.checked };
    await Vt().saveMeta(meta => { const x = meta.recur.find(y => y.id === r.id); if (x) Object.assign(x, v); else meta.recur.push({ ...r, ...v }); });
    d.close(); toast('Gespeichert');
  };
  $('#rd', d)?.addEventListener('click', async () => { if (await confirmBox('Dauerauftrag löschen?', { ok: 'Löschen', danger: true })) { await Vt().saveMeta(meta => { meta.recur = meta.recur.filter(y => y.id !== r.id); }); d.close(); } });
}

// ---------- Auswertung ----------
let aSel = null;
export function auswertung(view) {
  const m = M(); const t = today();
  aSel = aSel || { from: t.slice(0, 4) + '-01', to: ym(t), cls: 4 };
  const ms = m.months(12);
  const sums = ms.map(x => m.monthSummary(x));
  const years = [...new Set([...m.flows().values()].flatMap(mm => [...mm.keys()].map(k => k.slice(0, 4))))].sort().reverse().slice(0, 8);
  const ysum = years.map(y => { let inc = 0, exp = 0; for (let i = 1; i <= 12; i++) { const s = m.monthSummary(y + '-' + String(i).padStart(2, '0')); inc += s.inc; exp += s.exp; } return { y, inc: r2(inc), exp: r2(exp) }; });
  const by = m.spendBy(aSel.cls, aSel.from, aSel.to);
  const byCat = new Map(); for (const x of by) { const k = x.cat?.name || ''; byCat.set(k, r2((byCat.get(k) || 0) + x.sum)); }
  const nws = m.months(60).filter((_, i) => i % 2 === 1).map(mo => ({ l: monDE(mo), v: m.netWorth(mo + '-31').total }));
  view.innerHTML = `<h1>Auswertung</h1>
  <section class="card"><h2>Einnahmen und Ausgaben, letzte 12 Monate</h2>${columns(ms.map(x => monDE(x)), [{ name: 'Einnahmen', cls: 'pos', values: sums.map(s => s.inc) }, { name: 'Ausgaben', cls: 'neg', values: sums.map(s => s.exp) }])}
    <p class="small"><span class="key pos"></span> Einnahmen <span class="key neg"></span> Ausgaben · Ø Saldo ${eur(sums.reduce((s, x) => s + x.net, 0) / 12, true)} / Monat</p></section>
  <section class="card"><div class="row between wrap"><h2>${aSel.cls === 4 ? 'Ausgaben' : 'Einnahmen'} nach Konto</h2>
    <form class="row wrap" id="af"><select name="cls"><option value="4"${aSel.cls === 4 ? ' selected' : ''}>Ausgaben</option><option value="1"${aSel.cls === 1 ? ' selected' : ''}>Einnahmen</option></select>
    <input type="month" name="from" value="${aSel.from}"><input type="month" name="to" value="${aSel.to}"></form></div>
    <p class="mid">${eur(by.reduce((s, x) => s + x.sum, 0), true)}</p>
    <div class="grid"><div><h3>Nach Kategorie</h3>${bars([...byCat].map(([k, v]) => ({ label: k, value: v })).sort((a, b) => b.value - a.value))}</div>
    <div><h3>Nach Konto</h3>${bars(by.slice(0, 25).map(x => ({ label: x.acc.name, value: x.sum })))}</div></div></section>
  <div class="grid"><section class="card"><h2>Jahre im Vergleich</h2><table class="list"><tr><th>Jahr</th><th class="num">Einnahmen</th><th class="num">Ausgaben</th><th class="num">Saldo</th></tr>${ysum.map(y => `<tr><td>${y.y}</td><td class="num">${eur(y.inc, true)}</td><td class="num">${eur(y.exp, true)}</td><td class="num ${cls(y.inc - y.exp)}">${eur(y.inc - y.exp, true)}</td></tr>`).join('')}</table></section>
  <section class="card"><h2>Spenden je Jahr</h2><table class="list">${m.giftsByYear().slice(0, 8).map(([y, v]) => `<tr><td>${y}</td><td class="num">${eur(v)}</td></tr>`).join('')}</table></section></div>
  <section class="card"><h2>Nettovermögen, 5 Jahre</h2>${line(nws)}</section>`;
  $('#af').onchange = e => { const f = e.currentTarget; aSel = { cls: +f.cls.value, from: f.from.value, to: f.to.value }; auswertung(view); };
}

// ---------- Belege: einlesen, auslesen, zuordnen ----------
// Unbekannte Artikel lernen: per KI (falls Schlüssel hinterlegt) in die gelernte Zuordnung übernehmen
export async function classifyUnknownItems(items) {
  const m = M(), s = m.meta.settings; if (!s.aiKey || s.aiItems === false || !items?.length) return;
  const map = m.meta.itemMap || {};
  const names = [...new Set(items.map(i => i.name))].filter(n => !map[itemKey(n)]);
  if (!names.length) return;
  try {
    const res = await classifyItems(s, names, m.accountsOf(4));
    await Vt().saveMeta(meta => { meta.itemMap = meta.itemMap || {}; for (const [n, a] of Object.entries(res)) if (meta.accounts.some(x => x.id === a)) meta.itemMap[itemKey(n)] = a; });
  } catch (e) { console.warn('KI-Zuordnung', e); }
}
// Beleg an Buchung hängen; mit Positionen die Gegenseite (Ausgabenkonten) passend aufteilen
function attach(tx, file, info) {
  const m = M(), t = structuredClone(tx); t.docs = [...(t.docs || []), file];
  if (info?.items?.length) {
    const side = t.f.some(l => m.isMoney(l[0])) ? 'o' : t.o.some(l => m.isMoney(l[0])) ? 'f' : null;
    if (side && side === 'o') {
      const fallback = t.o.find(l => !m.isMoney(l[0]))?.[0] || t.o[0][0];
      const { legs } = splitFromItems(m, info.items, txAmount(t), fallback);
      if (legs.length > 1 || legs[0][0] !== fallback) { t.o = legs; t.n = [t.n, 'Aufteilung aus Beleg'].filter(Boolean).join(' · '); }
      t.items = info.items.map(i => [i.name, i.amt]);
    }
  }
  return t;
}
// Liest Dateien ein (verschlüsselt), erkennt Betrag/Datum/Händler/Positionen und hängt sie an eine eindeutig passende Buchung.
export async function importReceipts(files) {
  const m = M(); let matched = 0; const inbox = [];
  for (const f of files) {
    const info = await analyzeFile(f);
    if (info?.items?.length) await classifyUnknownItems(info.items);
    const stored = await Vt().putFile(f);
    const hit = info && findMatch(m, info);
    if (hit) { await Vt().saveTx([attach(hit, stored, info)]); matched++; }
    else inbox.push({ id: newId('i'), file: stored, ai: info ? { date: info.date, total: info.total, merchant: info.merchant, src: info.source, items: info.items } : null });
  }
  if (inbox.length) await Vt().saveMeta(meta => { meta.inbox = [...(meta.inbox || []), ...inbox]; });
  return { matched, open: inbox.length };
}
// Offene Belege im Eingang erneut zuordnen (z. B. nach einem Kontoauszug-Import)
export async function matchInbox() {
  const m = M(); const inbox = m.meta.inbox || []; const done = [];
  for (const it of inbox) {
    const hit = it.ai && findMatch(m, it.ai);
    if (hit && !done.some(d => d.tx === hit.id)) done.push({ id: it.id, tx: hit.id, file: it.file });
  }
  if (!done.length) return 0;
  await Vt().saveTx(done.map(d => attach(Vt().tx.get(d.tx), d.file, inbox.find(x => x.id === d.id).ai)));
  await Vt().saveMeta(meta => { meta.inbox = (meta.inbox || []).filter(x => !done.some(d => d.id === x.id)); });
  return done.length;
}

// ---------- Belege ----------
export function belege(view) {
  const m = M();
  const withDocs = Vt().sortedTx().filter(t => t.docs?.length && m.txInScope(t)).slice(0, 200);
  const inbox = m.meta.inbox || [];
  view.innerHTML = `<h1>Belege</h1>
  <section class="card"><h2>Eingang</h2><p>Belege hier sammeln (PDF aus Händler-Apps, Fotos von Kassenbons). Am Handy geht es auch direkt aus der Händler-App: <b>Teilen → Finanzen</b>. Die App liest Betrag und Datum aus und hängt den Beleg automatisch an die passende Buchung. Was noch nicht passt, wartet hier – zum Beispiel bis der Kontoauszug importiert ist.</p>
    <label class="btn primary">Belege hinzufügen<input type="file" id="bf" accept="image/*,application/pdf" multiple hidden></label>
    <div id="inb">${inbox.length ? `<table class="tx stack"><thead><tr><th>Beleg</th><th>Erkannt</th><th></th></tr></thead><tbody>${inbox.map((x, i) => `<tr><td><a href="#" data-open="${i}">${h(x.file.name)}</a><div class="small muted">${dDE(x.file.at.slice(0, 10))}</div></td>
      <td>${x.ai && x.ai.total ? `${dDE(x.ai.date)} · ${h(x.ai.merchant || '')} · ${eur(x.ai.total)}` : '<span class="muted">nicht erkannt</span>'}</td>
      <td class="row wrap">${m.meta.settings.aiKey ? `<button class="link" data-ai="${i}">KI lesen</button>` : ''}<button class="link" data-match="${i}">zuordnen</button><button class="link" data-new="${i}">neue Buchung</button><button class="link" data-rm="${i}">×</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Leer.</p>'}</div></section>
  <h2>Buchungen mit Beleg</h2><div id="bl">${txTable(withDocs)}</div>`;
  bindTxRows($('#bl'));
  $('#bf').onchange = async e => {
    const files = [...e.target.files]; if (!files.length) return;
    const r = await importReceipts(files);
    toast(`${files.length} Beleg(e) gespeichert` + (r.matched ? `, ${r.matched} automatisch zugeordnet` : '') + (r.open ? `, ${r.open} im Eingang` : ''));
  };
  view.onclick = async e => {
    const d = e.target.dataset; const it = inbox[+(d.open ?? d.ai ?? d.match ?? d.new ?? d.rm)];
    if (!it) return;
    if (d.open) { e.preventDefault(); openDoc(it.file); }
    if (d.ai) { e.target.textContent = 'liest …'; try { const ai = await readReceipt(m.meta.settings, await Vt().getFile(it.file), m.accountsOf(4)); await Vt().saveMeta(meta => { meta.inbox.find(x => x.id === it.id).ai = ai; }); } catch (err) { toast(err.message, 'err'); e.target.textContent = 'KI lesen'; } }
    if (d.rm) { if (await confirmBox('Beleg löschen?', { ok: 'Löschen', danger: true })) { await Vt().delFile(it.file).catch(() => {}); await Vt().saveMeta(meta => { meta.inbox = meta.inbox.filter(x => x.id !== it.id); }); } }
    if (d.new) {
      const preset = { docs: [it.file], items: it.ai?.items?.map(i => [i.name, i.amt]) };
      if (it.ai) { preset.d = it.ai.date || today(); preset.t = it.ai.merchant || ''; const tot = it.ai.total || 0; preset.f = [[m.payAcc(), tot, '']]; preset.o = (it.ai.split || []).filter(s => m.acc(+s.acc)).map(s => [+s.acc, r2(s.amount), '']); if (!preset.o.length) preset.o = [['', tot, '']]; }
      await Vt().saveMeta(meta => { meta.inbox = meta.inbox.filter(x => x.id !== it.id); });
      editTx(null, preset);
    }
    if (d.match) {
      const amt = it.ai?.total, dt = it.ai?.date;
      const cands = Vt().sortedTx().filter(t => (!amt || Math.abs(txAmount(t) - amt) < 0.01) && (!dt || Math.abs(Date.parse(t.d) - Date.parse(dt)) < 10 * 864e5)).slice(0, 30);
      const dd = modal(`<h2>Beleg zuordnen</h2><p class="muted">${amt ? 'Passend zu ' + eur(amt) + (dt ? ' um den ' + dDE(dt) : '') : 'Neueste Buchungen'} – auf eine Buchung klicken.</p>${txTable(cands.length ? cands : Vt().sortedTx().slice(0, 30))}`, { wide: true });
      dd.addEventListener('click', async ev => {
        const tr = ev.target.closest('tr[data-id]'); if (!tr) return;
        await Vt().saveTx([attach(Vt().tx.get(tr.dataset.id), it.file, it.ai)]); await Vt().saveMeta(meta => { meta.inbox = meta.inbox.filter(x => x.id !== it.id); });
        dd.close(); toast('Zugeordnet');
      });
    }
  };
}
