// Übernahme aus MoneyPlan2: liest die Access-Datendatei (z. B. C:\ProgramData\MoneyPlan\<Name>data.accdb)
// direkt im Browser und baut daraus Stammdaten + Buchungen. Nichts verlässt dabei das Gerät unverschlüsselt.
import { Buffer } from 'buffer';
const CLASS_DE = { 1: 'Einnahmen', 2: 'Geldkonten', 3: 'Darlehen', 4: 'Ausgaben', 5: 'Vermögen', 6: 'Import', 7: 'Projekte' };
const CAT_DE = {
  'Income': 'Einnahmen', 'Bank accounts': 'Bankkonten', 'Cash Account': 'Bargeld', 'Credit Cards': 'Kreditkarten',
  'Voucher Account': 'Gutscheine', 'Savings Account': 'Sparkonten', 'Loan In Account': 'Aufgenommene Darlehen',
  'Loan Out Account': 'Verliehenes Geld', 'Housekeeping': 'Haushalt', 'Utilities': 'Haus & Nebenkosten', 'Motoring': 'Auto',
  'General Expenses': 'Allgemeine Ausgaben', 'Gifts': 'Spenden & Geschenke', 'Assets': 'Vermögenswerte', 'Import': 'Import',
  'Work Costs': 'Arbeitskosten', 'Tax returns': 'Steuererstattungen', 'Projects': 'Projekte'
};
export const REF_DE = {
  'Debit Card': 'Karte', 'Cash': 'Bar', 'Transfer': 'Umbuchung', 'Withdrawal': 'Abbuchung', 'Direct Debit': 'Lastschrift',
  'Paid In': 'Einzahlung', 'Income': 'Eingang', 'Haushaltgeld': 'Haushaltsgeld'
};
const PERIOD_DE = { Month: 'Monat', Week: 'Woche', Year: 'Jahr', Quarter: 'Quartal', Day: 'Tag' };

const ds = d => d instanceof Date && !isNaN(d) && d.getUTCFullYear() > 1901 ? d.toISOString().slice(0, 10) : null;
const num = v => v == null || v === '' ? 0 : Math.round(Number(v) * 100) / 100;

export async function readMoneyPlan(file, progress = () => {}) {
  progress('Lese Datei …');
  const { default: MDBReader } = await import('mdb-reader');
  const buf = Buffer.from(await file.arrayBuffer());
  const r = new MDBReader(buf);
  const names = new Set(r.getTableNames());
  if (!names.has('tblTracker') || !names.has('tblAccount')) throw new Error('Das ist keine MoneyPlan-Datendatei (tblTracker fehlt). Gesucht ist die Datei mit "data" im Namen, z. B. BenjaminMenndata.accdb.');
  const T = n => names.has(n) ? r.getTable(n).getData() : [];

  progress('Stammdaten …');
  const classes = Object.entries(CLASS_DE).map(([id, name]) => ({ id: +id, name }));
  const cats = T('tblCategory').map(c => ({
    id: c.CategoryID, cls: c.CategoryClassID, name: CAT_DE[c.CategoryName] || c.CategoryName,
    inactive: !!c.CategoryInActive, credit: !!c.CategoryCredit, gift: c.CategoryLoanStatus === 3
  }));
  const banks = new Map(T('tblBank').map(b => [b.AccountID, b]));
  const loansRaw = T('tblLoans');
  const loanByAcc = new Map(loansRaw.map(l => [l.LoanAccountID, l]));
  const accounts = T('tblAccount').map(a => {
    const b = banks.get(a.AccountID), l = loanByAcc.get(a.AccountID);
    return {
      id: a.AccountID, cat: a.AccountCategoryID, name: a.AccountName, inactive: !!a.AccountInActive,
      inactiveDate: ds(a.AccountInActiveDate), limit: a.AccountLimit ? num(a.AccountLimit) : null,
      ob: b ? num(b.BankOpenBalance) : l ? num(l.LoanOpenBalance) : 0,
      obDate: b ? ds(b.BankOBDate) : l ? ds(l.LoanOBDate) : null,
      iban: b?.BankIBAN || '', bic: b?.BankSwift || '', accNo: b?.BankAccountNo || ''
    };
  }).sort((a, b) => a.id - b.id);
  const bankAccId = new Map(T('tblBank').map(b => [b.BankID, b.AccountID]));

  const loans = loansRaw.map(l => ({
    id: l.LoanID, acc: l.LoanAccountID, name: l.LoanName, kind: l.LoanStatus === 2 ? 'out' : 'in',
    rate: l.LoanInterest ? Math.round(l.LoanInterest * 1e6) / 1e4 : null, // in % p. a.
    amount: Math.abs(num(l.LoanOpenBalance)) || null, start: ds(l.LoanOBDate),
    fixedUntil: null, payment: null, payDay: null, extraPct: null, bank: '', note: ''
  }));

  const recur = T('tblRecur').map(x => {
    const t = x.RecurStatus; let from = x.RecurPaymentAccountID, to = x.RecurAccountID;
    if (t === 'Income' || t === 'Bank' || t === 'LoanOut') { from = x.RecurAccountID; to = x.RecurPaymentAccountID; }
    return {
      id: String(x.RecurID), from, to, amount: num(x.RecurPaymentAmount), every: x.RecurFrequency || 1,
      period: PERIOD_DE[x.RecurFrequencyPeriod] || 'Monat', next: ds(x.RecurNextPayDate), last: ds(x.RecurLastPayDate),
      text: x.RecurDescription || '', ref: REF_DE[x.RecurReference] || x.RecurReference || '',
      paused: !!x.RecurSuspended, loan: t === 'LoanIn' || t === 'LoanOut'
    };
  });

  const budgets = T('tblBudgets').filter(b => ds(b.BudgetLastSetDate) || ds(b.BudgetSetDate)).map(b => ({
    acc: b.BudgetAccountID, amt: num(b.BudgetAmount), from: ds(b.BudgetLastSetDate) || ds(b.BudgetSetDate), to: ds(b.BudgetLastSetDate) ? ds(b.BudgetSetDate) : null
  }));

  const centres = T('tblCostCentres');
  const funds = T('tblProjectFunds');
  const projects = T('tblProject').map(p => ({
    id: p.ProjectID, acc: p.ProjectAccountID, fundAcc: p.ProjectBankID, name: p.ProjectName, start: ds(p.ProjectStartDate),
    inactive: !!p.ProjectInActive, budget: num(p.ProjectAllocated) || null,
    funds: funds.filter(f => f.ProjectID === p.ProjectID).map(f => ({ d: ds(f.ProjectFundDate), amt: num(f.ProjectFundAllocation) })),
    centres: centres.filter(c => c.CCProjectID === p.ProjectID).map(c => ({ id: c.CostCentresID, name: c.CCName }))
  }));
  const ccOfTx = new Map(T('tblCostCentreExpense').map(c => [c.CCETrackerID, c.CCECentresID]));

  const assetVals = T('tblAssetValue');
  const assets = T('tblAsset').map(a => ({
    acc: a.AssetAccountID,
    values: assetVals.filter(v => v.AssetValueAssetID === a.AssetID).map(v => ({ d: ds(v.AssetValueDate), amt: num(v.AssetValueAmount) })).sort((a, b) => a.d < b.d ? -1 : 1)
  }));

  const recon = T('tblBankReconList').map(x => ({
    id: String(x.BankReconListID), acc: bankAccId.get(x.BankReconListBankID), d: ds(x.BankReconListDate),
    balance: num(x.BankReconTarget), done: x.BankReconListStatus === 'R'
  })).filter(x => x.acc);

  progress('Buchungen …');
  const sFrom = new Map(), sTo = new Map();
  for (const s of T('tblTrackerSplitFrom')) { if (!sFrom.has(s.TrackerSplitFromTrackerID)) sFrom.set(s.TrackerSplitFromTrackerID, []); sFrom.get(s.TrackerSplitFromTrackerID).push([s.TrackerSplitFromAccountID, num(s.TrackerSplitFromAmount), s.TrackerSplitFromReconStatus || '']); }
  for (const s of T('tblTrackerSplitTo')) { if (!sTo.has(s.TrackerSplitToTrackerID)) sTo.set(s.TrackerSplitToTrackerID, []); sTo.get(s.TrackerSplitToTrackerID).push([s.TrackerSplitToAccountID, num(s.TrackerSplitToAmount), s.TrackerSplitToReconStatus || '']); }
  const tx = [];
  for (const t of T('tblTracker')) {
    const d = ds(t.TrackerDate); if (!d) continue;
    const amt = num(t.TrackerAmount);
    // Wie MoneyPlan: maßgeblich sind die Aufteilungs-Tabellen (Salden stimmen so exakt mit MoneyPlan überein)
    const f = sFrom.get(t.TrackerID) || [], o = sTo.get(t.TrackerID) || [];
    if (!f.length && !o.length) continue;
    const x = { id: String(t.TrackerID), d, t: t.TrackerDetail || '', r: REF_DE[t.TrackerRef] || t.TrackerRef || '', f, o, c: t.TrackerID };
    if (ccOfTx.has(t.TrackerID)) x.cc = ccOfTx.get(t.TrackerID);
    tx.push(x);
  }

  // Standard-Zahlkonto = meistgenutztes Geldkonto der letzten 12 Monate
  const cashCats = new Set(cats.filter(c => c.cls === 2).map(c => c.id));
  const isMoney = id => cashCats.has(accounts.find(a => a.id === id)?.cat);
  const since = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10), cnt = new Map();
  for (const x of tx) if (x.d >= since) for (const [a] of x.f) if (isMoney(a)) cnt.set(a, (cnt.get(a) || 0) + 1);
  const defaultPay = [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const interestAcc = accounts.find(a => /^interest$/i.test(a.name))?.id || null;

  const meta = {
    v: 1, source: { app: 'MoneyPlan2', file: file.name, at: new Date().toISOString() },
    classes, cats, accounts, loans, recur, budgets, projects, assets, recon, rules: [],
    settings: { defaultPay, interestAcc, currency: 'EUR' }
  };
  progress('Fertig');
  return { meta, tx, stats: { accounts: accounts.length, tx: tx.length, from: tx.reduce((m, x) => x.d < m ? x.d : m, '9999'), to: tx.reduce((m, x) => x.d > m ? x.d : m, '0000') } };
}
