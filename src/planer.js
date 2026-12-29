// Vermögensplaner: Annahmen verändern und sehen, wie sich Privat, GmbH und Gesamt entwickeln.
// Gespeichert wird in meta.planer (verschlüsselt wie alles andere); Änderungen sind bis zum Speichern nur ein Entwurf.
import { app } from './app.js';
import { h, $, eur, num2, parseNum, toast, modal, monDE, cls, dDE } from './ui.js';
import { today, ym, r2, addMonths } from './model.js';
import { loanInfo } from './loans.js';
import { simulate, compareExtra } from './forecast.js';

const M = () => app.model, Vt = () => app.vault;
const clone = x => structuredClone(x);
let draft = null, draftOf = null;

// Startwerte eines Bereichs aus den Konten
function startOf(m, ent) {
  const out = { money: 0, assets: 0, other: 0, elim: 0 }; let stake = false;
  const sim = new Set(m.meta.loans.filter(l => !m.acc(l.acc)?.inactive).map(l => l.acc));
  for (const a of m.meta.accounts) {
    if (m.hasGmbH && m.ent(a.id) !== ent) continue;
    const c = m.clsOf(a.id); let v = 0;
    if (c === 2) out.money += v = m.balance(a.id);
    else if (c === 3) { v = m.balance(a.id); if (!sim.has(a.id)) out.other += v; }
    else if (c === 5) { if (m.isOwnStake(a.id)) { stake = true; continue; } out.assets += v = m.assetValue(a.id); }
    if (a.elim && m.hasGmbH) out.elim += v;
  }
  for (const k of Object.keys(out)) out[k] = r2(out[k]);
  return { ...out, stake };
}
// Überschuss pro Monat vor Darlehensraten, geschätzt aus den letzten (höchstens 12) vollen Monaten mit Buchungen
function estimate(m, ent) {
  const ms = m.months(12, ym(addMonths(today().slice(0, 8) + '01', -1))); const per = ms.map(() => ({ x: 0, used: false }));
  for (const [id, mm] of m.flows()) {
    if (m.hasGmbH && m.ent(id) !== ent) continue; const c = m.clsOf(id); if (c !== 1 && c !== 4) continue;
    ms.forEach((mon, i) => { const v = mm.get(mon); if (v) { per[i].x -= v; per[i].used = true; } });
  }
  const from = per.findIndex(p => p.used); if (from < 0) return { surplus: 0, n: 0 };
  const use = per.slice(from), avg = use.reduce((s, p) => s + p.x, 0) / use.length;
  const zins = loansOf(m).filter(x => x.l.kind === 'in' && !x.i.fixedPlan && (!m.hasGmbH || m.ent(x.l.acc) === ent)).reduce((s, x) => s + (x.i.zinsNow || 0), 0);
  return { surplus: Math.round(avg + zins), n: use.length };
}
// Startwert für das gesamte Tagesgeld: private Konten der Kategorie Sparkonten
const savings = m => Math.max(0, Math.round(m.meta.accounts.filter(a => !a.inactive && m.isMoney(a.id) && m.ent(a.id) === 'p' && /spar|tagesgeld/i.test((m.catMap().get(a.cat)?.name || '') + ' ' + a.name)).reduce((s, a) => s + m.balance(a.id), 0)));
const loansOf = m => m.meta.loans.filter(l => m.acc(l.acc) && !m.acc(l.acc).inactive).map(l => ({ l, i: loanInfo(m, l) }));

function defaults(m) {
  const ent = e => ({ surplus: estimate(m, e).surplus, yield: 1.5, tax: e === 'g' ? 30 : 26.38, growth: 0 });
  return { years: 10, p: ent('p'), g: ent('g'), dividend: 0, dividendTax: 26.38, loans: {}, once: [], cmp: { loan: null, amount: 5000, rate1: 3, until: addMonths(today(), 4), rate2: 1.5, free: 1000, total: savings(m), tax: 26.38 } };
}
function current(m) {
  const saved = m.meta.planer || null, key = JSON.stringify(saved);
  if (!draft || draftOf !== key) { const d = defaults(m); draft = { ...d, ...clone(saved || {}), p: { ...d.p, ...saved?.p }, g: { ...d.g, ...saved?.g }, cmp: { ...d.cmp, ...saved?.cmp } }; draftOf = key; }
  return draft;
}
function run(m, a, months = a.years * 12) {
  const p = startOf(m, 'p'), ents = { p: { ...p, ...a.p } }; let stake = false;
  if (m.hasGmbH) { ents.g = { ...startOf(m, 'g'), ...a.g }; stake = p.stake; }
  const loans = loansOf(m).map(({ l, i }) => { const o = a.loans[l.id] || {}; return { id: l.id, ent: m.hasGmbH ? m.ent(l.acc) : 'p', kind: l.kind, rest: i.rest, rate: l.rate, rateAfter: o.rateAfter ?? null, fixedUntil: l.fixedUntil, payment: o.payment ?? (i.fixedPlan ? null : i.payment), plan: i.fixedPlan ? i.plan : null, cap: i.sonderMax || null, now: o.now || 0, extra: o.extra || 0 }; });
  return simulate({ start: ym(today()), months, ents, stake, loans, once: a.once, dividend: m.hasGmbH ? a.dividend : 0, dividendTax: a.dividendTax });
}

const inp = (path, v, unit, label) => `<label>${label}<span class="unit"><input data-p="${path}" inputmode="decimal" value="${v === '' || v == null ? '' : num0(v)}"><i>${unit}</i></span></label>`;
const num0 = x => (+x || 0).toLocaleString('de-DE', { maximumFractionDigits: 2 });
const setPath = (o, path, v) => { const ks = path.split('.'), k = ks.pop(); let x = o; for (const q of ks) x = x[q] ??= {}; if (v === undefined) delete x[k]; else x[k] = v; };

export function planer(view) {
  const m = M(), a = current(m), scope = m.scope === 'all' && !m.hasGmbH ? 'p' : m.scope;
  const showP = scope !== 'g', showG = m.hasGmbH && scope !== 'p' || (scope === 'p' && m.hasGmbH && startOf(m, 'p').stake);
  const ls = loansOf(m).filter(x => scope === 'all' || !m.hasGmbH || m.ent(x.l.acc) === scope || (showG && m.ent(x.l.acc) === 'g'));
  const entCard = (k, title) => { const e = estimate(m, k); return `<section class="card"><h2>${title}</h2><div class="g2">
      ${inp(k + '.surplus', a[k].surplus, '€', 'Überschuss pro Monat vor Darlehensraten')}${inp(k + '.yield', a[k].yield, '%', 'Zinsen auf Guthaben')}
      ${inp(k + '.growth', a[k].growth, '%', 'Wertzuwachs Vermögenswerte')}${inp(k + '.tax', a[k].tax, '%', 'Steuer auf Zinsen')}
      ${k === 'g' ? inp('dividend', a.dividend, '€', 'Ausschüttung an dich pro Jahr') + inp('dividendTax', a.dividendTax, '%', 'Steuer auf Ausschüttung') : ''}</div>
      <p class="small muted">${e.n ? `Aus deinen Buchungen geschätzt: ${eur(e.surplus, true)} pro Monat (${e.n} Monate).` : 'Noch keine Buchungen für eine Schätzung.'}${k === 'g' ? ' <span>Bei der GmbH bitte den Überschuss nach Steuern eintragen.</span>' : ''}</p></section>`; };
  view.innerHTML = `<div class="row between wrap"><h1>Vermögensplaner</h1><div class="row"><label class="inline">Zeitraum <select id="yrs">${[5, 10, 15, 20, 30].map(y => `<option value="${y}"${y === a.years ? ' selected' : ''}>${y} Jahre</option>`).join('')}</select></label>
    <button id="rs">Zurücksetzen</button><button class="primary" id="sv">Plan speichern</button></div></div>
  <div id="res"></div>
  <h2>Annahmen</h2><div class="grid">${showP ? entCard('p', 'Privat') : ''}${showG ? entCard('g', 'GmbH') : ''}</div>
  <section class="card"><div class="row between"><h2>Darlehen</h2><a href="#darlehen">Darlehen bearbeiten</a></div>${ls.length ? `<div class="pl-loans">${ls.map(({ l, i }) => { const o = a.loans[l.id] || {}, pre = `loans.${l.id}.`; return `<div class="pl-loan"><div><b>${h(l.name)}</b><div class="small muted">${eur(i.rest)} · ${l.rate != null ? num2(l.rate) + ' %' : '0 %'}${l.fixedUntil ? ' · <span>Zinsbindung bis</span> ' + dDE(l.fixedUntil) : ''}${i.sonderMax ? ` · <span>Sonderzahlung höchstens ${eur(i.sonderMax, true)} pro Kalenderjahr</span>` : ''}</div></div>
      <div class="pl-in">${i.fixedPlan ? '<p class="small muted">Fester Tilgungsplan</p>' : inp(pre + 'payment', o.payment ?? i.payment, '€', 'Rate pro Monat')}${l.kind === 'in' ? inp(pre + 'now', o.now, '€', 'Sonderzahlung jetzt') + inp(pre + 'extra', o.extra, '€', 'Sonderzahlung jeden Dezember') : ''}${l.fixedUntil ? inp(pre + 'rateAfter', o.rateAfter, '%', 'Zins nach Zinsbindung') : ''}</div><p class="small" data-lo="${l.id}"></p></div>`; }).join('')}</div>` : '<p class="muted">Noch keine Darlehen in diesem Bereich.</p>'}</section>
  <section class="card"><div class="row between"><h2>Einmalige Beträge</h2><button id="ao">+ Betrag</button></div><div id="once"></div></section>
  <section class="card" id="cmp"><h2>Sonderzahlung oder Tagesgeld?</h2><div class="g3"><label>Darlehen<select id="cl">${ls.filter(x => x.l.kind === 'in' && !x.i.fixedPlan && x.l.rate).map(x => `<option value="${x.l.id}"${x.l.id === a.cmp.loan ? ' selected' : ''}>${h(x.l.name)} (${num2(x.l.rate)} %)</option>`).join('')}</select></label>
      ${inp('cmp.amount', a.cmp.amount, '€', 'Betrag')}${inp('cmp.total', a.cmp.total, '€', 'Tagesgeld insgesamt')}${inp('cmp.rate1', a.cmp.rate1, '%', 'Tagesgeld Neukundenzins')}<label>Gilt bis<input type="date" id="cu" value="${a.cmp.until || ''}"></label>${inp('cmp.rate2', a.cmp.rate2, '%', 'Danach')}${inp('cmp.free', a.cmp.free, '€', 'Sparerpauschbetrag pro Jahr')}</div><div id="cres"></div></section>
  <section class="card"><details id="yt"><summary>Zahlen nach Jahren</summary><div class="scroll" id="yrsT"></div></details></section>
  <p class="small muted">Modellrechnung mit gleichbleibenden Annahmen, keine Beratung. Ausgangspunkt sind deine heutigen Kontostände. Frei werdende Raten bleiben als Guthaben liegen.</p>`;

  const drawOnce = () => { $('#once').innerHTML = a.once.length ? `<table class="list">${a.once.map((o, k) => `<tr><td>${monDE(o.mon, true)}</td><td>${h(o.text)}${o.to ? ` <span class="tag">${o.to === 'g' ? 'Privat → GmbH' : 'GmbH → Privat'}</span>${o.taxed ? `<div class="small muted">${eur(-o.amt * (1 - (a.dividendTax || 0) / 100))} nach Steuern</div>` : ''}` : m.hasGmbH ? ` <span class="tag">${o.ent === 'g' ? 'GmbH' : 'Privat'}</span>` : ''}</td><td class="num ${o.to ? '' : cls(o.amt)}">${eur(o.to ? -o.amt : o.amt)}</td><td class="num"><button class="link" data-del="${k}">Löschen</button></td></tr>`).join('')}</table>` : '<p class="small muted">Zum Beispiel ein Autokauf, eine Steuererstattung oder ein neuer Kredit.</p>'; };
  const draw = () => {
    drawOnce();
    const sim = run(m, a), sv = m.meta.planer ? run(m, { ...defaults(m), ...m.meta.planer }, a.years * 12) : null;
    const pick = r => r[scope], rows = sim.rows, end = pick(rows.at(-1)), st = pick(rows[0]);
    const ids = new Set(ls.filter(x => x.l.kind === 'in').map(x => String(x.l.id))), ends = Object.entries(sim.loans).filter(([id]) => ids.has(id));
    const free = !ends.length ? '–' : ends.every(([, x]) => x.end) ? monDE(ends.map(([, x]) => x.end).sort().at(-1), true) : 'nicht im Zeitraum';
    const zins = r2(ends.reduce((s, [, x]) => s + x.zins, 0)), old = sv && pick(sv.rows.at(-1)).total;
    const warn = Object.entries(sim.short).filter(([k]) => k === scope || scope === 'all' || showG);
    $('#res').innerHTML = `<section class="card"><div class="kpis"><div><p class="label">Nettovermögen heute</p><p class="mid">${eur(st.total, true)}</p></div>
      <div><p class="label">In ${a.years} Jahren</p><p class="mid">${eur(end.total, true)}</p>${sv && Math.abs(end.total - old) >= 1 ? `<p class="small ${cls(end.total - old)}">${end.total > old ? '+' : ''}${eur(end.total - old, true)} gegenüber gespeichertem Plan</p>` : ''}</div>
      <div><p class="label">Schuldenfrei</p><p class="mid">${free}</p></div><div><p class="label">Darlehenszinsen im Zeitraum</p><p class="mid">${eur(zins, true)}</p></div></div>
      ${warn.map(([k, mon]) => `<p class="note neg">${k === 'g' ? 'GmbH' : 'Privat'}: Das Guthaben reicht ab ${monDE(mon, true)} nicht mehr aus.</p>`).join('')}
      ${chart(rows.map(r => ({ mon: r.mon, v: pick(r).total })), sv?.rows.map(r => pick(r).total))}</section>`;
    bindChart($('#res'));
    for (const el of view.querySelectorAll('[data-lo]')) { const x = sim.loans[el.dataset.lo]; el.textContent = x.end ? `Abbezahlt ${monDE(x.end, true)}, Zinsen ${eur(x.zins, true)}` : `Im Zeitraum nicht abbezahlt, Zinsen ${eur(x.zins, true)}`; }
    const yr = rows.filter((r, i) => i === 0 || r.mon.endsWith('-12') || i === rows.length - 1);
    $('#yrsT').innerHTML = `<table class="list"><tr><th>Stand</th><th class="num">Guthaben</th><th class="num">Vermögenswerte</th><th class="num">Verliehen</th><th class="num">Darlehen</th><th class="num">Nettovermögen</th></tr>${yr.map(r => { const x = pick(r); return `<tr><td>${monDE(r.mon)}</td>${[x.money, x.assets, x.lent, x.debts, x.total].map((v, i) => `<td class="num ${v < 0 && i !== 3 ? 'neg' : ''}">${i === 4 ? '<b>' + eur(v, true) + '</b>' : eur(v, true)}</td>`).join('')}</tr>`; }).join('')}</table>`;
    drawCmp();
  };
  const drawCmp = () => {
    const id = +$('#cl').value, x = ls.find(q => q.l.id === id); if (!x) { $('#cres').innerHTML = '<p class="muted">Dafür braucht es ein Darlehen mit Zinssatz und Monatsrate.</p>'; return; }
    const loan = { rest: x.i.rest, rate: x.l.rate, payment: a.loans[id]?.payment ?? x.i.payment }, c = { ...a.cmp, tax: a.p.tax, months1: a.cmp.until ? Math.max(0, (Date.parse(a.cmp.until) - Date.parse(today())) / 864e5 / 30.4375) : 0 };
    if (m.hasGmbH && m.ent(x.l.acc) === 'g') { c.tax = a.g.tax; c.free = 0; }
    const toEnd = x.l.fixedUntil ? Math.max(0, x.i.monthsToFixed) : 0;
    const hs = [[12, '12 Monate']]; if (toEnd > 12) hs.push([toEnd, 'Bis Ende der Zinsbindung']); else hs.push([60, '5 Jahre']);
    const res = hs.map(([n, t]) => ({ t, r: compareExtra(loan, a.cmp.amount, c, n) })), d = res[0].r.diff, dl = res[1].r.diff;
    const verdict = Math.abs(d) < 1 && Math.abs(dl) < 1 ? 'Beides ist praktisch gleich gut.' : d >= 0 && dl >= 0 ? 'Die Sonderzahlung bringt mehr.' : d < 0 && dl < 0 ? 'Tagesgeld bringt mehr.' : d < 0 ? 'Tagesgeld bringt im ersten Jahr mehr, auf Dauer die Sonderzahlung.' : 'Die Sonderzahlung bringt im ersten Jahr mehr, auf Dauer das Tagesgeld.';
    const cap = x.i.sonderMax;
    $('#cres').innerHTML = `${cap && a.cmp.amount > cap ? `<p class="note neg">Erlaubt sind höchstens ${eur(cap)} pro Kalenderjahr.</p>` : ''}<p class="mid">${verdict}</p><table class="list"><tr><th></th>${res.map(q => `<th class="num">${q.t}</th>`).join('')}</tr>
      <tr><td>Gesparte Darlehenszinsen</td>${res.map(q => `<td class="num">${eur(q.r.saved)}</td>`).join('')}</tr><tr><td>Tagesgeld nach Steuern</td>${res.map(q => `<td class="num">${eur(q.r.net)}</td>`).join('')}</tr>
      <tr class="sum"><td>Vorteil der Sonderzahlung</td>${res.map(q => `<td class="num ${cls(q.r.diff)}">${eur(q.r.diff)}</td>`).join('')}</tr></table>
      ${a.cmp.total > 0 ? `<p>${a.cmp.total >= a.cmp.amount ? `Nach der Sonderzahlung bleiben ${eur(a.cmp.total - a.cmp.amount, true)} auf dem Tagesgeld.` : 'So viel Tagesgeld ist nicht da.'}</p>` : ''}
      <p class="small muted">Gleichstand bei dauerhaft ${num2(x.l.rate)} % Tagesgeld, solange der Pauschbetrag reicht, sonst ${num2(x.l.rate / (1 - c.tax / 100))} %. Eine Sonderzahlung bekommst du nicht zurück: Behalte deine Notreserve.</p>`;
  };
  draw();
  if (!a.cmp.loan && $('#cl').options.length) { // teuerstes Darlehen vorschlagen
    const best = ls.filter(x => x.l.kind === 'in' && !x.i.fixedPlan && x.l.rate).sort((p, q) => q.l.rate - p.l.rate)[0]; $('#cl').value = best.l.id; drawCmp(); }

  view.oninput = e => { const p = e.target.dataset.p; if (!p) return; const raw = e.target.value.trim(), v = parseNum(raw.replace(/[%−]/g, c => c === '−' ? '-' : '')); if (isNaN(v)) return; setPath(a, p, raw === '' && p.startsWith('loans.') ? undefined : v); draw(); };
  view.onchange = null;
  $('#yrs').onchange = e => { a.years = +e.target.value; draw(); };
  $('#cu').onchange = e => { a.cmp.until = e.target.value || null; drawCmp(); };
  $('#cl').onchange = e => { a.cmp.loan = +e.target.value; drawCmp(); };
  $('#rs').onclick = () => { draft = null; planer(view); toast('Zurückgesetzt'); };
  $('#sv').onclick = async () => { const v = clone(a); draftOf = JSON.stringify(v); await Vt().saveMeta(meta => { meta.planer = v; }); toast('Gespeichert'); };
  view.onclick = e => { const k = e.target.dataset?.del; if (k != null) { a.once.splice(+k, 1); draw(); } };
  $('#ao').onclick = () => {
    const d = modal(`<h2>Einmaliger Betrag</h2><form id="of"><label>Bezeichnung<input name="t" required></label><div class="g2"><label>Monat<input type="month" name="m" value="${ym(addMonths(today(), 1))}" min="${ym(addMonths(today(), 1))}" required></label><label>Betrag<input name="a" inputmode="decimal" required></label>
      <label>Richtung<select name="s"><option value="-1">Ausgabe</option><option value="1">Einnahme</option>${m.hasGmbH ? '<option value="in">Einlage in die GmbH</option><option value="out">Ausschüttung an dich</option>' : ''}</select></label>${m.hasGmbH ? `<label id="oe">Bereich<select name="e"><option value="p">Privat</option><option value="g"${scope === 'g' ? ' selected' : ''}>GmbH</option></select></label>` : ''}</div><p class="small muted" id="oh"></p><div class="row end"><button type="button" data-close>Abbrechen</button><button class="primary">Hinzufügen</button></div></form>`);
    const f0 = $('#of', d); f0.s.onchange = () => { const v = f0.s.value, move = v === 'in' || v === 'out'; if ($('#oe', d)) $('#oe', d).hidden = move;
      $('#oh', d).textContent = v === 'in' ? 'Das Geld wechselt von Privat zur GmbH. Das Gesamtvermögen bleibt gleich.' : v === 'out' ? 'Das Geld wechselt von der GmbH zu Privat, abzüglich der Steuer auf Ausschüttung aus den Annahmen.' : ''; };
    f0.onsubmit = ev => { ev.preventDefault(); const f = ev.target, x = Math.abs(parseNum(f.a.value)); if (!x) return toast('Bitte einen Betrag eintragen', 'err'); const base = { mon: f.m.value, text: f.t.value.trim() };
      a.once.push(f.s.value === 'in' ? { ...base, ent: 'p', to: 'g', amt: -x } : f.s.value === 'out' ? { ...base, ent: 'g', to: 'p', amt: -x, taxed: true } : { ...base, ent: f.e?.value || 'p', amt: x * +f.s.value }); a.once.sort((p, q) => p.mon.localeCompare(q.mon)); d.close(); draw(); };
  };
}

// Liniendiagramm mit Achse, Fadenkreuz und Werten
function chart(pts, saved) {
  const vs = [...pts.map(p => p.v), ...(saved || [])], lo = Math.min(0, ...vs), hi = Math.max(1, ...vs);
  const raw = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(x => x * mag).find(x => x >= raw), a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
  const y = v => (100 - (v - a) / (b - a) * 100).toFixed(2), x = i => (i / (pts.length - 1) * 100).toFixed(2), path = arr => arr.map((v, i) => x(i) + ',' + y(v)).join(' ');
  const ticks = []; for (let t = a; t <= b + step / 2; t += step) ticks.push(t);
  const yrs = pts.map((p, i) => ({ i, mon: p.mon })).filter(p => p.mon.endsWith('-01')), every = Math.ceil(yrs.length / 6);
  const short = v => Math.abs(b) >= 1e6 || Math.abs(a) >= 1e6 ? (v / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' Mio.' : (v / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Tsd.';
  const data = h(JSON.stringify(pts.map((p, i) => [p.mon, p.v, saved?.[i] ?? null])));
  return `<div class="pl-chart" data-pts="${data}"><div class="pl-y">${ticks.map(t => `<span style="top:${y(t)}%">${short(t)}</span>`).join('')}</div>
    <div class="pl-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Nettovermögen im Zeitverlauf">${ticks.map(t => `<line class="${Math.abs(t) < step / 1000 ? 'zero' : ''}" x1="0" x2="100" y1="${y(t)}" y2="${y(t)}"/>`).join('')}${saved ? `<polyline class="old" points="${path(saved)}"/>` : ''}<polyline points="${path(pts.map(p => p.v))}"/></svg><i class="pl-x" hidden></i><div class="pl-tip" hidden></div></div>
    <div class="pl-years">${yrs.filter((_, k) => k % every === 0).map(p => `<span style="left:${x(p.i)}%">${p.mon.slice(0, 4)}</span>`).join('')}</div></div>
    <p class="small muted pl-leg"><span><i></i>Nettovermögen</span>${saved ? '<span><i class="old"></i>Gespeicherter Plan</span>' : ''}</p>`;
}
function bindChart(root) {
  const c = $('.pl-chart', root), plot = $('.pl-plot', c), pts = JSON.parse(c.dataset.pts), tip = $('.pl-tip', c), xl = $('.pl-x', c);
  plot.onpointermove = plot.onpointerdown = e => {
    const r = plot.getBoundingClientRect(), i = Math.max(0, Math.min(pts.length - 1, Math.round((e.clientX - r.left) / r.width * (pts.length - 1)))), [mon, v, o] = pts[i], pc = i / (pts.length - 1) * 100;
    xl.hidden = tip.hidden = false; xl.style.left = pc + '%'; tip.style.left = pc + '%'; tip.style.transform = `translateX(${pc > 50 ? 'calc(-100% - 8px)' : '8px'})`;
    tip.innerHTML = `<b>${eur(v, true)}</b><span>${monDE(mon, true)}</span>${o != null ? `<span>Gespeicherter Plan: ${eur(o, true)}</span>` : ''}`;
  };
  plot.onpointerleave = () => { xl.hidden = tip.hidden = true; };
}

// ---------- Darlehen aus CSV-Datei übernehmen ----------
// Spalten (Semikolon, UTF-8): Name;Bereich;Gläubiger;Restschuld;Stand;Sollzins;Rate;Ratentag;Zinsbindung;Sonderzahlung Dezember;Notiz;Ursprungsbetrag;Sondertilgung %
export function parseLoanCsv(text) {
  const rows = text.replace(/^\ufeff/, '').split(/\r?\n/).filter(x => x.trim()).map(x => x.split(';').map(c => c.trim().replace(/^"|"$/g, '')));
  const head = (rows.shift() || []).map(x => x.toLowerCase()), col = k => head.indexOf(k.toLowerCase());
  if (col('Name') < 0 || col('Restschuld') < 0) throw new Error('Die Datei braucht mindestens die Spalten Name und Restschuld.');
  const iso = s => { const q = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s || ''); return q ? `${q[3]}-${q[2].padStart(2, '0')}-${q[1].padStart(2, '0')}` : /^\d{4}-\d\d-\d\d$/.test(s || '') ? s : null; };
  const out = rows.map(r => { const g = k => col(k) < 0 ? '' : r[col(k)] || ''; const n = k => { const v = g(k); if (v === '') return null; const x = parseNum(v); if (isNaN(x)) throw new Error(`„${v}“ ist keine Zahl (${k}, ${g('Name')}).`); return x; };
    return { name: g('Name'), ent: /gmbh/i.test(g('Bereich')) ? 'g' : 'p', bank: g('Gläubiger'), rest: n('Restschuld'), asOf: iso(g('Stand')) || today(), rate: n('Sollzins'), payment: n('Rate'), payDay: n('Ratentag'), fixedUntil: iso(g('Zinsbindung')), extra: n('Sonderzahlung Dezember'), amount: n('Ursprungsbetrag'), extraPct: n('Sondertilgung %'), note: g('Notiz') }; }).filter(x => x.name && x.rest);
  if (!out.length) throw new Error('In der Datei stehen keine Darlehen.');
  return out;
}
export async function importLoans(file) {
  const m = M(); let list; try { list = parseLoanCsv(await file.text()); } catch (e) { return toast(e.message, 'err'); }
  if (list.some(x => x.ent === 'g') && !m.hasGmbH) return toast('Die Datei enthält GmbH-Darlehen, der Bereich GmbH ist aber noch nicht eingerichtet.', 'err');
  const have = m.meta.loans.filter(l => l.kind === 'in' && m.acc(l.acc));
  const guess = x => have.filter(l => !m.hasGmbH || m.ent(l.acc) === x.ent).find(l => l.name.toLowerCase() === x.name.toLowerCase() || (x.rate == null || l.rate == null || Math.abs(l.rate - x.rate) < 0.005) && Math.abs(Math.abs(m.balance(l.acc)) - x.rest) < x.rest * 0.03);
  const d = modal(`<h2>Darlehen übernehmen</h2><p class="small muted">Vorhandene Darlehen werden nur ergänzt: Leere Felder bekommen den Wert aus der Datei, Kontostände und Buchungen bleiben unverändert.</p><form id="li">${list.map((x, k) => { const g = guess(x); return `<section class="card"><b>${h(x.name)}</b>${m.hasGmbH ? ` <span class="tag">${x.ent === 'g' ? 'GmbH' : 'Privat'}</span>` : ''}<p class="small muted">${eur(x.rest)} · ${num2(x.rate || 0)} %${x.payment ? ' · ' + eur(x.payment) : ''}</p>
    <label>Übernehmen als<select name="s${k}"><option value="new"${g ? '' : ' selected'}>Neues Darlehen anlegen</option><option value="skip">Nicht übernehmen</option>${have.filter(l => !m.hasGmbH || m.ent(l.acc) === x.ent).map(l => `<option value="${l.id}"${g === l ? ' selected' : ''}>${h(l.name)} (${eur(Math.abs(m.balance(l.acc)))})</option>`).join('')}</select></label></section>`; }).join('')}<div class="row end"><button type="button" data-close>Abbrechen</button><button class="primary">Übernehmen</button></div></form>`, { wide: true });
  $('#li', d).onsubmit = async e => {
    e.preventDefault(); const sel = list.map((_, k) => e.target['s' + k].value), used = sel.filter(s => s !== 'new' && s !== 'skip');
    if (new Set(used).size < used.length) return toast('Zwei Zeilen zeigen auf dasselbe Darlehen.', 'err');
    try {
      await Vt().saveMeta(meta => { list.forEach((x, k) => {
        if (sel[k] === 'skip') return;
        let l = meta.loans.find(q => String(q.id) === sel[k]);
        const v = { bank: x.bank, rate: x.rate, payment: x.payment, payDay: x.payDay, fixedUntil: x.fixedUntil, note: x.note, amount: x.amount, extraPct: x.extraPct };
        if (l) { for (const [f, w] of Object.entries(v)) if (w != null && w !== '' && (l[f] == null || l[f] === '')) l[f] = w; }
        else { const acc = addLoanAccount(meta, { kind: 'in', ent: x.ent, name: x.name, ob: -x.rest, date: x.asOf });
          l = { id: Math.max(0, ...meta.loans.map(q => +q.id || 0)) + 1, acc, name: x.name, kind: 'in', start: null, ...v }; meta.loans.push(l); }
        if (x.extra && meta.planer) { meta.planer.loans ??= {}; (meta.planer.loans[l.id] ??= {}).extra ??= x.extra; }
        else if (x.extra) { const p = clone(defaults(m)); p.loans[l.id] = { extra: x.extra }; meta.planer = p; }
      }); });
      d.close(); toast('Gespeichert');
    } catch (err) { toast(err.message, 'err'); }
  };
}
// Neues Konto für ein Darlehen in der passenden Kategorie anlegen
export function addLoanAccount(meta, { kind, ent, name, ob, date }) {
  const inEnt = c => c.cls === 3 && (c.ent || 'p') === ent;
  const cat = meta.cats.find(c => inEnt(c) && (kind === 'in' ? /aufgenommen|darlehen/i.test(c.name) : /verliehen/i.test(c.name))) || meta.cats.find(inEnt) || meta.cats.find(c => c.cls === 3);
  if (!cat) throw new Error('Es gibt noch keine Kategorie für Darlehen.');
  const id = Math.max(0, ...meta.accounts.map(a => a.id)) + 1;
  meta.accounts.push({ id, cat: cat.id, ent, name, inactive: false, ob, obDate: date, iban: '', bic: '' });
  return id;
}
