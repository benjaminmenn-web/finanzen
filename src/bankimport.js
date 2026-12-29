// Kontoauszug-Import (CSV) mit automatischer Kontierung.
// Erkennt ING-CSV und gängige deutsche Bank-CSVs (Sparkasse, Volksbank, DKB, comdirect …) über die Spaltennamen.
import { norm, addDays, r2 } from './model.js';
import { newId } from './vault.js';

export function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const lines = text.split(/\r?\n/);
  const sep = (lines.slice(0, 30).join('\n').match(/;/g) || []).length > (lines.slice(0, 30).join('\n').match(/,/g) || []).length / 2 ? ';' : ',';
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.map(r => r.map(s => s.trim()));
}

const COLS = {
  date: /^(buchung|buchungstag|buchungsdatum|datum|date)$/i,
  valuta: /^(valuta|wertstellung|wertstellungsdatum|valutadatum)$/i,
  payee: /^(auftraggeber\/empfänger|auftraggeber \/ empfänger|beguenstigter\/zahlungspflichtiger|begünstigter\/zahlungspflichtiger|name zahlungsbeteiligter|zahlungsempfänger\*in|empfänger|auftraggeber|name|gegenkonto name)$/i,
  purpose: /^(verwendungszweck|buchungsdetails|vorgang\/verwendungszweck|beschreibung|text)$/i,
  type: /^(buchungstext|umsatzart|vorgang|transaktionstyp)$/i,
  amount: /^(betrag|betrag \(€\)|betrag \(eur\)|umsatz|amount)$/i,
  credit: /^(haben|eingang|gutschrift)$/i,
  debit: /^(soll|ausgang|belastung)$/i,
  bal: /^(saldo|saldo nach buchung|kontostand|kontostand nach buchung|saldo \(eur\))$/i
};
export function parseAmount(s) {
  if (s == null || s === '') return 0;
  s = String(s).replace(/[€\sEUR]/g, '');
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  return Number(s) || 0;
}
export function parseDate(s) {
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0].slice(0, 10);
  return null;
}

// Liefert {bank, iban, rows:[{d, payee, purpose, type, amt}]}
export function readStatement(text) {
  const rows = parseCSV(text);
  let h = -1, map = null;
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const m = {}; rows[i].forEach((c, j) => { for (const [k, re] of Object.entries(COLS)) if (m[k] == null && re.test(c.replace(/"/g, ''))) m[k] = j; });
    if (m.date != null && (m.amount != null || m.credit != null)) { h = i; map = m; break; }
    if (m.date == null) delete m.bal;
  }
  if (h < 0) throw new Error('Spalten nicht erkannt. Benötigt werden mindestens Datum und Betrag.');
  const isIban = v => /^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test((v || '').replace(/[\s"]/g, ''));
  let iban = ''; for (const r of rows.slice(0, h)) { const j = r.findIndex(c => /^(iban|konto|kontonummer|iban kontoinhaber)\b/i.test(c.replace(/[":]/g, '').trim())); if (j >= 0 && isIban(r[j + 1])) iban = r[j + 1].replace(/[\s"]/g, ''); }
  // Volksbank, Sparkasse u. a.: eigene IBAN steht als Spalte in jeder Zeile (z. B. „IBAN Auftragskonto“, „Auftragskonto“)
  if (!iban) { const j = rows[h].findIndex(c => /^(iban auftragskonto|auftragskonto|iban kontoinhaber|kontonummer\/iban|eigene iban)$/i.test(c.replace(/"/g, '').trim())); const v = j >= 0 && rows[h + 1]?.[j]; if (isIban(v)) iban = v.replace(/[\s"]/g, ''); }
  const bank = /\bing\b|ing-diba/i.test(rows.slice(0, h).flat().join(' ')) ? 'ING' : /volksbank|raiffeisen|\bvr\b/i.test(rows.slice(0, h + 2).flat().join(' ')) ? 'Volksbank' : 'CSV';
  const out = [];
  for (const r of rows.slice(h + 1)) {
    if (r.length < 3) continue;
    const d = parseDate(r[map.date] || ''); if (!d) continue;
    let amt = map.amount != null ? parseAmount(r[map.amount]) : parseAmount(r[map.credit]) - Math.abs(parseAmount(r[map.debit]));
    if (!amt) continue;
    const bal = map.bal != null && String(r[map.bal] ?? '').trim() !== '' ? r2(parseAmount(r[map.bal])) : null;
    out.push({ d, payee: r[map.payee] || '', purpose: r[map.purpose] || '', type: r[map.type] || '', amt: r2(amt), ...(bal != null ? { bal } : {}) });
  }
  // ING u. a.: aktueller Kontostand steht oben im Kopf („Saldo;7.291,35;EUR“)
  let hdrBal = null; for (const r of rows.slice(0, h)) if (/^(saldo|kontostand|aktueller kontostand)$/i.test((r[0] || '').replace(/[":]/g, '').trim()) && r[1]) hdrBal = r2(parseAmount(r[1]));
  return { bank, iban, rows: out, hdrBal };
}

export function refFromType(type, amt) {
  const t = (type || '').toLowerCase();
  if (/lastschrift/.test(t)) return amt < 0 ? 'Lastschrift' : 'Eingang';
  if (/karte|visa|mastercard|girocard|ec-/.test(t)) return 'Karte';
  if (/bargeld|geldautomat|auszahlung/.test(t)) return 'Abbuchung';
  if (/gehalt|lohn|rente|kindergeld/.test(t)) return 'Eingang';
  if (/dauerauftrag|überweisung|ueberweisung|umbuchung/.test(t)) return amt < 0 ? 'Abbuchung' : 'Eingang';
  return amt < 0 ? 'Abbuchung' : 'Eingang';
}

// Vorschläge: 1) schon gebucht? (gleicher Betrag ±5 Tage, bei Karten auch zum Kaufdatum; Buchung noch keiner Bankzeile zugeordnet)
//             2) eigene Regeln  3) gleicher Text aus der Historie  4) offen
export function propose(model, accId, stmtRows) {
  const ledger = model.ledgerRaw(accId);
  const used = new Set();
  const rules = model.meta.rules || [];
  const near = new Set();
  // Abgleichbar ist jede Buchung, die noch keiner Bankzeile zugeordnet ist – auch von Hand oder in MoneyPlan als abgeglichen markierte
  const open = l => !used.has(l.tx.id) && !bankKeys(l.tx).length;
  const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
  const dist = (l, s) => Math.min(days(l.tx.d, s.d), s.cd ? days(l.tx.d, s.cd) : 99); // Buchungs- oder Kaufdatum (Karte)
  const out = stmtRows.map((s, i) => one({ ...s, cd: cardDate(s) }, i));
  // Eine selbst erfasste Buchung für zwei Bankzeilen desselben Empfängers (z. B. Kartenzahlung + Auslandsentgelt, zwei Verträge)
  const rest = out.filter(p => p.action === 'new');
  for (let a = 0; a < rest.length; a++) for (let b = a + 1; b < rest.length; b++) {
    const x = rest[a], y = rest[b];
    if (x.action !== 'new' || y.action !== 'new' || Math.sign(x.amt) !== Math.sign(y.amt) || !x.payee || norm(x.payee) !== norm(y.payee) || days(x.d, y.d) > 3) continue;
    const sum = r2(x.amt + y.amt);
    const l = ledger.filter(l => open(l) && Math.abs(l.amt - sum) < 0.005 && Math.min(dist(l, x), dist(l, y)) <= 5).sort((u, v) => dist(u, x) - dist(v, x))[0];
    if (!l) continue;
    used.add(l.tx.id);
    for (const p of [x, y]) { p.match = l.tx; p.action = 'match'; p.why = 'schon gebucht (zusammen ' + String(Math.abs(sum)).replace('.', ',') + ' €)'; }
  }
  // Eine Bankzeile, die du als zwei Buchungen erfasst hast (z. B. Einkauf mit Bargeldauszahlung: Food + Cash)
  for (const p of out) {
    if (p.action !== 'new') continue;
    const c = ledger.filter(l => open(l) && Math.sign(l.amt) === Math.sign(p.amt) && Math.abs(l.amt) < Math.abs(p.amt) && dist(l, p) <= 5);
    let best = null;
    for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) {
      if (Math.abs(r2(c[a].amt + c[b].amt) - p.amt) >= 0.005) continue;
      const sc = dist(c[a], p) + dist(c[b], p) + days(c[a].tx.d, c[b].tx.d) / 2; if (!best || sc < best.sc) best = { sc, l: [c[a], c[b]] }; // am selben Tag erfasste Paare bevorzugen
    }
    if (!best) continue;
    for (const l of best.l) used.add(l.tx.id);
    p.action = 'match'; p.match = best.l[0].tx; p.matches = best.l.map(l => l.tx);
    p.why = 'schon gebucht in 2 Buchungen (' + best.l.map(l => String(Math.abs(l.amt).toFixed(2)).replace('.', ',')).join(' + ') + ')';
  }
  // Kein Treffer in ±5 Tagen: gleicher Betrag bis 60 Tage entfernt, noch nicht abgeglichen → als „abhaken“ anbieten (nicht automatisch)
  for (const p of out) {
    if (p.action !== 'new') continue;
    const c = ledger.filter(l => open(l) && !near.has(l.tx.id) && Math.abs(l.amt - p.amt) < 0.005 && dist(l, p) <= 60).sort((u, v) => dist(u, p) - dist(v, p))[0];
    if (c) { p.match = c.tx; near.add(c.tx.id); p.why = 'gleicher Betrag schon gebucht am ' + c.tx.d.split('-').reverse().join('.') + ' – falls dieselbe: „abhaken“ wählen' + (p.why ? ' · ' + p.why : ''); }
  }
  return out;
  function one(s, i) {
    const key = s.d + '|' + s.amt + '|' + s.payee + '|' + s.purpose;
    const p = { ...s, i, key, action: 'new', contra: null, text: '', ref: refFromType(s.type, s.amt), match: null, why: '' };
    // 1) passende vorhandene Buchung
    const cand = ledger.filter(l => open(l) && Math.abs(l.amt - s.amt) < 0.005 && dist(l, s) <= 5);
    if (cand.length) {
      cand.sort((a, b) => dist(a, s) - dist(b, s));
      p.match = cand[0].tx; used.add(p.match.id); p.action = 'match'; p.why = 'schon gebucht';
      return p;
    }
    const already = ledger.find(l => bankKeys(l.tx).includes(key));
    if (already) { p.action = 'skip'; p.why = 'bereits importiert'; return p; }
    const hay = s.payee + ' ' + s.purpose;
    const nh = norm(hay);
    const same = id => model.acc(id) && model.sameEnt(id, accId) && !model.acc(id).inactive;
    const rule = rules.find(r => r.q && nh.includes(norm(r.q)) && (!r.sign || Math.sign(s.amt) === r.sign) && same(r.acc) && (!r.split || r.split.every(([a]) => same(a))));
    if (rule) { p.contra = rule.acc; p.text = rule.text || cleanPayee(s.payee) || s.purpose.slice(0, 40); p.why = 'Regel „' + rule.q + '“'; if (rule.split) p.split = rule.split; return p; }
    const e = model.matchBankText(hay);
    if (e) {
      const t = e.last; const legs = s.amt < 0 ? t.o : t.f;
      const other = legs.filter(l => l[0] !== accId && same(l[0]));
      if (other.length === 1) { p.contra = other[0][0]; p.text = t.t; p.ref = t.r || p.ref; p.why = 'wie „' + t.t + '“'; return p; }
      if (other.length > 1) { const tot = other.reduce((a, l) => a + l[1], 0); p.split = other.map(l => [l[0], l[1] / tot]); p.contra = other[0][0]; p.text = t.t; p.why = 'Aufteilung wie „' + t.t + '“'; return p; }
    }
    p.text = cleanPayee(s.payee) || s.purpose.slice(0, 40);
    return p;
  }
}
// Abgleich aktualisieren (z. B. nachdem Belege mit Rechnungsdatum erfasst wurden): offene Zeilen neu prüfen,
// Entscheidungen bei abgehakten/übersprungenen Zeilen bleiben. Buchungen, die es beim Import noch nicht gab (known),
// werden bei gleichem Betrag bis 60 Tage Abstand direkt abgehakt – sie wurden ja gerade für diesen Umsatz erfasst.
export function rematch(model, accId, rows, known = []) {
  // „bereits importiert“, aber die Buchung wurde inzwischen gelöscht → Zeile wieder offen
  const keys = new Set(model.ledgerRaw(accId).flatMap(l => bankKeys(l.tx)));
  for (const r of rows) if (r.action === 'skip' && r.why === 'bereits importiert' && !keys.has(r.key)) { r.action = 'new'; r.why = ''; }
  // abgehakte Zeilen: zugeordnete Buchung inzwischen gelöscht → Zeile neu zuordnen; sonst den aktuellen Stand der Buchung übernehmen
  let changed = 0;
  for (const r of rows) {
    if (!r.match) continue;
    const cur = (r.matches || [r.match]).map(t => model.v.tx.get(t.id));
    if (cur.some(t => !t)) { if (r.action === 'match') { r.action = 'new'; r.why = ''; changed++; } r.match = null; r.matches = null; continue; }
    if (r.matches) r.matches = cur; r.match = cur[0];
  }
  const fresh = propose(model, accId, rows.map(r => ({ d: r.d, payee: r.payee, purpose: r.purpose, type: r.type, amt: r.amt })));
  const taken = new Set(rows.filter(r => r.action === 'match' && r.match).flatMap(r => (r.matches || [r.match]).map(t => t.id))), kn = new Set(known);
  let n = 0;
  rows.forEach((r, i) => {
    if (r.action !== 'new') return;
    const f = fresh[i]; if (!f.match || (f.matches || [f.match]).some(t => taken.has(t.id))) return;
    if (f.action === 'match' || !kn.has(f.match.id)) { r.action = 'match'; r.match = f.match; r.matches = f.matches; r.why = f.action === 'match' ? f.why : 'neu erfasst am ' + f.match.d.split('-').reverse().join('.'); (f.matches || [f.match]).forEach(t => taken.add(t.id)); n++; }
    else if (!r.match) { r.match = f.match; r.why = f.why; }
  });
  return n + changed;
}
export function ledgerIds(model, accId, rows) { // Buchungen, die es beim Import schon gab (nur der relevante Zeitraum)
  const ds = rows.map(r => r.d).sort(), from = addDays(ds[0] || '2000-01-01', -70), to = addDays(ds.at(-1) || '2100-01-01', 70);
  return model.ledgerRaw(accId).filter(l => l.tx.d >= from && l.tx.d <= to).map(l => l.tx.id);
}
// Bankschlüssel einer Buchung (eine Buchung kann mehrere Bankzeilen abdecken)
export const bankKeys = t => !t.bank ? [] : Array.isArray(t.bank) ? t.bank : [t.bank];
// Kaufdatum aus Kartenumsätzen („… KAUFUMSATZ 07.12 …“), Jahr passend zum Buchungsdatum
export function cardDate(s) {
  const m = ((s.purpose || '') + ' ' + (s.payee || '')).match(/(?:KAUFUMSATZ|GUTSCHRIFTSBELEG|BARGELDAUSZAHLUNG|AUSZAHLUNG)\s+(\d{2})\.(\d{2})\b/i);
  if (!m || !s.d) return null;
  let y = +s.d.slice(0, 4); if (+m[2] > +s.d.slice(5, 7)) y--;
  return `${y}-${m[2]}-${m[1]}`;
}
export function cleanPayee(s) { return (s || '').replace(/\b(gmbh|ag|kg|se|e\.?v\.?|sagt danke|co\.?)\b/gi, '').replace(/\s+/g, ' ').trim().slice(0, 40); }

// Aus einer bestätigten Vorschlagszeile eine Buchung machen
export function toTx(model, accId, p) {
  const amt = Math.abs(p.amt);
  let contra = [[p.contra, amt, '']];
  if (p.split) { contra = p.split.map(([a, share]) => [a, r2(amt * share), '']); const diff = r2(amt - contra.reduce((s, l) => s + l[1], 0)); contra[0][1] = r2(contra[0][1] + diff); }
  const own = [[accId, amt, 'R']];
  return { id: newId('t'), d: p.d, t: p.text, r: p.ref, f: p.amt < 0 ? own : contra, o: p.amt < 0 ? contra : own, bank: p.key, n: [p.payee, p.purpose].filter(Boolean).join(' · ').slice(0, 300) };
}

// Kontostand laut Bank nach dem letzten Umsatz der Datei: aus der Saldo-Spalte (letzte Buchung am letzten Tag), sonst aus dem Dateikopf
export function statementEnd(rows, hdrBal = null) {
  if (!rows.length) return null;
  const D = rows.reduce((a, r) => r.d > a ? r.d : a, rows[0].d), last = rows.filter(r => r.d === D && r.bal != null);
  if (last.length) { // die letzte Zeile des Tages: deren Saldo ist nicht Ausgangspunkt einer anderen Zeile
    const end = last.find(c => !last.some(x => x !== c && r2(x.bal - x.amt) === c.bal)) || last[0];
    return { d: D, bal: end.bal, src: 'csv' };
  }
  return hdrBal != null ? { d: D, bal: hdrBal, src: 'head' } : { d: D, bal: null };
}
// Was nach dem Übernehmen in der App steht, verglichen mit der Bank – und was eine Differenz erklären könnte
export function balanceCheck(model, accId, rows, stmtBal) {
  if (!rows.length || stmtBal?.bal == null) return null;
  const D = stmtBal.d, start = rows.reduce((a, r) => r.d < a ? r.d : a, D);
  const sum = xs => r2(xs.reduce((s, r) => s + r.amt, 0));
  const ready = rows.filter(r => r.action === 'new' && r.contra), open = rows.filter(r => r.action === 'new' && !r.contra);
  const skipped = rows.filter(r => r.action === 'skip' && r.why !== 'bereits importiert');
  const nowBal = model.balance(accId, D), after = r2(nowBal + sum(ready)), afterAll = r2(after + sum(open));
  const used = new Set(rows.filter(r => r.action === 'match').flatMap(r => (r.matches || [r.match]).map(t => t?.id)));
  const led = model.ledgerRaw(accId), dd = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
  const linked = l => bankKeys(l.tx).length || used.has(l.tx.id);
  const rowOf = id => rows.find(r => r.action === 'match' && (r.matches || [r.match]).some(t => t?.id === id));
  const extra = t => (t.docs?.length ? 1 : 0) + ((t.items || []).length ? 1 : 0); // Beleg / Positionen
  const legs = t => [...t.f, ...t.o].filter(l => l[0] !== accId).length;      // Gegenkonten (Aufteilung)
  const richer = (t, tw) => extra(t) > Math.max(...tw.map(extra)) || legs(t) > tw.reduce((s, o) => s + legs(o), 0);
  // Bankzeilen, die gerade neu gebucht würden, aber zu mehreren offenen Buchungen zusammen passen (z. B. Amazon 131,31 = 24,99 + 36,09 + 70,23)
  const looseAll = led.filter(l => l.tx.d >= start && l.tx.d <= D && !linked(l));
  const group = new Map();
  for (const r of rows.filter(z => z.action === 'new')) {
    const c = looseAll.filter(l => !group.has(l.tx.id) && Math.sign(l.amt) === Math.sign(r.amt) && dd(l.tx.d, r.d) <= 7).slice(0, 14);
    let hit = null;
    const pick = (i, acc, s) => { if (hit) return; if (acc.length >= 2 && Math.abs(s - r.amt) < 0.005) { hit = acc.slice(); return; } if (acc.length === 4) return;
      for (let k = i; k < c.length; k++) { acc.push(c[k]); pick(k + 1, acc, r2(s + c[k].amt)); acc.pop(); } };
    pick(0, [], 0);
    if (hit) for (const l of hit) group.set(l.tx.id, { row: r, txs: hit.map(z => z.tx) });
  }
  const looseL = looseAll;
  const loose = looseL.map(l => {
    const x = { tx: l.tx, amt: l.amt };
    if (group.has(l.tx.id)) { const g = group.get(l.tx.id); return Object.assign(x, { kind: 'row', row: g.row, txs: g.txs }); }
    // 1) gleiche Buchung gibt es schon – und die ist mit der Bank verknüpft → diese hier ist doppelt
    const near = led.filter(o => o.tx.id !== l.tx.id && linked(o) && dd(o.tx.d, l.tx.d) <= 5);
    let twin = near.filter(o => o.amt === l.amt).map(o => [o]);
    if (!twin.length) for (let i = 0; i < near.length && !twin.length; i++) for (let j = i + 1; j < near.length; j++) // oder zwei verknüpfte Buchungen ergeben zusammen den Betrag
      if (near[i].tx.d === near[j].tx.d && r2(near[i].amt + near[j].amt) === l.amt) { twin = [[near[i], near[j]]]; break; }
    if (!twin.length) for (const o of looseL) { // zusammen mit einer zweiten offenen Buchung ergibt sie eine verknüpfte (z. B. Bargeld 50 + Einkauf 12,67 = Kartenumsatz 62,67)
      if (o === l || o.tx.d !== l.tx.d) continue;
      const t = near.find(n => n.amt === r2(l.amt + o.amt)); if (t) { Object.assign(x, { kind: 'dup', twin: [t.tx], with: o.tx, row: rowOf(t.tx.id), richer: richer(l.tx, [t.tx]) || richer(o.tx, [t.tx]) || legs(l.tx) + legs(o.tx) > legs(t.tx) }); return x; }
    }
    if (twin.length) { const tw = twin[0]; Object.assign(x, { kind: 'dup', twin: tw.map(o => o.tx), row: tw.length === 1 ? rowOf(tw[0].tx.id) : null, richer: richer(l.tx, tw.map(o => o.tx)) }); return x; }
    // steckt schon als Teil einer verknüpften Aufteilung drin (z. B. Bargeld 60 in „REWE 78,58: Food 18,58 · Cash Home 60“)
    const own = [...l.tx.f, ...l.tx.o].filter(z => z[0] !== accId);
    if (own.length === 1) {
      const [ca, cv] = own[0], part = near.find(o => legs(o.tx) > 1 && [...o.tx.f, ...o.tx.o].some(z => z[0] === ca && Math.abs(z[1] - cv) < 0.005) && Math.sign(o.amt) === Math.sign(l.amt));
      if (part) return Object.assign(x, { kind: 'dup', twin: [part.tx], part: { acc: ca, amt: cv }, row: null, richer: false });
    }
    // 2) ein Bankumsatz mit gleichem Betrag würde gerade neu gebucht → lieber diese Buchung abhaken statt neu buchen
    const r = rows.find(z => z.action === 'new' && z.amt === l.amt && dd(z.d, l.tx.d) <= 7);
    if (r) return Object.assign(x, { kind: 'row', row: r });
    // 3) aus den letzten Tagen vor Auszugsende: Kartenzahlungen kommen oft erst ein paar Tage später bei der Bank an
    if (dd(l.tx.d, D) <= 6) return Object.assign(x, { kind: 'pend' });
    return Object.assign(x, { kind: 'none' });
  });
  const pend = loose.filter(l => l.kind === 'pend'), pendSum = sum(pend);
  return { d: D, start, bank: stmtBal.bal, src: stmtBal.src, nowBal, after, afterAll, diff: r2(stmtBal.bal - afterAll), open: open.length, openSum: sum(open), skipped, loose, looseSum: sum(loose), pend: pend.length, pendSum, okPend: pend.length > 0 && Math.abs(r2(stmtBal.bal - afterAll) + pendSum) < 0.005 };
}
