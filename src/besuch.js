// Besuch / Entertaining: Besuche planen – Checkliste, Essensplan, Einkaufsliste, Infos zu den Gästen.
// Alles liegt verschlüsselt im Tresor-Dokument "guests":
// { visits: {id: Besuch}, dishes: {id: Gericht}, settings: { template: {phase: [Text]} | null, accs: [Konto-IDs] | null } }
// Besuch: { id, title, from, to, guests, people, rooms, travel, food, notes, budget, check:[{id, ph, de, en, text, done}],
//           meals: {"JJJJ-MM-TT_slot": {dish, kind, cook, ings:[], note}}, shop:[{id, text, cat, done, src}] }
// Die Oberfläche ist zweisprachig (lang()), deshalb data-raw: die globale Übersetzung lässt diese Bereiche in Ruhe.
import { app } from './app.js';
import { h, $, $$, toast, modal, confirmBox, eur } from './ui.js';
import { lang } from './i18n.js';
import { newId } from './vault.js';

const L = (de, en) => lang() === 'en' ? en : de;
const Vt = () => app.vault;
const DAY = 864e5;
const pad = n => String(n).padStart(2, '0');
const iso = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const ms = s => +new Date(s + 'T12:00:00');
const addD = (s, n) => iso(ms(s) + n * DAY);
const todayS = () => iso(Date.now());
const diff = (a, b) => Math.round((ms(a) - ms(b)) / DAY); // a − b in Tagen
const loc = () => lang() === 'en' ? 'en-GB' : 'de-DE';
const dShort = s => new Date(ms(s)).toLocaleDateString(loc(), { weekday: 'short', day: 'numeric', month: 'short' });
const dLong = s => new Date(ms(s)).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
const range = v => v.from === v.to ? dShort(v.from) : `${dShort(v.from)} – ${dShort(v.to)}`;
const days = v => { const out = []; for (let d = v.from; d <= v.to && out.length < 31; d = addD(d, 1)) out.push(d); return out; };
const opt = (v, cur, label) => `<option value="${h(v)}"${String(v) === String(cur) ? ' selected' : ''}>${h(label)}</option>`;
const empty = () => ({ visits: {}, dishes: {}, settings: {} });

export const guestsDoc = () => Vt()?.docs.get('guests')?.obj || null;
const G = () => guestsDoc() || empty();
const visits = () => Object.values(G().visits || {}).filter(Boolean).sort((a, b) => a.from < b.from ? -1 : 1);
const visit = id => G().visits?.[id] || null;
const dishes = () => Object.values(G().dishes || {}).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));

let queue = Promise.resolve();
function save(fn) {
  queue = queue.then(() => Vt().mutate('guests', o => { for (const k of ['visits', 'dishes', 'settings']) o[k] = o[k] || {}; return fn(o); }, empty))
    .then(() => Vt().emit('guests'))
    .catch(e => { console.error(e); toast(L('Speichern fehlgeschlagen: ', 'Could not save: ') + e.message, 'err'); Vt().emit('guests'); });
  return queue;
}
const saveV = (id, fn) => save(o => { const v = o.visits[id]; if (!v) return false; fn(v, o); });

// ---------- Vorlage: woran man bei Besuch denken muss ----------
export const PHASES = [
  { k: 'w3', off: 21, de: '2–3 Wochen vorher', en: '2–3 weeks before' },
  { k: 'w1', off: 7, de: '1 Woche vorher', en: '1 week before' },
  { k: 'd2', off: 2, de: '2–3 Tage vorher', en: '2–3 days before' },
  { k: 'd0', off: 0, de: 'Am Ankunftstag', en: 'On arrival day' },
  { k: 'dur', off: null, de: 'Während des Besuchs', en: 'During the visit' },
  { k: 'aft', off: -1, de: 'Danach', en: 'Afterwards' }
];
const PH = k => PHASES.find(p => p.k === k) || PHASES[0];
const DEF = {
  w3: [
    ['Termine bestätigen: Ankunft und Abreise (Tag und Uhrzeit)', 'Confirm dates: arrival and departure (day and time)'],
    ['Allergien, Unverträglichkeiten, Ernährung, Vorlieben erfragen', 'Ask about allergies, intolerances, diet, likes and dislikes'],
    ['Anreise klären: Auto, Zug oder Flug? Abholung nötig?', 'Sort out travel: car, train or flight? Pick-up needed?'],
    ['Schlafplätze planen: wer schläft wo, genug Betten/Luftmatratzen?', 'Plan sleeping: who sleeps where, enough beds/air mattresses?'],
    ['Kalender prüfen: Arbeit, Schule, Termine der Kinder', 'Check the calendar: work, school, kids’ activities'],
    ['Urlaub oder freie Tage nehmen, falls nötig', 'Book time off work if needed'],
    ['Ausflüge und Unternehmungen planen, Tickets/Restaurant reservieren', 'Plan outings and activities, book tickets/restaurants'],
    ['Kommen Kinder mit? Hochstuhl, Reisebett, Spielsachen besorgen', 'Are kids coming? Sort high chair, travel cot, toys'],
    ['Budget für den Besuch festlegen', 'Set a budget for the visit']
  ],
  w1: [
    ['Essensplan für jeden Tag machen (Tab „Essen“)', 'Plan meals for every day (Meals tab)'],
    ['Einkaufsliste schreiben', 'Write the shopping list'],
    ['Großeinkauf: Getränke, Vorrat, Haltbares (oder online bestellen)', 'Big shop: drinks, pantry, long-life items (or order online)'],
    ['Bettwäsche und Handtücher: genug da und gewaschen?', 'Bedding and towels: enough sets, all washed?'],
    ['Gästebad: Zahnbürste, Shampoo, Toilettenpapier, Seife auffüllen', 'Guest bathroom: spare toothbrush, shampoo, toilet paper, soap'],
    ['Getränke: Wasser, Saft, Kaffee, Tee, Milch, Wein/Bier', 'Drinks: water, juice, coffee, tea, milk, wine/beer'],
    ['Gästezimmer und Bad gründlich putzen', 'Deep clean guest room and bathroom'],
    ['Platz im Schrank, Kleiderbügel und Haken freimachen', 'Clear wardrobe space, hangers and hooks'],
    ['Gerichte vorkochen und einfrieren, die vorbereitet werden können', 'Cook and freeze dishes that can be made ahead'],
    ['Eingang, Garten und Auto aufräumen', 'Tidy entrance, garden and car']
  ],
  d2: [
    ['Frische Lebensmittel einkaufen', 'Buy fresh food'],
    ['Betten frisch beziehen', 'Make up beds with fresh linen'],
    ['Handtücher bereitlegen (Dusch- und Handtuch pro Gast)', 'Put out towels (bath and hand towel per guest)'],
    ['Küche und Kühlschrank aufräumen – Platz schaffen', 'Clear kitchen and fridge – make space'],
    ['Erstes Essen bei Ankunft planen (etwas Einfaches)', 'Plan the first meal on arrival (keep it easy)'],
    ['WLAN-Passwort aufschreiben', 'Write down the Wi-Fi password'],
    ['Ersatz-Ladekabel und Steckdosenadapter bereitlegen', 'Put out spare chargers and plug adapters'],
    ['Zerbrechliches wegräumen, falls kleine Kinder kommen', 'Put fragile things away if small kids are coming']
  ],
  d0: [
    ['Kurz durchsaugen und aufräumen', 'Quick tidy and vacuum'],
    ['Bad: sauber, frische Handtücher, Klopapier, Handseife', 'Bathroom: clean, fresh towels, toilet paper, hand soap'],
    ['Willkommen im Zimmer: Wasser, Snacks, WLAN-Karte, ggf. Schlüssel', 'Welcome in the room: water, snacks, Wi-Fi card, spare key'],
    ['Gästezimmer heizen bzw. lüften', 'Heat or air the guest room'],
    ['Blumen oder Kerzen', 'Flowers or candles'],
    ['Essen für die Ankunft vorbereiten', 'Get the arrival meal ready'],
    ['Abholung: Bahnhof/Flughafen, Uhrzeit prüfen, tanken', 'Pick-up: station/airport, check the time, fill up the car']
  ],
  dur: [
    ['Jeden Abend: Essen und Einkauf für morgen prüfen', 'Every evening: check meals and shopping for tomorrow'],
    ['Spülmaschine und Wäsche täglich laufen lassen', 'Run dishwasher and laundry every day'],
    ['Fotos machen', 'Take photos'],
    ['Kassenbons aufheben (in Finanzen unter Entertaining buchen)', 'Keep receipts (book them in Finances under Entertaining)']
  ],
  aft: [
    ['Bettwäsche und Handtücher waschen', 'Wash bedding and towels'],
    ['Gästezimmer putzen und wieder einräumen', 'Clean and reset the guest room'],
    ['Reste einfrieren oder verbrauchen', 'Freeze or use up leftovers'],
    ['Ausgaben in Finanzen buchen', 'Book the expenses in Finances'],
    ['Notieren, was gut ankam und was nicht (Tab „Infos“)', 'Note what went down well and what didn’t (Info tab)'],
    ['Fotos schicken und Danke sagen', 'Send photos and say thank you']
  ]
};
const template = () => {
  const t = G().settings?.template;
  return Object.fromEntries(PHASES.map(p => [p.k, t?.[p.k] ? t[p.k].map(text => ({ text })) : DEF[p.k].map(([de, en]) => ({ de, en }))]));
};
const itemText = x => x.text || L(x.de, x.en);
const dueOf = (v, ph) => { const p = PH(ph); return p.off === null ? v.from : p.off < 0 ? addD(v.to, -p.off) : addD(v.from, -p.off); };

// ---------- Kennzahlen ----------
const prog = v => { const c = v.check || []; return { done: c.filter(x => x.done).length, all: c.length }; };
const SLOTS = [['b', 'Frühstück', 'Breakfast'], ['l', 'Mittagessen', 'Lunch'], ['c', 'Kaffee & Kuchen', 'Afternoon tea'], ['d', 'Abendessen', 'Dinner']];
const KINDS = [['home', 'Wir kochen', 'We cook'], ['guest', 'Gäste kochen', 'Guests cook'], ['out', 'Essen gehen', 'Eating out'], ['take', 'Bestellen', 'Takeaway'], ['left', 'Reste', 'Leftovers'], ['none', 'Nicht da / entfällt', 'Not home / skip']];
const kindName = k => { const x = KINDS.find(z => z[0] === k); return x ? L(x[1], x[2]) : ''; };
const mealsPlanned = v => Object.values(v.meals || {}).filter(m => m && (m.dish || m.kind !== 'home')).length;
const status = v => { const t = todayS(); return v.to < t ? 'past' : v.from <= t ? 'now' : 'next'; };
const nextVisit = () => visits().find(v => v.to >= todayS()) || null;
// was jetzt dran ist: offene Punkte, deren Zeitpunkt erreicht ist (oder in den nächsten 3 Tagen kommt)
const dueNow = v => (v.check || []).filter(x => !x.done && x.ph !== 'dur' && diff(dueOf(v, x.ph), todayS()) <= 3);

export function summary() {
  const v = nextVisit();
  if (!v) return L('Kein Besuch geplant', 'No visit planned');
  const n = diff(v.from, todayS()), p = prog(v);
  const when = status(v) === 'now' ? L('gerade da', 'here now') : n === 1 ? L('morgen', 'tomorrow') : L(`in ${n} Tagen`, `in ${n} days`);
  return `${v.title} · ${when} · ${L(`${p.done}/${p.all} erledigt`, `${p.done}/${p.all} done`)}`;
}

// ---------- Übersicht ----------
function visitCard(v) {
  const p = prog(v), st = status(v), n = diff(v.from, todayS()), d = days(v).length;
  const when = st === 'past' ? L('vorbei', 'over') : st === 'now' ? L('gerade da', 'here now') : n === 0 ? L('heute', 'today') : n === 1 ? L('morgen', 'tomorrow') : L(`in ${n} Tagen`, `in ${n} days`);
  const due = st === 'past' ? [] : dueNow(v);
  return `<a class="gv-card ${st}" href="#besuch/v/${h(v.id)}"><span class="gv-when">${h(when)}</span><b>${h(v.title)}</b>
    <small>${h(range(v))} · ${L(`${d} ${d === 1 ? 'Tag' : 'Tage'}`, `${d} day${d === 1 ? '' : 's'}`)}${v.people ? ' · ' + L(`${v.people} am Tisch`, `${v.people} at the table`) : ''}</small>
    <span class="hh-bar"><span style="width:${p.all ? Math.round(p.done / p.all * 100) : 0}%"></span></span>
    <small>${L(`${p.done} von ${p.all} erledigt`, `${p.done} of ${p.all} done`)} · ${L(`${mealsPlanned(v)} von ${d * SLOTS.length} Mahlzeiten geplant`, `${mealsPlanned(v)} of ${d * SLOTS.length} meals planned`)}${(v.shop || []).filter(x => !x.done).length ? ' · ' + L(`${(v.shop || []).filter(x => !x.done).length} zu kaufen`, `${(v.shop || []).filter(x => !x.done).length} to buy`) : ''}</small>
    ${due.length ? `<small class="gv-due">${L(`Jetzt dran: ${due.length}`, `To do now: ${due.length}`)} – ${h(itemText(due[0]))}${due.length > 1 ? ' …' : ''}</small>` : ''}</a>`;
}
export function list(view) {
  const all = visits(), up = all.filter(v => status(v) !== 'past'), past = all.filter(v => status(v) === 'past').reverse();
  view.innerHTML = `<div data-raw class="hh gv">
    <div class="row between"><h1>${L('Besuch', 'Entertaining')}</h1><button class="primary" type="button" data-act="new">+ ${L('Besuch planen', 'Plan a visit')}</button></div>
    ${up.length ? `<div class="gv-cards">${up.map(visitCard).join('')}</div>` : `<div class="note"><p>${L('Kein Besuch geplant. Leg einen an – die Checkliste mit allem, woran man denken muss, ist schon dabei.', 'No visit planned. Add one – it comes with a checklist of everything to remember.')}</p><button class="primary" type="button" data-act="new">+ ${L('Besuch planen', 'Plan a visit')}</button></div>`}
    ${past.length ? `<h2>${L('Frühere Besuche', 'Past visits')}</h2><div class="gv-cards">${past.map(visitCard).join('')}</div>` : ''}
  </div>`;
  view.onclick = e => { if (e.target.closest('[data-act=new]')) visitForm(); };
}

// ---------- Einzelner Besuch ----------
const TABS = [['plan', 'Checkliste', 'Checklist'], ['essen', 'Essen', 'Meals'], ['einkauf', 'Einkauf', 'Shopping'], ['infos', 'Infos', 'Info']];
let focusAfter = null;
export function visitView(view, [id, tab]) {
  const v = visit(id);
  if (!v) { view.innerHTML = `<div class="note" data-raw>${L('Diesen Besuch gibt es nicht mehr.', 'This visit no longer exists.')} <a href="#besuch">${L('Zur Übersicht', 'Back to overview')}</a></div>`; return; }
  tab = TABS.some(t => t[0] === tab) ? tab : 'plan';
  const p = prog(v), st = status(v), n = diff(v.from, todayS());
  const when = st === 'past' ? L('vorbei', 'over') : st === 'now' ? L('gerade da', 'here now') : n === 0 ? L('heute', 'today') : n === 1 ? L('morgen', 'tomorrow') : L(`in ${n} Tagen`, `in ${n} days`);
  const open = (v.shop || []).filter(x => !x.done).length;
  view.innerHTML = `<div data-raw class="hh gv">
    <p class="small"><a href="#besuch">‹ ${L('Alle Besuche', 'All visits')}</a></p>
    <section class="hero hh-hero gv-hero"><div><p class="label">${h(range(v))} · ${h(when)}</p><h1>${h(v.title)}</h1>
      <p class="lead">${[v.guests, v.people ? L(`${v.people} am Tisch`, `${v.people} at the table`) : ''].filter(Boolean).map(h).join(' · ') || `<button class="link" type="button" data-act="info">${L('Gäste eintragen', 'Add guests')}</button>`}</p></div>
      <div class="gv-pct"><b>${p.all ? Math.round(p.done / p.all * 100) : 0}%</b><small>${L('vorbereitet', 'ready')}</small></div></section>
    <div class="seg gv-tabs">${TABS.map(([k, de, en]) => `<button type="button" data-tab="${k}" class="${k === tab ? 'on' : ''}">${L(de, en)}${k === 'einkauf' && open ? ` (${open})` : ''}</button>`).join('')}</div>
    <div id="gvbody"></div></div>`;
  const body = $('#gvbody', view);
  ({ plan: planTab, essen: mealsTab, einkauf: shopTab, infos: infoTab })[tab](body, v);
  view.onclick = e => {
    const t = e.target.closest('[data-tab]'); if (t) { location.hash = `#besuch/v/${v.id}/${t.dataset.tab}`; return; }
    if (e.target.closest('[data-act=info]')) { location.hash = `#besuch/v/${v.id}/infos`; return; }
    body._click?.(e);
  };
  if (focusAfter) { const f = $('#' + focusAfter, view); focusAfter = null; f?.focus(); }
}

// Checkliste, nach Zeitpunkt gruppiert
function planTab(el, v) {
  const t = todayS(), by = {};
  for (const x of v.check || []) (by[x.ph] ||= []).push(x);
  const now = status(v) !== 'past' ? dueNow(v) : [];
  el.innerHTML = `${now.length ? `<div class="gv-now"><b>${L('Jetzt dran', 'Up next')}</b><ul>${now.slice(0, 6).map(x => chk(x)).join('')}</ul></div>` : ''}
    ${PHASES.map(p => {
      const items = by[p.k] || [], due = dueOf(v, p.k), dn = items.filter(x => x.done).length, late = p.off !== null && due < t && dn < items.length && status(v) !== 'past';
      const whenTxt = p.k === 'dur' ? range(v) : (p.off >= 0 ? L('bis ', 'by ') : L('ab ', 'from ')) + dShort(due);
      return `<section class="hh-rt gv-ph${dn === items.length && items.length ? ' ok' : ''}${late ? ' late' : ''}" data-ph="${p.k}">
        <div class="hh-rth"><span><small>${h(whenTxt)}${late ? ' · ' + L('überfällig', 'overdue') : ''}</small><b>${L(p.de, p.en)}</b></span><span class="muted small">${dn}/${items.length}</span></div>
        <ul>${items.map(x => chk(x, true)).join('')}</ul>
        <form class="gv-add" data-addph="${p.k}"><input id="gva-${p.k}" name="t" maxlength="120" placeholder="${h(L('+ Punkt hinzufügen', '+ Add item'))}" aria-label="${h(L('Punkt hinzufügen', 'Add item'))}"><button type="submit">${L('Hinzufügen', 'Add')}</button></form>
      </section>`;
    }).join('')}`;
  el._click = e => {
    const del = e.target.closest('[data-del]');
    if (del) { const cid = del.dataset.del; saveV(v.id, w => { w.check = (w.check || []).filter(x => x.id !== cid); }); return; }
    const c = e.target.closest('[data-chk]'); if (!c) return;
    const on = !c.classList.contains('on'); $$(`[data-chk="${c.dataset.chk}"]`, el).forEach(b => b.classList.toggle('on', on));
    saveV(v.id, w => { const x = (w.check || []).find(y => y.id === c.dataset.chk); if (x) x.done = on; });
  };
  el.onsubmit = e => {
    const f = e.target.closest('[data-addph]'); if (!f) return; e.preventDefault();
    const text = f.t.value.trim(); if (!text) return;
    focusAfter = 'gva-' + f.dataset.addph; save(o => { const w = o.visits[v.id]; if (w) (w.check ||= []).push({ id: newId('c'), ph: f.dataset.addph, text, done: false }); });
  };
}
const chk = (x, del) => `<li class="gv-li"><button class="hh-chk${x.done ? ' on' : ''}" type="button" data-chk="${h(x.id)}" aria-pressed="${!!x.done}"><i></i><span>${h(itemText(x))}</span></button>${del ? `<button class="gv-x" type="button" data-del="${h(x.id)}" aria-label="${h(L('Entfernen', 'Remove'))}">×</button>` : ''}</li>`;

// Essensplan: Tage × Mahlzeiten
function mealsTab(el, v) {
  const M = v.meals || {};
  el.innerHTML = `<p class="muted small">${L('Tippe auf eine Mahlzeit, um sie zu planen. Zutaten landen auf Wunsch direkt auf der Einkaufsliste.', 'Tap a meal to plan it. Ingredients can go straight onto the shopping list.')}</p>
    <div class="gv-days">${days(v).map(d => `<section class="card gv-day"><h3>${h(dLong(d))}</h3>${SLOTS.map(([s, de, en]) => {
      const m = M[d + '_' + s];
      return `<button type="button" class="gv-meal${m ? ' set ' + h(m.kind || 'home') : ''}" data-meal="${d}_${s}"><small>${L(de, en)}</small><span>${m ? h(m.dish || kindName(m.kind)) + (m.dish && m.kind && m.kind !== 'home' ? ` <em>${h(kindName(m.kind))}</em>` : '') + (m.cook ? ` <em>· ${h(m.cook)}</em>` : '') : '<span class="muted">+</span>'}</span></button>`;
    }).join('')}</section>`).join('')}</div>`;
  el._click = e => { const b = e.target.closest('[data-meal]'); if (b) mealForm(v, b.dataset.meal); };
}

function mealForm(v, key) {
  const [d, s] = key.split('_'), m = v.meals?.[key] || null, sl = SLOTS.find(x => x[0] === s);
  const dd = modal(`<form data-raw id="gvf"><h2>${L(sl[1], sl[2])} · ${h(dShort(d))}</h2>
    <label>${L('Gericht', 'Dish')}<input name="dish" list="gvdl" maxlength="80" value="${h(m?.dish || '')}" placeholder="${h(L('z. B. Lasagne', 'e.g. Lasagne'))}"><datalist id="gvdl">${dishes().map(x => `<option value="${h(x.name)}">`).join('')}</datalist></label>
    <p class="small gv-hint" id="gvhint" hidden></p>
    <div class="g2"><label>${L('Wie', 'How')}<select name="kind">${KINDS.map(([k, de, en]) => opt(k, m?.kind || 'home', L(de, en))).join('')}</select></label>
    <label>${L('Wer kocht / kümmert sich', 'Who cooks / is in charge')}<input name="cook" maxlength="30" value="${h(m?.cook || '')}"></label></div>
    <label>${L('Zutaten – eine pro Zeile', 'Ingredients – one per line')}<textarea name="ings" rows="6">${h((m?.ings || []).join('\n'))}</textarea></label>
    <label class="row gv-cb"><input type="checkbox" name="shop" checked> ${L('Fehlende Zutaten auf die Einkaufsliste', 'Add missing ingredients to the shopping list')}</label>
    <label>${L('Notiz', 'Note')}<input name="note" maxlength="120" value="${h(m?.note || '')}"></label>
    <div class="row between"><div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div>${m ? `<button type="button" class="danger" id="gvdel">${L('Leeren', 'Clear')}</button>` : ''}</div></form>`);
  const f = $('#gvf', dd);
  const hint = () => {
    const x = dishes().find(z => z.name.toLowerCase() === f.dish.value.trim().toLowerCase());
    if (x && !f.ings.value.trim() && x.ings?.length) f.ings.value = x.ings.join('\n');
    const prev = (x?.served || []).filter(s2 => !(s2.v === v.id && s2.k === key)).slice(-3);
    $('#gvhint', dd).hidden = !prev.length;
    if (prev.length) $('#gvhint', dd).textContent = L('Schon serviert: ', 'Served before: ') + prev.map(s2 => `${dShort(s2.d)} (${s2.t})`).join(', ');
  };
  f.dish.addEventListener('change', hint); f.dish.addEventListener('input', () => { if (dishes().some(z => z.name.toLowerCase() === f.dish.value.trim().toLowerCase())) hint(); });
  if (m?.dish) hint();
  f.onsubmit = e => {
    e.preventDefault();
    const dish = f.dish.value.trim(), kind = f.kind.value, ings = f.ings.value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 40);
    const body = { dish, kind, cook: f.cook.value.trim(), ings, note: f.note.value.trim() }, addShop = f.shop.checked;
    save(o => {
      const w = o.visits[v.id]; if (!w) return false;
      (w.meals ||= {})[key] = body;
      if (dish && (kind === 'home' || kind === 'guest')) { // Gericht merken (mit Zutaten und wann es wem serviert wurde)
        let x = Object.values(o.dishes).find(z => z.name.toLowerCase() === dish.toLowerCase());
        if (!x) { x = { id: newId('g'), name: dish, ings: [], served: [] }; o.dishes[x.id] = x; }
        if (ings.length) x.ings = ings;
        x.served = (x.served || []).filter(s2 => !(s2.v === v.id && s2.k === key)).concat({ v: v.id, k: key, d, t: w.title });
      }
      if (addShop) {
        const have = new Set((w.shop || []).filter(x => !x.done).map(x => x.text.toLowerCase()));
        for (const i of ings) if (!have.has(i.toLowerCase())) { (w.shop ||= []).push({ id: newId('i'), text: i, cat: guessCat(i), done: false, src: dish }); have.add(i.toLowerCase()); }
      }
    });
    dd.close();
  };
  $('#gvdel', dd)?.addEventListener('click', () => { saveV(v.id, w => { delete w.meals[key]; }); dd.close(); });
}

// Einkaufsliste, nach Bereichen im Laden
const CATS = [['veg', 'Obst & Gemüse', 'Fruit & veg'], ['bread', 'Brot & Backwaren', 'Bread & bakery'], ['dairy', 'Kühlregal & Käse', 'Dairy & chilled'], ['meat', 'Fleisch & Fisch', 'Meat & fish'],
  ['pantry', 'Vorrat', 'Pantry'], ['frozen', 'Tiefkühl', 'Frozen'], ['drinks', 'Getränke', 'Drinks'], ['home', 'Drogerie & Haushalt', 'Toiletries & household'], ['other', 'Sonstiges', 'Other']];
const KW = {
  veg: /apfel|äpfel|apple|banan|birne|pear|beere|berr|traube|grape|zitron|lemon|lime|orange|salat|lettuce|tomat|gurke|cucumber|paprika|pepper|zwiebel|onion|knoblauch|garlic|kartoffel|potato|karotte|möhre|carrot|brokkoli|broccoli|zucchini|pilz|mushroom|champignon|lauch|leek|spinat|spinach|kräuter|herb|petersilie|parsley|basilikum|basil|avocado|obst|fruit|gemüse|veg|kohl|cabbage|ingwer|ginger|mango|melone|melon/i,
  bread: /brot|bread|brötchen|roll|toast|baguette|croissant|kuchen|cake|wrap|tortilla|bagel|brezel|pretzel/i,
  dairy: /milch|milk|käse|cheese|joghurt|yog|butter|sahne|cream|quark|ei\b|eier|egg|mozzarella|parmesan|feta|schmand|crème|creme|margarine/i,
  meat: /fleisch|meat|hähnchen|huhn|chicken|rind|beef|schwein|pork|hack|mince|wurst|sausage|schinken|ham|speck|bacon|lachs|salmon|fisch|fish|garnel|prawn|shrimp|lamm|lamb|pute|turkey|salami/i,
  frozen: /tiefkühl|frozen|eis\b|ice cream|pommes|fries/i,
  drinks: /wasser|water|saft|juice|wein|wine|bier|beer|cola|limo|sprudel|kaffee|coffee|tee\b|tea\b|sekt|prosecco|gin|whisk|vodka|tonic/i,
  home: /klopapier|toilet|zahnbürst|toothbrush|zahnpast|toothpaste|shampoo|seife|soap|spülmittel|washing|tabs|serviett|napkin|alufolie|foil|müllbeut|bin bag|küchenroll|kitchen roll|taschentüch|tissue|kerze|candle|duschgel|shower/i,
  pantry: /nudel|pasta|lasagne|spaghetti|reis\b|rice|mehl|flour|zucker|sugar|salz|salt|öl\b|oil|essig|vinegar|dose|tin\b|can\b|soße|sauce|ketchup|senf|mustard|mayo|gewürz|spice|müsli|cereal|honig|honey|marmelade|jam|nutella|chips|crisps|nüsse|nuts|schoko|chocol|keks|biscuit|brühe|stock|tomatenmark|passata|linsen|lentil|bohnen|beans/i
};
const guessCat = t => Object.keys(KW).find(k => KW[k].test(t)) || 'other';
const catName = k => { const c = CATS.find(x => x[0] === k) || CATS[CATS.length - 1]; return L(c[1], c[2]); };

function shopTab(el, v) {
  const items = v.shop || [], open = items.filter(x => !x.done), done = items.filter(x => x.done);
  const row = x => `<li class="gv-li"><button class="hh-chk${x.done ? ' on' : ''}" type="button" data-it="${h(x.id)}" aria-pressed="${!!x.done}"><i></i><span>${h(x.text)}${x.src ? ` <small class="muted">· ${h(x.src)}</small>` : ''}</span></button><button class="gv-x" type="button" data-edit="${h(x.id)}" aria-label="${h(L('Bearbeiten', 'Edit'))}">✎</button></li>`;
  el.innerHTML = `<form class="gv-add gv-shopadd" id="gvshop"><input id="gvadd" name="t" maxlength="200" placeholder="${h(L('Was fehlt? (mehrere mit Komma)', 'What do we need? (separate with commas)'))}" aria-label="${h(L('Artikel hinzufügen', 'Add item'))}"><button class="primary" type="submit">${L('Hinzufügen', 'Add')}</button></form>
    ${open.length ? CATS.map(([k]) => { const xs = open.filter(x => (x.cat || 'other') === k); return xs.length ? `<section class="gv-cat"><h3>${h(catName(k))}</h3><ul class="hh-list gv-shop">${xs.map(row).join('')}</ul></section>` : ''; }).join('')
      : `<p class="note">${items.length ? L('Alles gekauft.', 'Everything bought.') : L('Noch nichts auf der Liste. Zutaten aus dem Essensplan landen automatisch hier.', 'Nothing on the list yet. Ingredients from the meal plan land here automatically.')}</p>`}
    ${done.length ? `<details class="hh-more"><summary>${L(`Gekauft (${done.length})`, `Bought (${done.length})`)}</summary><ul class="hh-list gv-shop">${done.map(row).join('')}</ul><button type="button" data-clear>${L('Gekaufte entfernen', 'Remove bought items')}</button></details>` : ''}`;
  el.onsubmit = e => {
    if (e.target.id !== 'gvshop') return; e.preventDefault();
    const parts = e.target.t.value.split(/[,;\n]/).map(x => x.trim()).filter(Boolean); if (!parts.length) return;
    focusAfter = 'gvadd';
    saveV(v.id, w => { for (const text of parts) (w.shop ||= []).push({ id: newId('i'), text, cat: guessCat(text), done: false }); });
  };
  el._click = e => {
    if (e.target.closest('[data-clear]')) { saveV(v.id, w => { w.shop = (w.shop || []).filter(x => !x.done); }); return; }
    const ed = e.target.closest('[data-edit]'); if (ed) return itemForm(v, ed.dataset.edit);
    const b = e.target.closest('[data-it]'); if (!b) return;
    const on = !b.classList.contains('on'); b.classList.toggle('on', on);
    saveV(v.id, w => { const x = (w.shop || []).find(y => y.id === b.dataset.it); if (x) x.done = on; });
  };
}
function itemForm(v, iid) {
  const x = (v.shop || []).find(y => y.id === iid); if (!x) return;
  const d = modal(`<form data-raw id="gvf"><h2>${L('Artikel', 'Item')}</h2>
    <label>${L('Was', 'What')}<input name="text" required maxlength="80" value="${h(x.text)}"></label>
    <label>${L('Bereich', 'Section')}<select name="cat">${CATS.map(([k, de, en]) => opt(k, x.cat || 'other', L(de, en))).join('')}</select></label>
    <div class="row between"><div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div><button type="button" class="danger" id="gvdel">${L('Löschen', 'Delete')}</button></div></form>`);
  const f = $('#gvf', d);
  f.onsubmit = e => { e.preventDefault(); const text = f.text.value.trim(); if (!text) return; saveV(v.id, w => { const y = w.shop.find(z => z.id === iid); if (y) Object.assign(y, { text, cat: f.cat.value }); }); d.close(); };
  $('#gvdel', d).onclick = () => { saveV(v.id, w => { w.shop = w.shop.filter(z => z.id !== iid); }); d.close(); };
}

// Infos zu den Gästen + was der Besuch gekostet hat (aus den Finanzen)
const spendAccs = () => {
  const m = app.model; if (!m) return [];
  const set = G().settings?.accs;
  const all = (m.v.meta?.accounts || []).filter(a => m.clsOf(a.id) === 4 && m.ent(a.id) === 'p');
  return set ? all.filter(a => set.includes(a.id)) : all.filter(a => /entertain|bewirt|gäste|besuch|guest/i.test(a.name));
};
function spending(v) {
  const m = app.model, accs = spendAccs(); if (!m || !accs.length) return null;
  const from = addD(v.from, -7), to = v.to, rows = [];
  for (const a of accs) for (const l of m.ledgerRaw(a.id)) if (l.tx.d >= from && l.tx.d <= to) rows.push({ d: l.tx.d, t: l.tx.t, acc: a.name, amt: l.amt });
  rows.sort((a, b) => a.d < b.d ? -1 : 1);
  return { accs, rows, sum: rows.reduce((s, r) => s + r.amt, 0), from, to };
}
function infoTab(el, v) {
  const sp = spending(v), bud = +v.budget || 0;
  el.innerHTML = `<form class="card gv-info" id="gvinfo">
      <label>${L('Wer kommt (Titel)', 'Who’s coming (title)')}<input name="vt" required maxlength="60" value="${h(v.title)}"></label>
      <div class="g2"><label>${L('Ankunft', 'Arrival')}<input name="from" type="date" required value="${h(v.from)}"></label><label>${L('Abreise', 'Departure')}<input name="to" type="date" required value="${h(v.to)}"></label></div>
      <div class="g2"><label>${L('Gäste (Namen)', 'Guests (names)')}<input name="guests" maxlength="120" value="${h(v.guests || '')}"></label><label>${L('Personen am Tisch (mit uns)', 'People at the table (incl. us)')}<input name="people" type="number" inputmode="numeric" min="1" max="40" value="${h(v.people || '')}"></label></div>
      <label>${L('Anreise / Abreise (Zug, Flug, Uhrzeit, Abholung)', 'Travel (train, flight, times, pick-up)')}<textarea name="travel" rows="2">${h(v.travel || '')}</textarea></label>
      <label>${L('Wer schläft wo', 'Who sleeps where')}<textarea name="rooms" rows="2">${h(v.rooms || '')}</textarea></label>
      <label>${L('Essen: Allergien, Ernährung, Vorlieben, mag nicht', 'Food: allergies, diet, likes, dislikes')}<textarea name="food" rows="3">${h(v.food || '')}</textarea></label>
      <label>${L('Notizen (Ausflüge, Geschenke, was gut ankam …)', 'Notes (outings, gifts, what went down well …)')}<textarea name="notes" rows="4">${h(v.notes || '')}</textarea></label>
      <label>${L('Budget (€, optional)', 'Budget (€, optional)')}<input name="budget" type="number" inputmode="decimal" min="0" step="10" value="${h(v.budget || '')}"></label>
      <div class="row between"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" class="danger" data-delv>${L('Besuch löschen', 'Delete visit')}</button></div></form>
    <section class="card"><h2>${L('Ausgaben aus den Finanzen', 'Spending from Finances')}</h2>
      ${sp ? `<p class="small muted">${L('Konten', 'Accounts')}: ${h(sp.accs.map(a => a.name).join(', '))} · ${h(dShort(sp.from))} – ${h(dShort(sp.to))} · <button class="link" type="button" data-accs>${L('ändern', 'change')}</button></p>
        <p class="big">${eur(sp.sum)}</p>${bud ? `<span class="hh-bar"><span style="width:${Math.min(100, Math.round(sp.sum / bud * 100))}%;background:${sp.sum > bud ? 'var(--neg)' : 'var(--pos)'}"></span></span><p class="small">${L(`von ${eur(bud)} Budget`, `of ${eur(bud)} budget`)}</p>` : ''}
        ${sp.rows.length ? `<table class="tx"><tbody>${sp.rows.map(r => `<tr><td>${h(dShort(r.d))}</td><td>${h(r.t)}<div class="small muted">${h(r.acc)}</div></td><td class="num">${eur(r.amt)}</td></tr>`).join('')}</tbody></table>` : `<p class="muted small">${L('In diesem Zeitraum noch nichts gebucht.', 'Nothing booked in this period yet.')}</p>`}`
      : `<p class="muted">${L('Kein passendes Ausgabenkonto gefunden.', 'No matching expense account found.')} <button class="link" type="button" data-accs>${L('Konten wählen', 'Choose accounts')}</button></p>`}
      <p class="small muted">${L('Zählt alle Buchungen auf diesen Konten ab einer Woche vor der Ankunft bis zur Abreise.', 'Counts everything booked on these accounts from a week before arrival until departure.')}</p></section>`;
  el.onsubmit = e => {
    if (e.target.id !== 'gvinfo') return; e.preventDefault(); const f = e.target;
    let from = f.from.value, to = f.to.value; if (!from || !to) return; if (to < from) [from, to] = [to, from];
    const body = { title: f.vt.value.trim() || v.title, from, to, guests: f.guests.value.trim(), people: +f.people.value || null, travel: f.travel.value.trim(), rooms: f.rooms.value.trim(), food: f.food.value.trim(), notes: f.notes.value.trim(), budget: +f.budget.value || null };
    saveV(v.id, w => Object.assign(w, body)).then(() => toast(L('Gespeichert', 'Saved')));
  };
  el._click = async e => {
    if (e.target.closest('[data-accs]')) return accsForm();
    if (e.target.closest('[data-delv]') && await confirmBox(L(`Besuch „${v.title}“ löschen?`, `Delete the visit “${v.title}”?`), { ok: L('Löschen', 'Delete'), danger: true })) {
      await save(o => { delete o.visits[v.id]; }); location.hash = '#besuch';
    }
  };
}
function accsForm() {
  const m = app.model, cur = new Set(spendAccs().map(a => a.id));
  const all = (m.v.meta?.accounts || []).filter(a => m.clsOf(a.id) === 4 && m.ent(a.id) === 'p' && !a.inactive).sort((a, b) => a.name.localeCompare(b.name));
  const d = modal(`<form data-raw id="gvf"><h2>${L('Welche Konten zählen zum Besuch?', 'Which accounts count towards a visit?')}</h2>
    <input type="search" id="gvaq" placeholder="${h(L('Suchen', 'Search'))}">
    <div class="gv-accs">${all.map(a => `<label class="row gv-cb" data-n="${h(a.name.toLowerCase())}"><input type="checkbox" value="${a.id}"${cur.has(a.id) ? ' checked' : ''}> ${h(a.name)}</label>`).join('')}</div>
    <div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div></form>`);
  $('#gvaq', d).oninput = e => { const q = e.target.value.toLowerCase(); $$('[data-n]', d).forEach(l => { l.hidden = q && !l.dataset.n.includes(q); }); };
  $('#gvf', d).onsubmit = e => { e.preventDefault(); const ids = $$('.gv-accs input:checked', d).map(i => +i.value); save(o => { o.settings.accs = ids; }); d.close(); };
}

// ---------- Neuer Besuch ----------
export function visitForm() {
  const t = todayS();
  const d = modal(`<form data-raw id="gvf"><h2>${L('Besuch planen', 'Plan a visit')}</h2>
    <label>${L('Wer kommt?', 'Who’s coming?')}<input name="vt" required maxlength="60" placeholder="${h(L('z. B. Oma und Opa', 'e.g. Grandma and Grandpa'))}"></label>
    <div class="g2"><label>${L('Ankunft', 'Arrival')}<input name="from" type="date" required value="${addD(t, 14)}"></label><label>${L('Abreise', 'Departure')}<input name="to" type="date" required value="${addD(t, 17)}"></label></div>
    <label>${L('Personen am Tisch (mit uns)', 'People at the table (incl. us)')}<input name="people" type="number" inputmode="numeric" min="1" max="40" value="6"></label>
    <p class="small muted">${L('Die Checkliste wird aus der Vorlage übernommen und kann für diesen Besuch beliebig angepasst werden.', 'The checklist is copied from the template and can be changed freely for this visit.')}</p>
    <div class="row"><button class="primary" type="submit">${L('Anlegen', 'Create')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div></form>`);
  const f = $('#gvf', d);
  f.onsubmit = async e => {
    e.preventDefault(); let from = f.from.value, to = f.to.value; if (to < from) [from, to] = [to, from];
    const id = newId('v'), tpl = template();
    const check = PHASES.flatMap(p => tpl[p.k].map(x => ({ id: newId('c'), ph: p.k, ...x, done: false })));
    d.close();
    await save(o => { o.visits[id] = { id, title: f.vt.value.trim(), from, to, people: +f.people.value || null, check, meals: {}, shop: [], created: Date.now() }; });
    location.hash = `#besuch/v/${id}`;
  };
}

// ---------- Gerichte (lernt aus dem Essensplan) ----------
let dq = '';
export function dishesView(view) {
  view.innerHTML = `<div data-raw class="hh gv"><div class="row between"><h1>${L('Gerichte', 'Dishes')}</h1><button class="primary" type="button" data-act="newd">+ ${L('Gericht', 'Dish')}</button></div>
    <p class="muted">${L('Alles, was ihr im Essensplan kocht, landet hier – mit Zutaten und wem ihr es schon serviert habt.', 'Everything you cook in a meal plan is kept here – with its ingredients and who you have served it to.')}</p>
    <input type="search" id="gvq" value="${h(dq)}" placeholder="${h(L('Gericht oder Zutat suchen', 'Search dish or ingredient'))}"><div id="gvdl2"></div></div>`;
  const draw = () => {
    const q = dq.trim().toLowerCase(), xs = dishes().filter(x => !q || `${x.name} ${(x.ings || []).join(' ')}`.toLowerCase().includes(q));
    $('#gvdl2', view).innerHTML = xs.length ? `<div class="gv-cards">${xs.map(x => `<button type="button" class="gv-card" data-d="${h(x.id)}"><b>${h(x.name)}</b>
      ${x.ings?.length ? `<small>${h(x.ings.join(', '))}</small>` : ''}${x.note ? `<small><em>${h(x.note)}</em></small>` : ''}
      ${x.served?.length ? `<small class="muted">${L('Serviert', 'Served')}: ${x.served.slice(-3).map(s => `${h(dShort(s.d))} (${h(s.t)})`).join(', ')}</small>` : ''}</button>`).join('')}</div>`
      : `<p class="note">${q ? L('Nichts gefunden.', 'No match.') : L('Noch keine Gerichte.', 'No dishes yet.')}</p>`;
  };
  draw();
  $('#gvq', view).oninput = e => { dq = e.target.value; draw(); };
  view.onclick = e => { const b = e.target.closest('[data-d]'); if (b) dishForm(b.dataset.d); if (e.target.closest('[data-act=newd]')) dishForm(); };
}
function dishForm(id) {
  const x = id ? G().dishes[id] : null;
  const d = modal(`<form data-raw id="gvf"><h2>${x ? h(x.name) : L('Neues Gericht', 'New dish')}</h2>
    <label>${L('Name', 'Name')}<input name="name" required maxlength="80" value="${h(x?.name || '')}"></label>
    <label>${L('Zutaten – eine pro Zeile', 'Ingredients – one per line')}<textarea name="ings" rows="8">${h((x?.ings || []).join('\n'))}</textarea></label>
    <label>${L('Notiz (Rezept-Link, wer es mag …)', 'Note (recipe link, who loves it …)')}<input name="note" maxlength="200" value="${h(x?.note || '')}"></label>
    <div class="row between"><div class="row"><button class="primary" type="submit">${L('Speichern', 'Save')}</button><button type="button" data-close>${L('Abbrechen', 'Cancel')}</button></div>${x ? `<button type="button" class="danger" id="gvdel">${L('Löschen', 'Delete')}</button>` : ''}</div></form>`);
  const f = $('#gvf', d);
  f.onsubmit = e => {
    e.preventDefault(); const name = f.name.value.trim(); if (!name) return;
    const body = { name, ings: f.ings.value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 40), note: f.note.value.trim() }, did = id || newId('g');
    save(o => { o.dishes[did] = { served: [], ...(o.dishes[did] || {}), id: did, ...body }; }); d.close();
  };
  $('#gvdel', d)?.addEventListener('click', async () => { d.close(); if (await confirmBox(L(`„${x.name}“ löschen?`, `Delete “${x.name}”?`), { ok: L('Löschen', 'Delete'), danger: true })) save(o => { delete o.dishes[id]; }); });
}

// ---------- Vorlage bearbeiten ----------
export function templateView(view) {
  const tpl = template(), custom = !!G().settings?.template;
  view.innerHTML = `<div data-raw class="hh gv"><h1>${L('Checkliste-Vorlage', 'Checklist template')}</h1>
    <p class="muted">${L('Jeder neue Besuch startet mit dieser Liste. Ein Punkt pro Zeile. Bereits angelegte Besuche ändern sich nicht.', 'Every new visit starts with this list. One item per line. Visits you have already created stay as they are.')}</p>
    <form id="gvtpl">${PHASES.map(p => `<section class="card"><h2>${L(p.de, p.en)}</h2><textarea name="${p.k}" rows="${Math.max(4, tpl[p.k].length + 1)}">${h(tpl[p.k].map(itemText).join('\n'))}</textarea></section>`).join('')}
    <div class="row between"><button class="primary" type="submit">${L('Vorlage speichern', 'Save template')}</button>${custom ? `<button type="button" data-reset>${L('Auf Standard zurücksetzen', 'Reset to default')}</button>` : ''}</div></form></div>`;
  const f = $('#gvtpl', view);
  f.onsubmit = e => {
    e.preventDefault();
    const t = Object.fromEntries(PHASES.map(p => [p.k, f[p.k].value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 60)]));
    save(o => { o.settings.template = t; }).then(() => toast(L('Vorlage gespeichert', 'Template saved')));
  };
  view.onclick = async e => {
    if (e.target.closest('[data-reset]') && await confirmBox(L('Vorlage auf die Standardliste zurücksetzen?', 'Reset the template to the default list?'), { ok: L('Zurücksetzen', 'Reset') }))
      save(o => { o.settings.template = null; });
  };
}

export const NAV = [['besuche', 'Besuche', 'Visits', list], ['gerichte', 'Gerichte', 'Dishes', dishesView], ['vorlage', 'Checkliste-Vorlage', 'Checklist template', templateView, 'Vorlage', 'Template']];
export const ROUTES = { ...Object.fromEntries(NAV.map(([k, , , f]) => [k, f])), v: visitView };
