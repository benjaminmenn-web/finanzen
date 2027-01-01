// Erinnerungen (Web Push). Gerätebezogen: Texte liegen nur im Gerätespeicher ("push"), der Server bekommt Uhrzeiten und Wochentage.
import { app } from './app.js';
import { h, $, toast } from './ui.js';
import { device } from './store.js';
import { L, page, me } from './ziele.js';
import { habitsOf, reminders, setReminds } from './gewohnheiten.js';

const TO = [['heute', 'Heute', 'Today'], ['gewohnheiten', 'Gewohnheiten', 'Habits'], ['ziele', 'Ziele', 'Goals'], ['woche', 'Wochenrückblick', 'Weekly review']];
const ALL = [0, 1, 2, 3, 4, 5, 6];
const start = () => [
  { t: '07:00', d: ALL, to: 'heute', on: true, text: L('Tag beginnen', 'Set the day') },
  { t: '20:00', d: ALL, to: 'gewohnheiten', on: true, text: L('Gewohnheiten eintragen', 'Log your habits') },
  { t: '21:00', d: ALL, to: 'heute', on: false, text: L('Tag abschließen', 'Close the day') },
  { t: '19:00', d: [0], to: 'woche', on: false, text: L('Wochenrückblick', 'Weekly review') }];
const fail = m => Object.assign(new Error(m), { shown: true });
const sb = () => app.store.sb;
const timeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(fail(L('Keine Antwort vom Gerät. Bitte die App neu laden und noch einmal versuchen.', 'No response from the device. Please reload the app and try again.'))), ms))]);

async function status() { // { ready, key, why }
  if (app.store.kind !== 'supabase') return { why: L('Erinnerungen brauchen die Cloud. Diese App speichert nur auf diesem Gerät.', 'Reminders need the cloud. This app only stores data on this device.') };
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)) return { why: L('Dieser Browser unterstützt keine Erinnerungen. Am iPhone muss die App zuerst auf dem Home-Bildschirm liegen.', 'This browser does not support reminders. On iPhone, add the app to the home screen first.') };
  const { data, error } = await sb().rpc('push_status');
  if (error) return { why: /PGRST202|42883/.test(error.code || '') ? L('Erinnerungen sind in Supabase noch nicht eingerichtet. Die Schritte stehen in der Anleitung ERINNERUNGEN.md.', 'Reminders are not set up in Supabase yet. See ERINNERUNGEN.md for the steps.') : error.message };
  if (data?.key) return { ready: true, key: data.key, http: data.http };
  const c = data?.http;
  return { why: c === 401 ? L('In Supabase ist bei der Funktion „erinnern“ noch „Verify JWT“ eingeschaltet. Bitte ausschalten und eine Minute warten.', 'In Supabase, “Verify JWT” is still on for the function “erinnern”. Please switch it off and wait a minute.')
    : c === 404 ? L('In Supabase fehlt noch die Funktion „erinnern“ (Schritt 2 der Anleitung).', 'The function “erinnern” is still missing in Supabase (step 2 of the guide).')
      : c ? L(`Die Funktion „erinnern“ meldet Fehler ${c}. Details stehen in Supabase unter Edge Functions > erinnern > Logs.`, `The function “erinnern” reports error ${c}. See Edge Functions > erinnern > Logs in Supabase.`)
        : L('Die Einrichtung läuft noch. Bitte in einer Minute noch einmal öffnen.', 'Setup is still running. Please open this page again in a minute.') };
}
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function subscribe(key) {
  if (await Notification.requestPermission() !== 'granted') throw fail(L('Benachrichtigungen sind für diese App gesperrt. Bitte in den Einstellungen des Handys oder Browsers erlauben.', 'Notifications are blocked for this app. Please allow them in the phone or browser settings.'));
  const reg = await timeout(navigator.serviceWorker.ready, 8000), want = bytes(key); let s = await reg.pushManager.getSubscription();
  const have = s?.options?.applicationServerKey && new Uint8Array(s.options.applicationServerKey);
  if (s && (!have || have.length !== want.length || have.some((b, i) => b !== want[i]))) { await s.unsubscribe(); s = null; }
  return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
}
// Eine Zeile je Uhrzeit: gleiche Uhrzeiten zusammenfassen
function compact(list) {
  const m = new Map(); for (const x of list) if (x.on) m.set(x.t, new Set([...(m.get(x.t) || []), ...x.d]));
  return [...m].sort(([a], [b]) => a < b ? -1 : 1).map(([t, d]) => ({ t, d: [...d].sort() }));
}
async function store(sub, times, test = false) {
  if (times.length > 20) throw fail(L('Höchstens 20 verschiedene Uhrzeiten sind möglich.', 'At most 20 different times are possible.'));
  const { error } = await sb().from('push_subs').upsert({ endpoint: sub.endpoint, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin', times, test }, { onConflict: 'endpoint' });
  if (error) throw error;
}
async function off() {
  const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (s) { const { error } = await sb().from('push_subs').delete().eq('endpoint', s.endpoint); if (error) throw error; await s.unsubscribe(); }
}

// Nach jeder Änderung an Gewohnheiten: Gerätespeicher und, falls sich Uhrzeiten geändert haben, den Server nachziehen
let chain = Promise.resolve();
export const syncReminders = () => (chain = chain.then(async () => {
  const c = await device.get('push'); if (!c?.active || app.store.kind !== 'supabase') return;
  const who = c.who || me()?.id; if (!who) return;
  const habits = reminders(who), times = compact([...c.list, ...habits]), sent = JSON.stringify(times);
  if (JSON.stringify(habits) !== JSON.stringify(c.habits) || who !== c.who) await device.set('push', { ...c, who, habits });
  if (sent === c.sent) return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (!sub) return;
  await store(sub, times); await device.set('push', { ...c, who, habits, sent });
}).catch(e => console.error(e)));

export async function remindView(view) {
  await chain; const p = me(), hs = p ? habitsOf(p.id) : [], ht = Object.fromEntries(hs.map(x => [x.id, x.remind || '']));
  const c = await device.get('push') || {}, list = structuredClone(c.list || start()); let st = null, busy = false;
  const read = () => { view.querySelectorAll('[data-hr]').forEach(el => { ht[el.dataset.hr] = el.value; }); view.querySelectorAll('[data-r]').forEach((el, i) => { const x = list[i], q = n => el.querySelector(`[name=${n}]`); Object.assign(x, { on: q('on').checked, t: q('t').value || x.t, text: q('text').value.trim(), to: q('to').value, d: ALL.filter(g => q('d' + g).checked) }); }); };
  const wd = g => new Date(2026, 0, 4 + g, 12).toLocaleDateString(L('de-DE', 'en-GB'), { weekday: 'short' }).slice(0, 2);
  const draw = () => {
    page(view, L('Erinnerungen', 'Reminders'), `<p class="small"><a href="#ziele/mehr">‹ ${L('Mehr', 'More')}</a></p>
      <p class="note" id="ers">${!st ? L('Wird geprüft …', 'Checking …') : st.why ? h(st.why) : c.active ? L('Auf diesem Gerät eingeschaltet.', 'On for this device.') : L('Auf diesem Gerät noch ausgeschaltet.', 'Still off for this device.')}</p>
      ${hs.length ? `<section class="card er"><h2>${L('Pro Gewohnheit', 'Per habit')}</h2>${hs.map(x => `<label class="er-h"><span>${h(x.name)}</span><input type="time" data-hr="${h(x.id)}" value="${h(ht[x.id])}"></label>`).join('')}<p class="small muted">${L('Leer bedeutet keine Erinnerung. Die Wochentage kommen aus der Gewohnheit.', 'Empty means no reminder. The weekdays come from the habit.')}</p></section>` : ''}
      ${list.map((x, i) => `<section class="card er" data-r="${i}"><div class="row between"><label class="check"><input type="checkbox" name="on"${x.on ? ' checked' : ''}> ${L('An', 'On')}</label><input type="time" name="t" required value="${h(x.t)}" aria-label="${L('Uhrzeit', 'Time')}"><button type="button" class="gv-x" data-del="${i}" aria-label="${L('Entfernen', 'Remove')}">×</button></div>
        <label>${L('Text', 'Text')}<input name="text" maxlength="80" value="${h(x.text)}"></label><div class="hh-days">${[1, 2, 3, 4, 5, 6, 0].map(g => `<label><input type="checkbox" name="d${g}"${x.d.includes(g) ? ' checked' : ''}><span>${h(wd(g))}</span></label>`).join('')}</div>
        <label>${L('Öffnet', 'Opens')}<select name="to">${TO.map(([k, de, en]) => `<option value="${k}"${k === x.to ? ' selected' : ''}>${L(de, en)}</option>`).join('')}</select></label></section>`).join('')}
      <p><button type="button" data-act="add"${list.length >= 20 ? ' disabled' : ''}>+ ${L('Erinnerung', 'Reminder')}</button></p>
      <div class="row"><button type="button" class="primary" data-act="save"${st?.ready ? '' : ' disabled'}>${c.active ? L('Speichern', 'Save') : L('Einschalten', 'Switch on')}</button>${c.active ? `<button type="button" data-act="test"${st?.ready ? '' : ' disabled'}>${L('Testnachricht', 'Test message')}</button><button type="button" data-act="off">${L('Ausschalten', 'Switch off')}</button>` : ''}</div>
      <p class="small muted">${L('Der Text bleibt auf diesem Gerät und kann auf dem Sperrbildschirm stehen. Der Server kennt nur Uhrzeiten und Wochentage.', 'The text stays on this device and may appear on the lock screen. The server only knows times and weekdays.')}</p>`, { person: false });
    view._click = click; // page() setzt die Klicks zurück
  };
  const put = o => device.set('push', Object.assign(c, o, { en: L(false, true) }));
  const click = async (e, act) => {
    const d = e.target.closest('[data-del]'); if (!act && !d || busy) return; read();
    if (d) { list.splice(+d.dataset.del, 1); return draw(); }
    if (act === 'add') { list.push({ t: '12:00', d: [...ALL], to: 'heute', on: true, text: '' }); return draw(); }
    if (!['save', 'test', 'off'].includes(act)) return;
    busy = true;
    try {
      if (act === 'off') { await off(); await put({ list, active: false, test: 0, sent: '' }); toast(L('Erinnerungen ausgeschaltet', 'Reminders switched off')); }
      else {
        if (list.some(x => x.on && !x.d.length)) throw fail(L('Bitte bei jeder Erinnerung mindestens einen Tag wählen.', 'Please choose at least one day for each reminder.'));
        const sub = await subscribe(st.key); if (hs.some(x => (x.remind || '') !== ht[x.id])) await setReminds(ht);
        const habits = p ? reminders(p.id) : [], times = compact([...list, ...habits]);
        await put({ list, habits, who: p?.id, test: act === 'test' ? Date.now() : 0 }); await store(sub, times, act === 'test'); await put({ active: true, sent: JSON.stringify(times) });
        toast(act === 'test' ? L('Die Testnachricht kommt in etwa einer Minute.', 'The test message arrives in about a minute.') : L('Erinnerungen gespeichert', 'Reminders saved'));
      }
    } catch (x) { if (!x.shown) console.error(x); toast(x.message, 'err'); } finally { busy = false; }
    if (view.isConnected && $('#ers', view)) draw();
  };
  draw();
  try { st = await status(); } catch (e) { st = { why: e.message }; }
  if (view.isConnected && $('#ers', view)) { read(); draw(); }
}
