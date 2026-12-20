// Deutsche Annuitätendarlehen: Sollzins, feste Monatsrate, Zinsbindung, Sondertilgung, § 489 BGB.
import { r2, addMonths, today } from './model.js';

// Monatsplan ab Restschuld `rest` (positiv) zum Datum `from`, bis Restschuld 0 (max. 50 Jahre)
export function schedule({ rest, rate, payment, from, payDay = 30, extra = [] }) {
  const rows = []; let d = from, sumInt = 0;
  if (!payment || rest <= 0) return { rows, sumInt: 0 };
  for (let i = 0; i < 600 && rest > 0.004; i++) {
    d = addMonths(d, 1); const dd = d.slice(0, 8) + String(Math.min(payDay || 28, 28)).padStart(2, '0');
    const zins = r2(rest * (rate || 0) / 1200);
    let tilg = r2(Math.min(payment - zins, rest));
    if (tilg <= 0 && rate) return { rows, sumInt, never: true };
    const sonder = extra.filter(e => e.d.slice(0, 7) === dd.slice(0, 7)).reduce((s, e) => s + e.amt, 0);
    rest = r2(rest - tilg - Math.min(sonder, rest - tilg)); sumInt = r2(sumInt + zins);
    rows.push({ d: dd, zins, tilg, sonder, rate: r2(zins + tilg), rest });
  }
  return { rows, sumInt };
}

// Fester Tilgungsplan (z. B. Verkäuferdarlehen): feste Tilgung je Termin, Zinsen auf die Restschuld seit dem letzten Termin.
// Erster Zeitraum zählt den angefangenen Startmonat voll mit (Auszahlung 16.02.2026 → 30.09.2027 = 20 Monate).
export function genPlan({ amount, start, rate, firstDue, count, tilg, every = 12 }) {
  const rows = []; let rest = r2(amount), d = firstDue, prev = start;
  for (let i = 0; i < count && rest > 0.004; i++) {
    const months = i === 0 ? monthsBetween(prev, d) + (+prev.slice(8) > 1 ? 1 : 0) : every;
    const t = i === count - 1 ? rest : r2(Math.min(tilg, rest));
    rows.push({ d, tilg: t, zins: r2(rest * (rate || 0) / 100 * months / 12) });
    rest = r2(rest - t); prev = d; d = addMonths(d, every);
  }
  return rows;
}
// Zinskonto passend zum Bereich des Darlehens (nie Privat und GmbH mischen)
export function interestAccOf(model, loan) {
  const ok = id => id && model.acc(id) && model.sameEnt(id, loan.acc);
  if (ok(loan.intAcc)) return loan.intAcc;
  if (ok(model.meta.settings.interestAcc)) return model.meta.settings.interestAcc;
  return model.meta.accounts.find(a => !a.inactive && model.isExpense(a.id) && model.sameEnt(a.id, loan.acc) && /zins/i.test(a.name))?.id || null;
}
function planRows(loan) {
  let rest = r2(Math.abs(loan.amount || loan.plan.reduce((s, x) => s + x.tilg, 0)));
  return loan.plan.map(x => { rest = r2(rest - x.tilg); return { d: x.d, zins: x.zins, tilg: x.tilg, sonder: 0, rate: r2(x.zins + x.tilg), rest: Math.max(0, rest) }; });
}

// Kennzahlen zu einem Darlehen, ausgehend vom tatsächlichen Kontostand
export function loanInfo(model, loan) {
  if (loan.plan?.length) {
    const bal = model.balance(loan.acc), rest = r2(Math.abs(bal)), t = today();
    const all = planRows(loan), open = all.filter(r => r.rest < rest - 0.004 || r.d >= t);
    const next = open[0];
    return { rest, bal, fixedPlan: true, payment: next?.rate || null, nextDate: next?.d || null, zinsNow: next?.zins ?? null, tilgNow: next?.tilg ?? null,
      plan: open, endDate: all.at(-1)?.d || null, sumInt: r2(open.reduce((s, r) => s + r.zins, 0)), paidThisYear: 0, warn: null };
  }
  const bal = model.balance(loan.acc);            // aufgenommen: negativ
  const rest = r2(Math.abs(bal));
  const t = today();
  const lastPay = model.ledgerRaw(loan.acc).filter(l => l.amt > 0).at(-1);
  const payment = loan.payment || (lastPay ? r2(lastPay.tx.f.reduce((s, l) => s + l[1], 0)) : null);
  const s = schedule({ rest, rate: loan.rate, payment, from: t, payDay: loan.payDay || (lastPay ? +lastPay.tx.d.slice(8) : 28) });
  const zinsNow = r2(rest * (loan.rate || 0) / 1200);
  const out = { rest, bal, payment, zinsNow, tilgNow: payment ? r2(payment - zinsNow) : null, lastPay: lastPay?.tx.d || null, plan: s.rows, never: s.never };
  out.endDate = s.rows.at(-1)?.d || null;
  if (loan.fixedUntil) {
    const until = s.rows.filter(r => r.d <= loan.fixedUntil);
    out.restAtFixed = until.length ? until.at(-1).rest : rest;
    out.intToFixed = r2(until.reduce((a, r) => a + r.zins, 0));
    out.monthsToFixed = monthsBetween(t, loan.fixedUntil);
  }
  // § 489 Abs. 1 Nr. 2 BGB: Kündigungsrecht 10 Jahre nach vollständiger Auszahlung (Frist 6 Monate)
  if (loan.start && loan.fixedUntil && addMonths(loan.start, 120) < loan.fixedUntil) out.kuendigungAb = addMonths(loan.start, 120);
  if (loan.extraPct && loan.amount) out.sonderMax = r2(loan.amount * loan.extraPct / 100);
  // Sondertilgungen dieses Jahr = Zahlungen aufs Darlehenskonto über die reguläre Tilgung hinaus (Schätzung)
  const y = t.slice(0, 4);
  out.paidThisYear = r2(model.ledgerRaw(loan.acc).filter(l => l.tx.d.startsWith(y) && l.amt > 0).reduce((a, l) => a + l.amt, 0));
  out.warn = !loan.fixedUntil ? null : out.monthsToFixed <= 6 ? 'akut' : out.monthsToFixed <= 36 ? 'bald' : null;
  return out;
}

export function monthsBetween(a, b) { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); }

// Aufteilung einer Rate in Tilgung (aufs Darlehenskonto) und Zinsen (aufs Zinskonto)
export function splitPayment(model, loan, amount, date) {
  const intAcc = interestAccOf(model, loan);
  if (loan.plan?.length) { // Termin aus dem Plan mit passendem Betrag (bzw. nächstgelegenem Datum)
    const cand = loan.plan.filter(x => Math.abs(x.tilg + x.zins - amount) < 0.02);
    const row = cand.sort((a, b) => Math.abs(Date.parse(a.d) - Date.parse(date || today())) - Math.abs(Date.parse(b.d) - Date.parse(date || today())))[0];
    if (row && intAcc && row.zins > 0) return [[loan.acc, r2(amount - row.zins), ''], [intAcc, row.zins, '']];
    return [[loan.acc, r2(amount), '']];
  }
  const rest = Math.abs(model.balance(loan.acc));
  const zins = r2(rest * (loan.rate || 0) / 1200);
  if (!loan.rate || zins <= 0 || zins >= amount) return [[loan.acc, r2(amount), '']];
  if (!intAcc) return [[loan.acc, r2(amount), '']];
  return [[loan.acc, r2(amount - zins), ''], [intAcc, zins, '']];
}
