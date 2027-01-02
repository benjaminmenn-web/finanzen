// Cashflow-Plan: Jahresplanung je Konto und Monat. Daraus entstehen monatsgenaue Budgets.
// meta.plans[Jahr] = { rows: { accId: [12 Beträge] }, order: [accId…], fixedAt?: ISO }
import { app } from './app.js';
import { h, $, eur, num2, parseNum, toast, modal, confirmBox, accOptions, monDE, cls } from './ui.js';
import { today, ym, r2, addMonths } from './model.js';
import { loanYear, bookedInterest, interestAccOf } from './loans.js';

const M = () => app.model, Vt = () => app.vault;
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const SECTIONS = [
  { key: 'inc', title: 'Einnahmen', test: (m, id) => m.clsOf(id) === 1, sign: 1 },
  { key: 'exp', title: 'Ausgaben', test: (m, id) => m.clsOf(id) === 4, sign: -1, byCat: true },
  { key: 'save', title: 'Umbuchungen & Sparen', test: (m, id) => m.clsOf(id) === 2, sign: -1 },
  { key: 'loan', title: 'Darlehen (Tilgung)', test: (m, id) => m.clsOf(id) === 3, sign: -1 },
  { key: 'proj', title: 'Projekte', test: (m, id) => m.clsOf(id) === 7, sign: -1 },
  { key: 'asset', title: 'Anschaffungen (Vermögen)', test: (m, id) => m.clsOf(id) === 5, sign: -1 }
];
const secOf = (m, id) => SECTIONS.find(s => s.test(m, id));

// Ist-Wert eines Kontos in einem Monat, als positiver Betrag in Planlogik
function actual(m, id, mon) { const x = m.monthFlow(id, mon); return r2(m.clsOf(id) === 1 ? -x : x); }
const months = y => MON.map((_, i) => y + '-' + String(i + 1).padStart(2, '0'));

// Vorschlag für ein Planjahr:
// - Zinsen und Tilgung: für das Planjahr aus Restschuld, Zinssatz und Rate der angelegten Darlehen berechnet (ohne Sonderzahlungen)
// - Einnahmen, Ausgaben, Darlehen ohne Rate: Ist-Werte des Vorjahres Monat für Monat (noch nicht abgeschlossene Monate aus dem Jahr davor)
// - Umbuchungen/Sparen (z. B. Kinderkonten): aus Daueraufträgen mit ihren echten Terminen (keine internen Hin-und-her-Buchungen)
// - Projekte und Anschaffungen werden nicht vorbefüllt (über „+ Konto“ ergänzen)
function proposal(m, y) {
  const rows = {}, cur = ym(today());
  const src = i => { const a = (+y - 1) + '-' + String(i + 1).padStart(2, '0'); return a >= cur ? (+y - 2) + '-' + String(i + 1).padStart(2, '0') : a; };
  for (const a of m.meta.accounts) {
    const c = m.clsOf(a.id); if (a.inactive || ![1, 3, 4].includes(c) || m.ent(a.id) === 'g') continue;
    const v = MON.map((_, i) => Math.max(0, actual(m, a.id, src(i))));
    if (v.some(x => x > 0.5)) rows[a.id] = v.map(x => Math.round(x));
  }
  const calc = new Set(), byInt = new Map(), had = m.meta.plans?.[y]?.rows || {};
  const put = (id, v) => { if (v.some(x => x) || had[id]) { rows[id] = v; calc.add(id); } else delete rows[id]; };
  for (const loan of m.meta.loans) {
    const a = m.acc(loan.acc); if (!a || a.inactive || m.ent(loan.acc) === 'g') continue;
    const r = loanYear(m, loan, y); if (!r) continue;
    const int = interestAccOf(m, loan), z = r.zins.map(x => Math.round(x)), t = r.tilg.map((x, i) => Math.round(r2(x + r.zins[i])) - (int ? z[i] : 0));
    put(loan.acc, t);
    if (int) { const e = byInt.get(int) || { z: Array(12).fill(0), loans: [] }; z.forEach((x, i) => e.z[i] += x); e.loans.push({ loan, payment: r.payment }); byInt.set(int, e); }
  }
  // Zinskonto: andere Zinsen des Vorjahres bleiben, die gebuchten Darlehenszinsen werden durch die berechneten ersetzt
  for (const [id, e] of byInt) put(id, e.z.map((z, i) => z + Math.round(Math.max(0, actual(m, id, src(i)) - bookedInterest(m, e.loans, id, src(i))))));
  for (const r of m.meta.recur.filter(r => !r.paused && r.next && m.isMoney(r.to) && m.isMoney(r.from) && m.ent(r.to) !== 'g' && m.ent(r.from) !== 'g')) {
    const v = rows[r.to] ? [...rows[r.to]] : Array(12).fill(0); let d = r.next, g = 0;
    // Im Planjahr schon ausgeführte Termine mitzählen (sonst fehlt z. B. der Januar, wenn der nächste Termin im Februar liegt)
    if (r.last) { const back = { ...r, every: -(r.every || 1) }; for (let b = m.nextDate(back, d); b >= y + '-01-01' && g++ < 400; b = m.nextDate(back, b)) d = b; }
    while (d < y + '-01-01' && g++ < 400) d = m.nextDate(r, d);
    while (d <= y + '-12-31' && g++ < 800) { v[+d.slice(5, 7) - 1] += r.amount; d = m.nextDate(r, d); }
    if (v.some(x => x)) rows[r.to] = v.map(x => r2(x));
  }
  return { rows, calc };
}

let year = null, showIst = false;
export function cashflow(view) {
  const m = M(); const t = today();
  year = year || String(+t.slice(0, 4) + (+t.slice(5, 7) >= 10 ? 1 : 0));
  const plan = m.meta.plans?.[year];
  if (!plan) return emptyPlan(view);
  const ms = months(year);
  const ids = Object.keys(plan.rows).map(Number).filter(id => m.acc(id) && m.inScope(id));
  const sectionRows = SECTIONS.map(s => ({ s, ids: ids.filter(id => secOf(m, id) === s).sort((a, b) => (s.byCat ? (m.catMap().get(m.acc(a).cat)?.name || '').localeCompare(m.catMap().get(m.acc(b).cat)?.name || '', 'de') : 0) || m.accName(a).localeCompare(m.accName(b), 'de')) })).filter(x => x.ids.length);
  const val = (id, i) => plan.rows[id]?.[i] || 0;
  const secSum = (x, i) => r2(x.ids.reduce((a, id) => a + val(id, i), 0));
  const net = ms.map((_, i) => r2(sectionRows.reduce((a, x) => a + x.s.sign * secSum(x, i), 0)));
  let run = 0; const cum = net.map(x => (run = r2(run + x)));
  const yTot = id => r2(plan.rows[id].reduce((a, x) => a + x, 0));
  const istY = id => r2(ms.reduce((a, mo) => a + actual(m, id, mo), 0));
  const prevY = id => r2(months(String(+year - 1)).reduce((a, mo) => a + actual(m, id, mo), 0));
  const cell = (id, i) => showIst
    ? `<td class="num ${actual(m, id, ms[i]) > val(id, i) + 0.5 && secOf(m, id).sign < 0 ? 'neg' : ''}" title="Plan ${eur(val(id, i))}">${fmt0(actual(m, id, ms[i]))}</td>`
    : `<td><input class="pc" data-a="${id}" data-i="${i}" value="${val(id, i) ? num0(val(id, i)) : ''}" inputmode="decimal" aria-label="${h(m.accName(id))} ${MON[i]}"></td>`;
  let lastCat = null;
  const rowHtml = (x, id) => {
    const cat = x.s.byCat ? m.catMap().get(m.acc(id).cat)?.name : null;
    const sub = cat && cat !== lastCat ? `<tr class="cat"><td colspan="16">${h(cat)}</td></tr>` : ''; lastCat = cat || lastCat;
    return `${sub}<tr><th class="rn"><button class="link" data-row="${id}">${h(m.accName(id))}</button></th>${ms.map((_, i) => cell(id, i)).join('')}<td class="num b">${fmt0(yTot(id))}</td><td class="num muted">${fmt0(showIst ? istY(id) : prevY(id))}</td></tr>`;
  };
  view.innerHTML = `<div class="row between wrap"><h1>Cashflow-Plan</h1>
    <div class="row wrap"><button id="py">‹</button><b>${year}</b><button id="ny">›</button>
    <div class="seg"><button data-v="plan" class="${showIst ? '' : 'on'}">Plan</button><button data-v="ist" class="${showIst ? 'on' : ''}">Ist</button></div>
    <button id="addRow">+ Konto</button><button id="refill">Neu vorbefüllen</button><button class="primary" id="fix">${plan.fixedAt ? 'Budgets erneut festlegen' : 'Als Budgets ' + year + ' festlegen'}</button></div></div>
  ${plan.fixedAt ? `<p class="small muted">Budgets ${year} festgelegt am ${new Date(plan.fixedAt).toLocaleDateString('de-DE')}. Änderungen am Plan wirken erst nach erneutem Festlegen.</p>` : `<p class="small muted">Beträge sind positiv einzutragen. Ausgaben werden beim Festlegen zu monatsgenauen Budgets; Umbuchungen, Darlehen und Einnahmen dienen nur der Planung.</p>`}
  ${plan.undo ? `<p class="small muted">Neu vorbefüllt am ${new Date(plan.undo.at).toLocaleDateString('de-DE')}. <button class="link" id="undoFill">Rückgängig machen</button></p>` : ''}
  <div class="kpis card"><div><p class="label">Einnahmen geplant</p><p class="mid pos">${eur(sumSec('inc'), true)}</p></div><div><p class="label">Ausgaben geplant</p><p class="mid">${eur(sumSec('exp'), true)}</p></div><div><p class="label">Umbuchungen, Darlehen, Projekte</p><p class="mid">${eur(sumSec('save') + sumSec('loan') + sumSec('proj') + sumSec('asset'), true)}</p></div><div><p class="label">Ergebnis Jahr</p><p class="mid ${cls(cum[11])}">${eur(cum[11], true)}</p></div></div>
  <div class="scroll planwrap"><table class="plan"><thead><tr><th class="rn">Konto</th>${MON.map(x => `<th class="num">${x}</th>`).join('')}<th class="num">Summe</th><th class="num">${showIst ? 'Ist ' + year : 'Ist ' + (+year - 1)}</th></tr></thead><tbody>
  ${sectionRows.map(x => { lastCat = null; return `<tr class="sec"><th class="rn">${x.s.title}</th>${ms.map((_, i) => `<td class="num">${fmt0(secSum(x, i))}</td>`).join('')}<td class="num b">${fmt0(r2(ms.reduce((a, _, i) => a + secSum(x, i), 0)))}</td><td></td></tr>${x.ids.map(id => rowHtml(x, id)).join('')}`; }).join('')}
  <tr class="tot"><th class="rn">Überschuss / Fehlbetrag</th>${net.map(x => `<td class="num ${cls(x)}">${fmt0(x)}</td>`).join('')}<td class="num b ${cls(cum[11])}">${fmt0(cum[11])}</td><td></td></tr>
  <tr class="tot"><th class="rn">Kumuliert</th>${cum.map(x => `<td class="num ${cls(x)}">${fmt0(x)}</td>`).join('')}<td></td><td></td></tr>
  </tbody></table></div>`;
  function sumSec(k) { const x = sectionRows.find(r => r.s.key === k); return x ? r2(ms.reduce((a, _, i) => a + secSum(x, i), 0)) : 0; }

  // Eingaben: sammeln und gebündelt speichern
  const pending = new Map(); let timer;
  const flush = async () => { if (!pending.size) return; const ch = [...pending]; pending.clear(); await Vt().saveMeta(meta => { const p = meta.plans[year]; for (const [k, v] of ch) { const [a, i] = k.split(':').map(Number); (p.rows[a] = p.rows[a] || Array(12).fill(0))[i] = v; } }); };
  view.oninput = e => { const c = e.target; if (!c.classList.contains('pc')) return; const v = parseNum(c.value); if (isNaN(v)) return; pending.set(c.dataset.a + ':' + c.dataset.i, v); clearTimeout(timer); timer = setTimeout(flush, 1200); };
  view.onfocusout = e => { if (e.target.classList?.contains('pc')) { clearTimeout(timer); timer = setTimeout(flush, 300); } };
  view.onkeydown = e => { // Enter springt eine Zeile tiefer
    if (e.key !== 'Enter' || !e.target.classList.contains('pc')) return; e.preventDefault();
    const all = [...view.querySelectorAll(`.pc[data-i="${e.target.dataset.i}"]`)]; const n = all[all.indexOf(e.target) + 1]; if (n) n.focus(), n.select();
  };
  view.onclick = async e => {
    const d = e.target.dataset;
    if (d.v) { await flush(); showIst = d.v === 'ist'; cashflow(view); }
    if (d.row) { await flush(); rowTools(+d.row); }
  };
  $('#py').onclick = async () => { await flush(); year = String(+year - 1); cashflow(view); };
  $('#ny').onclick = async () => { await flush(); year = String(+year + 1); cashflow(view); };
  $('#addRow').onclick = async () => {
    await flush();
    const dd = modal(`<h2>Konto zum Plan hinzufügen</h2><form id="af"><label>Konto<select name="a" required>${accOptions(m, null, { filter: a => !!secOf(m, a.id) && !plan.rows[a.id] && m.inScope(a.id) })}</select></label><div class="row end"><button class="primary">Hinzufügen</button></div></form>`);
    $('#af', dd).onsubmit = async ev => { ev.preventDefault(); const a = +ev.target.a.value; if (!a) return; await Vt().saveMeta(meta => { meta.plans[year].rows[a] = Array(12).fill(0); }); dd.close(); };
  };
  $('#refill').onclick = async () => { await flush(); refill(); };
  $('#undoFill')?.addEventListener('click', async () => {
    await flush();
    if (!(await confirmBox('Die Zahlen von vor dem letzten Vorbefüllen wiederherstellen? Spätere Änderungen an diesen Konten gehen dabei verloren.', { ok: 'Wiederherstellen' }))) return;
    await Vt().saveMeta(meta => { const p = meta.plans[year]; if (!p.undo) return; for (const [id, v] of Object.entries(p.undo.rows)) { if (v) p.rows[id] = v; else delete p.rows[id]; } delete p.undo; });
    toast('Wiederhergestellt');
  });
  $('#fix').onclick = async () => {
    await flush();
    const exp = ids.filter(id => m.clsOf(id) === 4);
    if (!(await confirmBox(`${exp.length} Ausgabenkonten als monatsgenaue Budgets für ${year} festlegen? Bisherige Budgets dieser Konten für ${year} werden ersetzt. Konten ohne Planzeile behalten ihr bisheriges Budget.`, { ok: 'Festlegen' }))) return;
    await Vt().saveMeta(meta => {
      const p = meta.plans[year], start = year + '-01-01', end = (+year + 1) + '-01-01';
      for (const id of exp) {
        // offene/überlappende Budgets am Jahresanfang beenden, Einträge im Jahr entfernen
        for (const b of meta.budgets) if (b.acc === id && b.from < start && (!b.to || b.to > start)) b.to = start;
        meta.budgets = meta.budgets.filter(b => !(b.acc === id && b.from >= start && b.from < end));
        p.rows[id].forEach((amt, i) => { const f = year + '-' + String(i + 1).padStart(2, '0') + '-01'; meta.budgets.push({ acc: id, amt: r2(amt), from: f, to: addMonths(f, 1), plan: year }); });
      }
      p.fixedAt = new Date().toISOString();
    });
    toast(`Budgets ${year} festgelegt`);
  };

  // Vorhandenen Plan neu vorbefüllen: nur abweichende Konten zeigen, ausgewählte ersetzen, alles andere bleibt
  function refill() {
    const cur = m.meta.plans[year].rows, { rows: neu, calc } = proposal(m, year), sum = v => r2((v || []).reduce((a, x) => a + x, 0));
    const diff = Object.keys(neu).map(Number).filter(id => secOf(m, id) && m.inScope(id) && (!cur[id] || neu[id].some((x, i) => Math.abs(x - (cur[id][i] || 0)) >= 0.005)))
      .sort((a, b) => SECTIONS.indexOf(secOf(m, a)) - SECTIONS.indexOf(secOf(m, b)) || m.accName(a).localeCompare(m.accName(b), 'de'));
    if (!diff.length) return toast('Der Plan entspricht schon den aktuellen Zahlen');
    let sec = null;
    const dd = modal(`<h2>Neu vorbefüllen aus ${+year - 1}</h2>
      <p>Diese Konten bekommen neue Planzahlen. Nimm den Haken weg, wo deine bisherigen Zahlen bleiben sollen. Alle anderen Konten bleiben unverändert.</p>
      ${diff.some(id => calc.has(id)) ? '<p class="small muted">Zinsen und Tilgung sind aus deinen Darlehen berechnet. Sonderzahlungen sind nicht enthalten, trag sie danach selbst beim Darlehen ein.</p>' : ''}
      <form id="rff"><div class="row"><button type="button" class="link" id="all">alle</button><button type="button" class="link" id="none">keine</button>${diff.some(id => calc.has(id)) ? '<button type="button" class="link" id="loans">nur Darlehen</button>' : ''}</div>
      <div class="scroll"><table><thead><tr><th>Konto</th><th class="num">Bisher</th><th class="num">Neuer Betrag</th></tr></thead><tbody>${diff.map(id => {
        const s = secOf(m, id), head = s !== sec ? `<tr class="cat"><td colspan="3"><b>${s.title}</b></td></tr>` : ''; sec = s;
        const same = cur[id] && Math.abs(sum(cur[id]) - sum(neu[id])) < 0.005;
        return `${head}<tr><td><label class="check"><input type="checkbox" name="a" value="${id}" checked> ${h(m.accName(id))}</label></td><td class="num">${cur[id] ? fmt0(sum(cur[id])) : '–'}</td><td class="num b">${fmt0(sum(neu[id]))}${same ? '<div class="small muted">andere Monate</div>' : ''}${calc.has(id) ? '<div class="small muted">aus Darlehen berechnet</div>' : ''}</td></tr>`;
      }).join('')}</tbody></table></div>
      ${plan.fixedAt ? '<p class="small muted">Deine Budgets ändern sich erst, wenn du sie danach erneut festlegst.</p>' : ''}
      <div class="row end"><button type="button" data-close>Abbrechen</button><button class="primary">Übernehmen</button></div></form>`, { wide: true });
    const f = $('#rff', dd), boxes = [...f.querySelectorAll('[name=a]')];
    $('#all', dd).onclick = () => boxes.forEach(c => c.checked = true);
    $('#none', dd).onclick = () => boxes.forEach(c => c.checked = false);
    $('#loans', dd)?.addEventListener('click', () => boxes.forEach(c => c.checked = calc.has(+c.value)));
    f.onsubmit = async ev => {
      ev.preventDefault(); const sel = boxes.filter(c => c.checked).map(c => +c.value);
      if (!sel.length) return toast('Mindestens ein Konto wählen', 'err');
      await Vt().saveMeta(meta => {
        const p = meta.plans[year], old = {};
        for (const id of sel) { old[id] = p.rows[id] || null; p.rows[id] = neu[id]; }
        p.undo = { at: new Date().toISOString(), rows: old };
      });
      dd.close(); toast(`${sel.length} Konten neu vorbefüllt`);
    };
  }

  function rowTools(id) {
    const row = plan.rows[id] || Array(12).fill(0);
    const prev = months(String(+year - 1)).map(mo => Math.max(0, actual(m, id, mo)));
    const dd = modal(`<h2>${h(m.accName(id))} · ${year}</h2>
      <p class="small muted">Plan ${eur(yTot(id))} · Ist ${+year - 1}: ${eur(r2(prev.reduce((a, x) => a + x, 0)))}</p>
      <form id="rf"><label>Jahresbetrag<input name="y" inputmode="decimal" value="${num2(yTot(id))}"></label>
      <fieldset><legend>Verteilen auf</legend><div class="mgrid">${MON.map((x, i) => `<label class="check"><input type="checkbox" name="m" value="${i}" ${row[i] || !yTot(id) ? 'checked' : ''}> ${x}</label>`).join('')}</div>
      <div class="row"><button type="button" class="link" id="all">alle</button><button type="button" class="link" id="none">keine</button></div></fieldset>
      <div class="row wrap end"><button type="button" class="danger" id="rm">Zeile entfernen</button><button type="button" id="pv">Vorjahr übernehmen</button><button class="primary">Verteilen</button></div></form>`, { wide: true });
    const f = $('#rf', dd);
    $('#all', dd).onclick = () => f.querySelectorAll('[name=m]').forEach(c => c.checked = true);
    $('#none', dd).onclick = () => f.querySelectorAll('[name=m]').forEach(c => c.checked = false);
    const save = async v => { await Vt().saveMeta(meta => { meta.plans[year].rows[id] = v; }); dd.close(); };
    $('#pv', dd).onclick = () => save(prev.map(x => Math.round(x)));
    $('#rm', dd).onclick = async () => { await Vt().saveMeta(meta => { delete meta.plans[year].rows[id]; }); dd.close(); };
    f.onsubmit = ev => {
      ev.preventDefault(); const tot = parseNum(f.y.value) || 0; const sel = [...f.querySelectorAll('[name=m]:checked')].map(c => +c.value);
      if (!sel.length) return toast('Mindestens einen Monat wählen', 'err');
      const per = r2(tot / sel.length), v = Array(12).fill(0); sel.forEach(i => v[i] = per); v[sel.at(-1)] = r2(tot - per * (sel.length - 1));
      save(v);
    };
  }
}

function emptyPlan(view) {
  const m = M();
  const has = Object.keys(m.meta.plans || {}).sort();
  view.innerHTML = `<div class="row between wrap"><h1>Cashflow-Plan ${year}</h1><div class="row"><button id="py">‹</button><b>${year}</b><button id="ny">›</button></div></div>
  <section class="card"><p>Für ${year} gibt es noch keinen Plan.</p>
  <div class="choices"><div><h2>Aus ${+year - 1} vorbefüllen</h2><p>Übernimmt je Konto die tatsächlichen Beträge des Vorjahres <b>Monat für Monat</b> (z. B. Versicherung im Fälligkeitsmonat) und ergänzt Daueraufträge mit ihren Terminen. Zinsen und Tilgung werden aus deinen Darlehen berechnet. Danach anpassen.</p><button class="primary" id="fromPrev">Vorbefüllen</button></div>
  ${has.length ? `<div><h2>Plan ${h(has.at(-1))} kopieren</h2><p>Übernimmt die Planzahlen eines vorhandenen Plans.</p><button id="copy">Kopieren</button></div>` : ''}
  <div><h2>Leer beginnen</h2><p>Konten selbst hinzufügen.</p><button id="empty">Leerer Plan</button></div></div></section>`;
  const create = async rows => { await Vt().saveMeta(meta => { meta.plans = meta.plans || {}; meta.plans[year] = { rows, created: new Date().toISOString() }; }); cashflow(view); };
  $('#fromPrev').onclick = () => create(proposal(m, year).rows);
  $('#copy')?.addEventListener('click', () => create(structuredClone(m.meta.plans[has.at(-1)].rows)));
  $('#empty').onclick = () => create({});
  $('#py').onclick = () => { year = String(+year - 1); cashflow(view); };
  $('#ny').onclick = () => { year = String(+year + 1); cashflow(view); };
}

const num0 = x => (Math.round(x * 100) / 100).toLocaleString('de-DE', { maximumFractionDigits: 2 });
const fmt0 = x => Math.abs(x) < 0.5 ? '–' : Math.round(x).toLocaleString('de-DE');
