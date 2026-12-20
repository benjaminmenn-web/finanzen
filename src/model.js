// Fachlogik: Salden, Kontoauszüge, Budgets, Auswertungen, Projekte, Vermögen, Vorschläge.
// Buchungslogik (doppelte Buchführung wie MoneyPlan): Buchung geht VON Konto(en) f AN Konto(en) o.
// Saldo eines Kontos = Anfangssaldo + Summe(an) − Summe(von).
export const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const ym = d => d.slice(0, 7);
export const addMonths = (d, n) => { const [y, m, day] = d.split('-').map(Number); const dt = new Date(Date.UTC(y, m - 1 + n, 1)); const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate(); dt.setUTCDate(Math.min(day, last)); return dt.toISOString().slice(0, 10); };
export const addDays = (d, n) => { const dt = new Date(d + 'T00:00:00Z'); dt.setUTCDate(dt.getUTCDate() + n); return dt.toISOString().slice(0, 10); };
export const r2 = x => Math.round(x * 100) / 100;
export const txAmount = t => r2(t.f.reduce((s, l) => s + l[1], 0) || t.o.reduce((s, l) => s + l[1], 0));

export class Model {
  constructor(vault) { this.v = vault; this.invalidate(); vault.on(() => this.invalidate()); }
  invalidate() { this._c = {}; }
  get meta() { return this.v.meta; }
  memo(k, fn) { return k in this._c ? this._c[k] : (this._c[k] = fn()); }
  setScope(s) { try { localStorage.setItem('scope', s); } catch {} this.invalidate(); }

  // ---------- Bereiche (Privat / GmbH) ----------
  // scope: 'p' privat, 'g' GmbH, 'all' gesamt. In „Gesamt“ werden Konten mit elim=true (z. B. die private
  // Beteiligung an der eigenen GmbH) aus dem Vermögen herausgerechnet, weil das GmbH-Vermögen selbst enthalten ist.
  get hasGmbH() { return (this.meta.entities || []).some(e => e.id === 'g'); }
  get scope() { if (!this.hasGmbH) return 'all'; try { return localStorage.getItem('scope') || 'p'; } catch { return 'p'; } }
  ent(id) { const a = this.acc(id); return a?.ent || this.catMap().get(a?.cat)?.ent || 'p'; }
  inScope(id) { const s = this.scope; return s === 'all' || this.ent(id) === s; }
  counts(id) { return this.inScope(id) && !(this.scope === 'all' && this.hasGmbH && this.acc(id)?.elim); }
  // Strikte Trennung: eine Buchung darf nur Konten EINES Bereichs enthalten
  txEnts(t) { return new Set([...t.f, ...t.o].filter(l => l[0]).map(l => this.ent(l[0]))); }
  isMixed(t) { return this.hasGmbH && this.txEnts(t).size > 1; }
  mixedTx() { return this.memo('mixed', () => this.hasGmbH ? [...this.v.tx.values()].filter(t => this.isMixed(t)).sort((a, b) => b.d.localeCompare(a.d)) : []); }
  sameEnt(a, b) { return !this.hasGmbH || this.ent(a) === this.ent(b); }
  entName(e) { return e === 'g' ? (this.meta.entities || []).find(x => x.id === 'g')?.name || 'GmbH' : 'Privat'; }
  txInScope(t) { return this.scope === 'all' || t.f.some(l => this.inScope(l[0])) || t.o.some(l => this.inScope(l[0])); }

  // ---------- Stammdaten ----------
  accMap() { return this.memo('accMap', () => new Map(this.meta.accounts.map(a => [a.id, a]))); }
  catMap() { return this.memo('catMap', () => new Map(this.meta.cats.map(c => [c.id, c]))); }
  acc(id) { return this.accMap().get(id); }
  accName(id) { return this.acc(id)?.name ?? '–'; }
  clsOf(id) { return this.catMap().get(this.acc(id)?.cat)?.cls; }
  isMoney(id) { return this.clsOf(id) === 2; }
  isExpense(id) { return this.clsOf(id) === 4; }
  isIncome(id) { return this.clsOf(id) === 1; }
  isLoan(id) { return this.clsOf(id) === 3; }
  accountsOf(cls, includeInactive = false) {
    return this.meta.accounts.filter(a => this.catMap().get(a.cat)?.cls === cls && (includeInactive || !a.inactive) && this.inScope(a.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }
  // Zahlkonto für neue Buchungen (je Bereich): Einstellung, sonst (oder wenn inaktiv / anderer Bereich)
  // das im letzten Jahr meistgenutzte aktive Geldkonto des Bereichs
  payAcc(ent = 'p') {
    if (!this.hasGmbH) ent = null;
    return this.memo('payAcc' + ent, () => {
      const ok = id => { const a = this.acc(id); return a && !a.inactive && this.isMoney(id) && (!ent || this.ent(id) === ent); };
      if (ok(this.meta.settings.defaultPay)) return this.meta.settings.defaultPay;
      const from = addMonths(today(), -12), cnt = new Map();
      for (const t of this.v.tx.values()) if (t.d >= from) for (const [a] of t.f) if (ok(a)) cnt.set(a, (cnt.get(a) || 0) + 1);
      return [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0] || this.meta.accounts.find(a => ok(a.id))?.id || null;
    });
  }
  activeAccounts() { return this.meta.accounts.filter(a => !a.inactive).sort((a, b) => a.name.localeCompare(b.name, 'de')); }

  // ---------- Salden & Bewegungen ----------
  // flows: Konto -> Monat -> Nettozugang (an − von)
  flows() {
    return this.memo('flows', () => {
      const m = new Map();
      const add = (a, mon, x) => { let mm = m.get(a); if (!mm) m.set(a, mm = new Map()); mm.set(mon, (mm.get(mon) || 0) + x); };
      for (const t of this.v.tx.values()) { const mon = ym(t.d); for (const [a, x] of t.o) add(a, mon, x); for (const [a, x] of t.f) add(a, mon, -x); }
      return m;
    });
  }
  balance(id, asOf = null) {
    const a = this.acc(id); let s = a?.ob || 0;
    if (!asOf) { const mm = this.flows().get(id); if (mm) for (const x of mm.values()) s += x; return r2(s); }
    for (const t of this.ledgerRaw(id)) if (t.tx.d <= asOf) s += t.amt;
    return r2(s);
  }
  // Monatsbewegung (an − von) eines Kontos
  monthFlow(id, mon) { return this.flows().get(id)?.get(mon) || 0; }
  ledgerRaw(id) {
    return this.memo('lr' + id, () => {
      const out = [];
      for (const t of this.v.tx.values()) {
        let amt = 0, hit = false;
        for (const [a, x] of t.o) if (a === id) { amt += x; hit = true; }
        for (const [a, x] of t.f) if (a === id) { amt -= x; hit = true; }
        if (hit) out.push({ tx: t, amt: r2(amt) });
      }
      out.sort((a, b) => a.tx.d < b.tx.d ? -1 : a.tx.d > b.tx.d ? 1 : (a.tx.c || 0) - (b.tx.c || 0));
      let bal = this.acc(id)?.ob || 0;
      for (const l of out) { bal = r2(bal + l.amt); l.bal = bal; }
      return out;
    });
  }
  // Abgleichstatus des Beins dieses Kontos ('R' = abgeglichen, 'M' = markiert, '' = offen)
  legStatus(t, id) { for (const l of [...t.f, ...t.o]) if (l[0] === id) return l[2] || ''; return ''; }
  openCount(id) { return this.ledgerRaw(id).filter(l => this.legStatus(l.tx, id) !== 'R').length; }

  // ---------- Vermögen ----------
  assetValue(acc, asOf = today()) {
    const a = this.meta.assets.find(x => x.acc === acc);
    const v = a?.values.filter(x => x.d <= asOf).at(-1);
    if (v) return v.amt;
    // Deine Anteile an der GmbH (privat, in „Gesamt“ herausgerechnet) sind so viel wert wie das Nettovermögen der GmbH
    if (this.isOwnStake(acc)) return this.netWorth(asOf, 'g').total;
    return this.balance(acc);
  }
  isOwnStake(acc) { const a = this.acc(acc); return !!(a?.elim && this.hasGmbH && this.ent(acc) === 'p' && this.clsOf(acc) === 5 && !this.meta.assets.find(x => x.acc === acc)?.values?.length); }
  netWorth(asOf = today(), only = null) {
    let money = 0, debts = 0, lent = 0, assets = 0;
    const bal = id => asOf === today() ? this.balance(id) : this.balance(id, asOf);
    for (const a of this.meta.accounts) {
      if (only ? (this.ent(a.id) !== only) : !this.counts(a.id)) continue;
      const cls = this.clsOf(a.id);
      if (cls === 2) money += bal(a.id);
      else if (cls === 3) { const b = bal(a.id); if (b < 0) debts += b; else lent += b; }
      else if (cls === 5) assets += this.assetValue(a.id, asOf);
    }
    return { money: r2(money), debts: r2(debts), lent: r2(lent), assets: r2(assets), total: r2(money + debts + lent + assets) };
  }

  // ---------- Einnahmen / Ausgaben ----------
  monthSummary(mon) {
    let inc = 0, exp = 0;
    for (const [a, mm] of this.flows()) {
      if (!this.inScope(a)) continue;
      const x = mm.get(mon); if (!x) continue;
      const cls = this.clsOf(a);
      if (cls === 1) inc -= x; else if (cls === 4) exp += x;
    }
    return { inc: r2(inc), exp: r2(exp), net: r2(inc - exp) };
  }
  months(n, endMon = ym(today())) { const out = []; let d = endMon + '-01'; for (let i = 0; i < n; i++) { out.unshift(ym(d)); d = addMonths(d, -1); } return out; }
  // Ausgaben je Konto in einem Zeitraum [fromMon..toMon]
  spendBy(cls, fromMon, toMon) {
    const out = [];
    for (const a of this.meta.accounts) {
      if (this.clsOf(a.id) !== cls || !this.inScope(a.id)) continue;
      const mm = this.flows().get(a.id); if (!mm) continue;
      let s = 0; for (const [mon, x] of mm) if (mon >= fromMon && mon <= toMon) s += x;
      if (cls === 1) s = -s;
      if (Math.abs(s) >= 0.005) out.push({ acc: a, cat: this.catMap().get(a.cat), sum: r2(s) });
    }
    return out.sort((a, b) => b.sum - a.sum);
  }

  // ---------- Budgets ----------
  budgetFor(acc, mon = ym(today())) {
    const first = mon + '-01';
    const rows = this.meta.budgets.filter(b => b.acc === acc && b.from < addMonths(first, 1) && (!b.to || b.to > first));
    return rows.length ? rows.sort((a, b) => a.from < b.from ? -1 : 1).at(-1).amt : 0;
  }
  budgetRows(mon = ym(today())) {
    const out = [];
    const ms = this.months(12, ym(addMonths(mon + '-01', -1)));
    for (const a of this.accountsOf(4)) {
      const budget = this.budgetFor(a.id, mon);
      const spent = r2(this.monthFlow(a.id, mon));
      const avg = n => r2(ms.slice(-n).reduce((s, m) => s + this.monthFlow(a.id, m), 0) / n);
      // Jahr bis heute: Budget × Monate − Ausgaben
      const y = mon.slice(0, 4); let ytdB = 0, ytdS = 0;
      for (let i = 1; i <= +mon.slice(5); i++) { const m = y + '-' + String(i).padStart(2, '0'); ytdB += this.budgetFor(a.id, m); ytdS += this.monthFlow(a.id, m); }
      if (!budget && !spent && !avg(12)) continue;
      out.push({ acc: a, cat: this.catMap().get(a.cat), budget, spent, left: r2(budget - spent), avg3: avg(3), avg6: avg(6), avg12: avg(12), ytdLeft: r2(ytdB - ytdS) });
    }
    return out;
  }

  // ---------- Projekte ----------
  projectRows() {
    return this.meta.projects.filter(p => this.inScope(p.acc)).map(p => {
      const spent = r2(this.balance(p.acc) - (this.acc(p.acc)?.ob || 0));
      const funded = r2(p.funds.reduce((s, f) => s + f.amt, 0));
      return { p, spent, funded, left: r2(funded - spent) };
    });
  }

  // ---------- Daueraufträge ----------
  dueRecurring(until = today()) { return this.meta.recur.filter(r => !r.paused && r.next && r.next <= until && (this.inScope(r.from) || this.inScope(r.to))).sort((a, b) => a.next < b.next ? -1 : 1); }
  nextDate(r, d = r.next) {
    const n = r.every || 1;
    if (r.period === 'Woche') return addDays(d, 7 * n);
    if (r.period === 'Tag') return addDays(d, n);
    if (r.period === 'Quartal') return addMonths(d, 3 * n);
    if (r.period === 'Jahr') return addMonths(d, 12 * n);
    return addMonths(d, n);
  }

  // ---------- Vorschläge aus der Historie ----------
  // Index: normalisierter Buchungstext -> häufigstes Gegenkonto, Art, Aufteilung
  suggestIndex() {
    return this.memo('sugg', () => {
      const idx = new Map();
      for (const t of this.sortedTxAsc()) {
        const k = norm(t.t); if (!k) continue;
        let e = idx.get(k); if (!e) idx.set(k, e = { text: t.t, n: 0, last: null, words: k.split(' ') });
        e.n++; e.last = t; e.text = t.t;
      }
      return idx;
    });
  }
  sortedTxAsc() { return this.memo('asc', () => [...this.v.sortedTx()].reverse()); }
  suggestFromText(text) {
    const k = norm(text); if (!k) return null;
    const e = this.suggestIndex().get(k); return e ? e.last : null;
  }
  // Für Bankumsätze: beste Übereinstimmung, deren Wörter alle im Umsatztext vorkommen
  matchBankText(text) {
    const words = new Set(norm(text).split(' '));
    let best = null, bs = 0;
    for (const e of this.suggestIndex().values()) {
      if (e.words.length > 4 || !e.words.every(w => w.length > 1 && words.has(w))) continue;
      const s = e.words.join('').length * 3 + Math.min(e.n, 30) + (e.last.d > addMonths(today(), -18) ? 15 : 0);
      if (s > bs) { bs = s; best = e; }
    }
    return best;
  }
  textList() { return this.memo('texts', () => [...this.suggestIndex().values()].sort((a, b) => b.n - a.n).map(e => e.text)); }

  // Spenden je Jahr (Kategorie „Spenden & Geschenke“ bzw. gift-Kategorie)
  giftsByYear() {
    const giftAcc = new Set(this.meta.accounts.filter(a => this.catMap().get(a.cat)?.gift && this.inScope(a.id)).map(a => a.id));
    const out = new Map();
    for (const [a, mm] of this.flows()) if (giftAcc.has(a)) for (const [mon, x] of mm) { const y = mon.slice(0, 4); out.set(y, r2((out.get(y) || 0) + x)); }
    return [...out].sort((a, b) => b[0].localeCompare(a[0]));
  }
}

export function norm(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
}
