// Vermögensplaner, reine Rechenlogik (ohne Oberfläche): Monat für Monat Geld, Vermögenswerte und Darlehen fortschreiben.
import { r2, addMonths } from './model.js';

// Ein Darlehen einen Monat weiterrechnen. Gibt gezahlten Betrag und Zinsen zurück und ändert l.rest.
// l.cap = höchste Sonderzahlung je Kalenderjahr; l.nowYear = Jahr, in das „Sonderzahlung jetzt“ fällt.
export function stepLoan(l, mon, first = false) {
  if (l.rest <= 0.004) return { paid: 0, zins: 0 };
  let paid = 0, zins = 0;
  if (first && l.now) { const x = Math.min(l.now, l.rest, l.cap ?? Infinity); l.rest = r2(l.rest - x); l.nowPaid = x; paid += x; }
  if (l.plan?.length) {
    for (const p of l.plan) if (p.d.slice(0, 7) === mon) { const t = Math.min(p.tilg, l.rest); l.rest = r2(l.rest - t); zins += p.zins; paid += t + p.zins; }
  } else {
    const rate = l.fixedUntil && mon > l.fixedUntil.slice(0, 7) && l.rateAfter != null ? l.rateAfter : l.rate || 0;
    zins = r2(l.rest * rate / 1200);
    const pay = l.payment ? Math.min(l.payment, r2(l.rest + zins)) : zins; // ohne Rate: nur Zinsen, Restschuld bleibt stehen
    l.rest = r2(l.rest + zins - pay); paid += pay;
  }
  if (l.extra && +mon.slice(5) === (l.extraMonth || 12)) { const room = (l.cap ?? Infinity) - (l.nowYear === mon.slice(0, 4) ? l.nowPaid || 0 : 0), x = Math.max(0, Math.min(l.extra, l.rest, room)); l.rest = r2(l.rest - x); paid += x; }
  return { paid: r2(paid), zins: r2(zins) };
}

// s: { start:'JJJJ-MM', months, ents:{ p:{money,assets,other,elim,surplus,yield,tax,growth}, g?:{…} }, stake:bool, loans:[…], once:[{ent,mon,amt,to,taxed}], dividend, dividendTax }
// once mit to = Umbuchung zwischen den Bereichen: amt ist negativ und kommt bei „to“ an, mit taxed abzüglich dividendTax
// other = Darlehenskonten ohne Rechenweg (bleiben gleich); elim = Beträge, die in „Gesamt“ herausfallen (Verrechnung Privat/GmbH)
export function simulate(s) {
  const st = {}; for (const [k, e] of Object.entries(s.ents)) st[k] = { money: e.money, assets: e.assets };
  const loans = s.loans.map(l => ({ ...l, nowYear: s.start.slice(0, 4) })), info = Object.fromEntries(loans.map(l => [l.id, { zins: 0, end: l.rest <= 0.004 ? s.start : null }]));
  const rows = [], short = {};
  const snap = mon => {
    const row = { mon };
    for (const [k, e] of Object.entries(s.ents)) {
      const own = loans.filter(l => l.ent === k), sum = kind => own.filter(l => l.kind === kind).reduce((a, l) => a + l.rest, 0);
      row[k] = { money: r2(st[k].money), assets: r2(st[k].assets), debts: r2(-sum('in') + Math.min(0, e.other)), lent: r2(sum('out') + Math.max(0, e.other)) };
      row[k].total = r2(row[k].money + row[k].assets + row[k].debts + row[k].lent);
    }
    const sumOf = f => r2(Object.keys(s.ents).reduce((a, k) => a + row[k][f], 0));
    row.all = { money: sumOf('money'), assets: sumOf('assets'), debts: sumOf('debts'), lent: sumOf('lent'), total: r2(sumOf('total') - Object.values(s.ents).reduce((a, e) => a + (e.elim || 0), 0)) };
    if (s.stake && row.g && row.p) { row.p.assets = r2(row.p.assets + row.g.total); row.p.total = r2(row.p.total + row.g.total); }
    rows.push(row);
  };
  snap(s.start);
  for (let i = 1; i <= s.months; i++) {
    const mon = addMonths(s.start + '-01', i).slice(0, 7);
    for (const [k, e] of Object.entries(s.ents)) {
      const x = st[k];
      if (x.money > 0) x.money += x.money * (e.yield || 0) / 1200 * (1 - (e.tax || 0) / 100);
      x.assets *= Math.pow(1 + (e.growth || 0) / 100, 1 / 12);
      x.money += e.surplus || 0;
    }
    for (const o of s.once || []) if (o.mon === mon && st[o.ent] && (!o.to || st[o.to])) { st[o.ent].money += o.amt; if (o.to) st[o.to].money -= o.amt * (1 - (o.taxed ? s.dividendTax || 0 : 0) / 100); }
    for (const l of loans) {
      const { paid, zins } = stepLoan(l, mon, i === 1);
      st[l.ent].money += l.kind === 'out' ? paid : -paid;
      info[l.id].zins = r2(info[l.id].zins + zins);
      if (!info[l.id].end && l.rest <= 0.004) info[l.id].end = mon;
    }
    if (s.dividend && st.g && st.p && mon.endsWith('-12')) { st.g.money -= s.dividend; st.p.money += s.dividend * (1 - (s.dividendTax || 0) / 100); }
    for (const k of Object.keys(st)) if (st[k].money < -0.5 && !short[k]) short[k] = mon;
    snap(mon);
  }
  return { rows, loans: info, short };
}

// Sonderzahlung gegen Tagesgeld, jeweils nach n Monaten.
// loan: {rest, rate, payment}; cash: {rate1, months1 (auch Bruchteile), rate2, tax, free, total} – free = Sparerpauschbetrag pro Jahr,
// total = gesamtes Tagesgeld inkl. amount: Zinsen auf den Rest verbrauchen den Pauschbetrag zuerst, der Rest bleibt in beiden Fällen gleich
export function compareExtra(loan, amount, cash, n) {
  amount = Math.min(amount, loan.rest);
  const a = { ...loan, kind: 'in' }, b = { ...loan, kind: 'in', rest: r2(loan.rest - amount) };
  const strip = l => { delete l.now; delete l.extra; delete l.fixedUntil; return l; }; strip(a); strip(b);
  const others = Math.max(0, (cash.total || 0) - amount); let saved = 0, bal = amount, year = 0, oy = 0, gross = 0, tax = 0;
  for (let i = 1; i <= n; i++) {
    saved += stepLoan(a, '2000-01').zins - stepLoan(b, '2000-01').zins;
    const part = Math.max(0, Math.min(1, (cash.months1 || 0) - i + 1)), rate = (part * cash.rate1 + (1 - part) * cash.rate2) / 1200; year += bal * rate; oy += others * rate;
    if (i % 12 === 0 || i === n) { const over = x => Math.max(0, x - (cash.free || 0)), t = (over(oy + year) - over(oy)) * (cash.tax || 0) / 100; gross += year; tax += t; bal += year - t; year = oy = 0; }
  }
  return { saved: r2(saved), gross: r2(gross), tax: r2(tax), net: r2(gross - tax), diff: r2(saved - (gross - tax)) };
}
