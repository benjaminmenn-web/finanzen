// Start, Anmeldung, Entsperren, Navigation.
import { LocalStore, SupabaseStore, device } from './store.js';
import { createKeyring, unlockWithPass, unlockWithRecovery, verifyKey, unlockForWrap, unlockForWrapRecovery, toSession } from './crypto.js';
import * as BIO from './biolock.js';
import { Vault } from './vault.js';
import { Model } from './model.js';
import { h, $, $$, toast, modal, confirmBox } from './ui.js';
import { backupDue, backupToFolder } from './backup.js';
import * as V1 from './views1.js';
import * as V2 from './views2.js';
import * as V3 from './views3.js';
import * as V4 from './views4.js';
import { planer } from './planer.js';
import { takeSharedFiles } from './receipts.js';
import { startI18n, lang, setLang } from './i18n.js';
import * as HH from './haushalt.js';
import * as BS from './besuch.js';
import * as ZI from './ziele.js';
import * as KD from './kinder.js';
const L = (de, en) => lang() === 'en' ? en : de;

export const app = { store: null, vault: null, model: null, user: null, backupNeedsClick: false };
const root = () => $('#app');

const NAV = [
  ['start', 'Übersicht', V1.start], ['buchungen', 'Buchungen', V1.buchungen], ['konten', 'Konten', V1.konten],
  ['import', 'Bank-Import', V2.bankImport], ['budgets', 'Budgets', V2.budgets], ['cashflow', 'Cashflow-Plan', V4.cashflow], ['darlehen', 'Darlehen', V2.darlehen], ['planer', 'Vermögensplaner', planer],
  ['projekte', 'Projekte', V2.projekte], ['dauerauftraege', 'Daueraufträge', V2.dauerauftraege], ['auswertung', 'Auswertung', V2.auswertung],
  ['belege', 'Belege', V2.belege], ['einstellungen', 'Einstellungen', V3.einstellungen]
];
const ROUTES = Object.fromEntries(NAV.map(([k, , f]) => [k, f]));
ROUTES.konto = V1.konto; ROUTES.projekt = V2.projekt;

// ---------- Start ----------
async function boot() {
  const cfg = (window.FINANZ_CONFIG && window.FINANZ_CONFIG.supabaseUrl) ? { mode: 'supabase', url: window.FINANZ_CONFIG.supabaseUrl, key: window.FINANZ_CONFIG.supabaseAnonKey } : await device.get('storeCfg');
  if (!cfg) return V3.setupStorage(async c => { await device.set('storeCfg', c); boot(); });
  app.store = await (cfg.mode === 'local' ? new LocalStore() : new SupabaseStore(cfg.url, cfg.key)).init();
  app.cfg = cfg;
  const s = await app.store.session();
  if (!s) return loginScreen();
  app.user = s.user;
  await afterLogin();
}

function loginScreen(msg = '') {
  root().innerHTML = `<main class="gate"><section class="card">
    <h1>Homebase</h1><p class="muted">Anmelden bei deinem eigenen Speicher.</p>
    ${msg ? `<p class="note">${h(msg)}</p>` : ''}
    <form id="lf"><label>E-Mail<input type="email" name="email" autocomplete="username" required></label>
    <label>Passwort<input type="password" name="pw" autocomplete="current-password" required minlength="8"></label>
    <div class="row"><button class="primary" type="submit">Anmelden</button><button type="button" id="reg">Neu registrieren</button></div></form>
    <p class="small muted">Das Passwort schützt den Zugang. Deine Daten selbst sind zusätzlich mit deiner Passphrase verschlüsselt.</p>
    <p class="small"><a href="#" id="chg">Speicherort ändern</a> · <a href="#" id="lg" data-raw>${lang() === 'en' ? 'Deutsch' : 'English'}</a></p></section></main>`;
  $('#lg').onclick = e => { e.preventDefault(); setLang(lang() === 'en' ? 'de' : 'en'); };
  const f = $('#lf');
  f.onsubmit = async e => { e.preventDefault(); try { await app.store.signIn(f.email.value, f.pw.value); boot(); } catch (err) { toast(err.message, 'err'); } };
  $('#reg').onclick = async () => {
    if (!f.reportValidity()) return;
    try { const r = await app.store.signUp(f.email.value, f.pw.value); if (r.session) boot(); else loginScreen('Fast geschafft: Bitte den Link in der Bestätigungsmail anklicken und dann hier anmelden.'); }
    catch (err) { toast(err.message, 'err'); }
  };
  $('#chg').onclick = async e => { e.preventDefault(); await device.del('storeCfg'); location.reload(); };
}

async function afterLogin() {
  const keyring = await app.store.getKeyring();
  if (!keyring) return V3.createVault(async pass => {
    const { keyring, dek, recoveryText } = await createKeyring(pass);
    await V3.showRecovery(recoveryText, true);
    await app.store.putKeyring(keyring);
    await device.set('dek:' + app.user.id, dek);
    openVault(dek);
  });
  const remembered = await device.get('dek:' + app.user.id);
  const bio = await BIO.get(app.user.id);
  if (bio && (bio.mode === 'prf' || remembered)) return bioScreen(keyring, remembered);
  if (remembered && await verifyKey(keyring, remembered)) return openVault(remembered);
  unlockScreen(keyring);
}

const FP = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6.5 7.5A7 7 0 0 1 19 12v1.5M4.5 11a7.5 7.5 0 0 1 .8-3M5 15.5c.6-1.2 1-2.6 1-4a6 6 0 0 1 .3-1.9M12 11.5v2a10 10 0 0 1-2 6M9 11.5a3 3 0 0 1 6 0V14a14 14 0 0 1-1 5.2M18.6 16.5a19 19 0 0 1-.9 3.5M7.6 19a13 13 0 0 0 1.4-4.5"/></svg>';
// Entsperren mit Fingerabdruck / Face ID
function bioScreen(keyring, remembered) {
  root().innerHTML = `<main class="gate"><section class="card">
    <h1>Entsperren</h1><p class="muted">Mit Fingerabdruck oder Face ID.</p>
    <p><button class="primary big bio" id="bioGo" type="button">${FP}<span>Entsperren</span></button></p>
    <p class="small"><a href="#" id="usePass">Mit Passphrase entsperren</a></p></section></main>`;
  const btn = $('#bioGo');
  const go = async quiet => {
    btn.disabled = true;
    try {
      const r = await BIO.unlock(app.user.id);
      if (r === true) { if (remembered && await verifyKey(keyring, remembered)) return openVault(remembered); throw new Error('Bitte einmal mit Passphrase entsperren.'); }
      if (!await verifyKey(keyring, r)) throw new Error('Schlüssel passt nicht mehr. Bitte mit Passphrase entsperren.');
      openVault(r);
    } catch (e) {
      btn.disabled = false;
      if (!quiet) toast(e.name === 'NotAllowedError' ? 'Abgebrochen – erneut tippen oder mit Passphrase entsperren.' : BIO.errText(e), 'err');
    }
  };
  btn.onclick = () => go(false);
  $('#usePass').onclick = e => { e.preventDefault(); unlockScreen(keyring); };
  go(true); // klappt dort, wo der Browser ohne Tippen fragen darf
}
// Fingerabdruck einrichten, Schritt 2: jeder Fingerabdruck-Dialog startet direkt aus einem Antippen.
// el: Bereich, in den die Schritte gezeichnet werden; dek: exportierbarer Schlüssel; done(mode|null)
function bioEnroll(el, dek, done, skipLabel) {
  const uid = app.user.id;
  const finish = async (id, secret) => {
    const mode = await BIO.save(uid, id, secret, dek);
    if (mode === 'gate') await device.set('dek:' + uid, await toSession(dek));
    app.bio = await BIO.get(uid);
    toast(mode === 'prf' ? 'Eingerichtet: Die App öffnet sich jetzt mit Fingerabdruck / Face ID.' : 'Eingerichtet. Hinweis: Dieses Gerät unterstützt nur die einfache Variante (Abfrage vor dem Öffnen).');
    done(mode);
  };
  const step = (text, label, onTap) => {
    el.innerHTML = `<p class="ok-line">${text}</p><p class="neg small" id="bioErr" hidden></p>
      <div class="row wrap"><button class="primary big bio" type="button" id="bioTap">${FP}<span>${label}</span></button>${skipLabel ? `<button type="button" id="bioSkip">${skipLabel}</button>` : ''}</div>`;
    const btn = $('#bioTap', el);
    btn.onclick = () => { btn.disabled = true; onTap().catch(e => { btn.disabled = false; const er = $('#bioErr', el); er.textContent = BIO.errText(e); er.hidden = false; }); };
    $('#bioSkip', el)?.addEventListener('click', () => done(null));
  };
  step('✓ Passphrase stimmt. Jetzt Fingerabdruck einrichten:', 'Fingerabdruck einrichten', async () => {
    const r = await BIO.register(uid, app.user.email);   // erster Aufruf direkt im Antippen
    if (r.secret) return finish(r.id, r.secret);
    if (r.prf === false) return finish(r.id, null);       // Gerät kann kein PRF → einfache Variante
    step('Fast fertig – bitte noch einmal bestätigen:', 'Noch einmal bestätigen', async () => {
      let sec = null; try { sec = await BIO.secretFor(r.id); } catch (e) { if (e?.name !== 'NotAllowedError') throw e; throw e; }
      return finish(r.id, sec);
    });
  });
}
// Schritt 1: Passphrase (oder Wiederherstellungsschlüssel) – nötig, um den Schlüssel neu zu verpacken
export function bioSetup(done) {
  const d = modal(`<h2>Mit Fingerabdruck / Face ID entsperren</h2>
    <p>Auf diesem Gerät öffnet sich die App dann nur noch mit deinem Fingerabdruck. Die Passphrase funktioniert weiterhin als Ersatz.</p>
    <div id="bioArea"><form id="bf">
      <label>Deine Passphrase für die App<input type="password" name="p" autocomplete="current-password"></label>
      <p class="small muted">Gemeint ist die Passphrase, mit der deine Daten verschlüsselt sind – nicht das Anmelde-Passwort und keine neue Passphrase.</p>
      <details><summary>Passphrase nicht zur Hand?</summary><label>Wiederherstellungsschlüssel<input name="r" autocomplete="off" placeholder="XXXX-XXXX-…"></label></details>
      <div class="row end"><button class="primary" type="submit">Weiter</button></div></form>
      <p class="small" id="bioSimple" hidden><a href="#" id="bioSimpleGo">Passphrase vergessen? Einfache Variante ohne Passphrase einrichten</a></p></div>`);
  device.get('dek:' + app.user.id).then(k => { if (k && $('#bioSimple', d)) $('#bioSimple', d).hidden = false; });
  $('#bioSimpleGo', d).onclick = async e => {
    e.preventDefault();
    try { const r = await BIO.register(app.user.id, app.user.email); await BIO.save(app.user.id, r.id, null, null); app.bio = await BIO.get(app.user.id); d.close(); toast('Eingerichtet (einfache Variante: Abfrage vor dem Öffnen).'); done && done('gate'); }
    catch (err) { toast(BIO.errText(err), 'err'); }
  };
  $('#bf', d).onsubmit = async e => {
    e.preventDefault(); const f = e.target, b = f.querySelector('button[type=submit]');
    if (!f.p.value && !f.r.value.trim()) return toast('Bitte Passphrase oder Wiederherstellungsschlüssel eingeben.', 'err');
    b.disabled = true; b.textContent = 'Prüfe …';
    try {
      const kr = await app.store.getKeyring();
      const dek = f.p.value ? await unlockForWrap(kr, f.p.value) : await unlockForWrapRecovery(kr, f.r.value);
      bioEnroll($('#bioArea', d), dek, mode => { d.close(); done && done(mode); });
    } catch (err) { b.disabled = false; b.textContent = 'Weiter'; toast(err.message === 'Passphrase ist falsch.' ? 'Passphrase ist falsch. Gemeint ist die Passphrase, mit der du die App beim ersten Einrichten verschlüsselt hast.' : err.message, 'err'); }
  };
}
export async function bioOff(done) {
  if (!await confirmBox('Fingerabdruck / Face ID auf diesem Gerät ausschalten? Beim nächsten Öffnen fragt die App wieder nach der Passphrase.', { ok: 'Ausschalten' })) return;
  await BIO.disable(app.user.id); app.bio = null; toast('Ausgeschaltet'); done && done();
}

function unlockScreen(keyring) {
  root().innerHTML = `<main class="gate"><section class="card">
    <h1>Entsperren</h1><p class="muted">Deine Daten sind Ende-zu-Ende-verschlüsselt. Gib deine Passphrase ein.</p>
    <form id="uf"><label>Passphrase<input type="password" name="p" autocomplete="current-password" required autofocus></label>
    <label class="check"><input type="checkbox" name="rem" checked> Auf diesem Gerät entsperrt bleiben</label>
    <label class="check" id="bioOpt" hidden><input type="checkbox" name="bio" checked> Künftig mit Fingerabdruck / Face ID entsperren</label>
    <div class="row"><button class="primary" type="submit">Entsperren</button></div></form>
    <details><summary>Passphrase vergessen?</summary><form id="rf"><label>Wiederherstellungsschlüssel<input name="r" autocomplete="off" placeholder="XXXX-XXXX-…"></label><button type="submit">Mit Schlüssel entsperren</button>
    <p class="small muted">Danach unter Einstellungen eine neue Passphrase setzen.</p></form></details>
    <p class="small"><a href="#" id="lo">${app.store.kind === 'local' ? 'Speicherort ändern' : 'Abmelden'}</a></p></section></main>`;
  const go = async (fn, rem) => {
    const btn = $('button[type=submit]', root()); btn.disabled = true; btn.textContent = 'Prüfe …';
    try { const dek = await fn(); if (rem) await device.set('dek:' + app.user.id, dek); openVault(dek); }
    catch (e) { toast(e.message, 'err'); btn.disabled = false; btn.textContent = 'Entsperren'; }
  };
  BIO.available().then(ok => { const o = $('#bioOpt'); if (o) o.hidden = !ok; });
  $('#uf').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if (!f.bio.checked || $('#bioOpt').hidden) return go(() => unlockWithPass(keyring, f.p.value), f.rem.checked);
    const btn = $('button[type=submit]', root()); btn.disabled = true; btn.textContent = 'Prüfe …';
    let dek; try { dek = await unlockForWrap(keyring, f.p.value); } catch (err) { toast(err.message, 'err'); btn.disabled = false; btn.textContent = 'Entsperren'; return; }
    const rem = f.rem.checked, card = $('.gate .card');
    card.innerHTML = '<h1>Fingerabdruck</h1><div id="bioArea"></div>';
    bioEnroll($('#bioArea'), dek, async mode => { const sd = await toSession(dek); if (!mode && rem) await device.set('dek:' + app.user.id, sd); openVault(sd); }, 'Überspringen');
  };
  $('#rf').onsubmit = e => { e.preventDefault(); go(() => unlockWithRecovery(keyring, e.target.r.value), false); };
  $('#lo').onclick = async e => { e.preventDefault(); if (app.store.kind === 'local') await device.del('storeCfg'); else await app.store.signOut(); location.reload(); };
}

// Mit Fingerabdruck-Schutz: nach 5 Minuten im Hintergrund wieder sperren
let hiddenAt = 0, relockOn = false;
function autoRelock() {
  if (relockOn) return; relockOn = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (app.bio && hiddenAt && Date.now() - hiddenAt > 5 * 60000) { location.hash = location.hash; location.reload(); }
  });
}
export async function lock() { await device.del('dek:' + app.user.id); location.hash = ''; location.reload(); }

async function openVault(dek) {
  root().innerHTML = `<main class="gate"><section class="card"><h1>Lade Daten …</h1><div class="bar big"><i id="lp" style="width:0"></i></div><p class="muted" id="lm">Entschlüssele auf diesem Gerät</p></section></main>`;
  app.vault = new Vault(app.store, dek);
  try { await app.vault.load((d, n) => { const i = $('#lp'); if (i) i.style.width = (d / n * 100) + '%'; }); }
  catch (e) { console.error(e); root().innerHTML = `<main class="gate"><section class="card"><h1>Fehler beim Laden</h1><p>${h(e.message)}</p><button onclick="location.reload()">Neu laden</button></section></main>`; return; }
  app.model = new Model(app.vault);
  app.bio = await BIO.get(app.user.id).catch(() => null);
  autoRelock();
  if (app.vault.empty) return V3.onboarding();
  const hw = await HH.loadWho().catch(() => null);
  await ZI.loadWho(hw).catch(() => {});
  await KD.loadLock().catch(() => {});
  shell();
  startSync(); autoBackup(); sharedReceipts();
}

// ---------- Rahmen & Navigation ----------
export function shell() {
  app.section = null;
  window.onhashchange = route; route(); app._rs = setTimeout(() => ZI.syncReminders(), 3000);
  app.vault.on(() => { clearTimeout(app._rs); app._rs = setTimeout(() => ZI.syncReminders(), 800); clearTimeout(app._rt); app._rt = setTimeout(() => { if (!document.querySelector('dialog')) route(true); }, 50); });
}
const HOUSE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const foot = () => `<p class="small muted who">${h(app.user.email || '')}<br><a href="#" id="lockBtn">${L('Sperren', 'Lock')}</a> · <a href="#" id="langBtn" data-raw>${lang() === 'en' ? 'Deutsch' : 'English'}</a></p>`;
function bindFoot() {
  $('#lockBtn').onclick = e => { e.preventDefault(); lock(); };
  $('#langBtn').onclick = e => { e.preventDefault(); setLang(lang() === 'en' ? 'de' : 'en'); };
}
// Rahmen je Bereich: Startseite (Auswahl), Finanzen, Haushalt
function frame(sec) {
  app.section = sec;
  if (sec === 'hub') { root().innerHTML = `<main id="view" class="hubpage" tabindex="-1"></main>`; return; }
  if (sec === 'home') {
    const nav = HH.NAV.map(([k, de, en]) => `<a href="#haushalt/${k}" data-k="${k}">${L(de, en)}</a>`);
    const tab = HH.NAV.map(([k, de, en, , sde, sen]) => `<a href="#haushalt/${k}" data-k="${k}">${L(sde || de, sen || en)}</a>`);
    root().innerHTML = `<div class="layout">
      <nav class="side" data-raw><a class="small" href="#apps">‹ ${L('Alle Bereiche', 'All areas')}</a><a class="brand" href="#haushalt">${L('Haushalt', 'Household')}</a>${nav.join('')}
        <button class="primary add" id="addBtn">+ ${L('Aufgabe', 'Task')}</button>${foot()}</nav>
      <div class="mainwrap"><div id="scopebar"></div><main id="view" tabindex="-1"></main></div>
      <nav class="tabbar" data-raw>${tab[0]}${tab[1]}<button class="fab" id="fab" aria-label="${L('Neue Aufgabe', 'New task')}">+</button>${tab[2]}${tab[3]}</nav>
    </div>`;
    $('#addBtn').onclick = $('#fab').onclick = () => HH.addTask();
    bindFoot(); return;
  }
  if (sec === 'guests') {
    const nav = BS.NAV.map(([k, de, en]) => `<a href="#besuch/${k}" data-k="${k}">${L(de, en)}</a>`);
    const tab = BS.NAV.map(([k, de, en, , sde, sen]) => `<a href="#besuch/${k}" data-k="${k}">${L(sde || de, sen || en)}</a>`);
    root().innerHTML = `<div class="layout">
      <nav class="side" data-raw><a class="small" href="#apps">‹ ${L('Alle Bereiche', 'All areas')}</a><a class="brand" href="#besuch">${L('Besuch', 'Entertaining')}</a>${nav.join('')}
        <button class="primary add" id="addBtn">+ ${L('Besuch', 'Visit')}</button>${foot()}</nav>
      <div class="mainwrap"><div id="scopebar"></div><main id="view" tabindex="-1"></main></div>
      <nav class="tabbar" data-raw>${tab[0]}${tab[1]}<button class="fab" id="fab" aria-label="${L('Besuch planen', 'Plan a visit')}">+</button>${tab[2]}<a href="#apps">${L('Bereiche', 'Areas')}</a></nav>
    </div>`;
    $('#addBtn').onclick = $('#fab').onclick = () => BS.visitForm();
    bindFoot(); return;
  }
  if (sec === 'goals') {
    const nav = ZI.NAV.map(([k, de, en]) => `<a href="#ziele/${k}" data-k="${k}">${L(de, en)}</a>`);
    const tab = [...ZI.NAV.slice(0, 4), ['mehr', 'Mehr', 'More']].map(([k, de, en, , sde, sen]) => `<a href="#ziele/${k}" data-k="${k}">${L(sde || de, sen || en)}</a>`);
    root().innerHTML = `<div class="layout">
      <nav class="side" data-raw><a class="small" href="#apps">‹ ${L('Alle Bereiche', 'All areas')}</a><a class="brand" href="#ziele">${L('Ziele', 'Goals')}</a>${nav.join('')}${foot()}</nav>
      <div class="mainwrap"><div id="scopebar"></div><main id="view" tabindex="-1"></main></div>
      <nav class="tabbar" data-raw>${tab.join('')}</nav>
    </div>`;
    bindFoot(); return;
  }
  if (sec === 'kids') {
    root().innerHTML = `<div class="layout">
      <nav class="side" data-raw><a class="small" href="#apps">‹ ${L('Alle Bereiche', 'All areas')}</a><a class="brand" href="#kinder">${L('Kinder', 'Children')}</a><div id="kdnav"></div>${foot()}</nav>
      <div class="mainwrap"><div id="scopebar"></div><main id="view" tabindex="-1"></main></div>
    </div>`;
    bindFoot(); return;
  }
  root().innerHTML = `<div class="layout">
    <nav class="side"><a class="small" href="#apps" data-raw>‹ ${L('Alle Bereiche', 'All areas')}</a><a class="brand" href="#start">Finanzen</a>${NAV.map(([k, l]) => `<a href="#${k}" data-k="${k}">${l}</a>`).join('')}
      <button class="primary add" id="addBtn">+ Buchung</button>${foot()}</nav>
    <div class="mainwrap"><div id="scopebar"></div><main id="view" tabindex="-1"></main></div>
    <nav class="tabbar"><a href="#start" data-k="start">Übersicht</a><a href="#buchungen" data-k="buchungen">Buchungen</a><button class="fab" id="fab" aria-label="Neue Buchung">+</button><a href="#konten" data-k="konten">Konten</a><a href="#menu" data-k="menu">Mehr</a></nav>
  </div>`;
  $('#addBtn').onclick = $('#fab').onclick = () => V1.editTx(null);
  bindFoot();
}
// Startseite: Bereich wählen
function hub(view) {
  const lg = lang();
  view.innerHTML = `<div class="hub" data-raw>
    <div class="row between"><span class="muted small">${h(app.user.email || '')}</span><div class="seg langseg"><button data-lang="de" class="${lg === 'de' ? 'on' : ''}">DE</button><button data-lang="en" class="${lg === 'en' ? 'on' : ''}">EN</button></div></div>
    <h1>${L('Was möchtest du öffnen?', 'What would you like to open?')}</h1>
    <div class="tiles">
      <a class="tile fin" href="#start"><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="12" width="36" height="26" rx="5"/><path d="M6 20h36M14 30h8"/></svg><b>${L('Finanzen', 'Finances')}</b><span>${L('Konten, Buchungen, Budgets, Darlehen', 'Accounts, transactions, budgets, loans')}</span></a>
      <a class="tile home" href="#haushalt"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 22L24 9l16 13v17H8z"/><path d="M19 39V28h10v11"/></svg><b>${L('Haushalt', 'Household')}</b><span>${h(HH.summary())}</span></a>
      <a class="tile guests" href="#besuch"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 26h28a14 14 0 0 1-28 0z"/><path d="M6 26h36M24 12v4M17 14l2 3M31 14l-2 3"/></svg><b>${L('Besuch', 'Entertaining')}</b><span>${h(BS.summary())}</span></a>
      <a class="tile goals" href="#ziele"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="8"/><path d="M24 24L38 10"/></svg><b>${L('Ziele', 'Goals')}</b><span>${h(ZI.summary() + KD.waiting())}</span></a>
      <a class="tile kids" href="#kinder"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 7l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z"/></svg><b>${L('Kinder', 'Children')}</b><span>${h(KD.summary())}</span></a>
    </div>
    <p class="small"><a href="#" id="hubBio" hidden>${L('Mit Fingerabdruck / Face ID schützen', 'Protect with fingerprint / Face ID')}</a><span id="hubBioSep" hidden> · </span><a href="#" id="hubLock">${L('Sperren', 'Lock')}</a></p></div>`;
  if (!app.bio) BIO.available().then(ok => { if (ok && $('#hubBio')) { $('#hubBio').hidden = $('#hubBioSep').hidden = false; } });
  $('#hubBio').onclick = e => { e.preventDefault(); bioSetup(() => route(true)); };
  view.querySelector('.langseg').onclick = e => { const l = e.target.closest('button')?.dataset.lang; if (l && l !== lang()) setLang(l); };
  $('#hubLock').onclick = e => { e.preventDefault(); lock(); };
}
function scopeBar() {
  const el = $('#scopebar'); if (!el) return; const m = app.model;
  el.hidden = false; const sc = m.scope, lg = lang();
  // oben: links Privat/GmbH/Gesamt (wenn GmbH vorhanden), rechts Sprachumschalter DE/EN
  const home = `<a class="hubbtn" href="#apps" title="${L('Alle Bereiche', 'All areas')}" aria-label="${L('Alle Bereiche', 'All areas')}">${HOUSE}</a>`;
  el.innerHTML = `<div class="row between"><div class="row">${home}${app.section === 'fin' && m.hasGmbH ? `<div class="seg"><button data-scope="p" class="${sc === 'p' ? 'on' : ''}">Privat</button><button data-scope="g" class="${sc === 'g' ? 'on' : ''}">GmbH</button><button data-scope="all" class="${sc === 'all' ? 'on' : ''}">Gesamt</button></div>` : ''}</div>
    <div class="seg langseg" data-raw title="Sprache / Language"><button data-lang="de" class="${lg === 'de' ? 'on' : ''}">DE</button><button data-lang="en" class="${lg === 'en' ? 'on' : ''}">EN</button></div></div>`;
  el.onclick = e => { const b = e.target.closest('button'); if (!b) return; const s = b.dataset.scope, l = b.dataset.lang;
    if (s && s !== m.scope) { m.setScope(s); route(true); } if (l && l !== lang()) setLang(l); };
}
export function route(keepScroll) {
  // Kinderbereich mit Eltern-PIN: erst nach Eingabe weiter
  if (KD.isLocked() && !/^#kinder(\/|$)/.test(location.hash)) {
    const to = location.hash || '#apps', ask = app.section === 'kids';
    history.replaceState(null, '', '#kinder'); if (ask) KD.gate(() => { location.hash = to; });
  }
  const [k, ...rest] = (location.hash.slice(1) || 'apps').split('/');
  const sec = k === 'apps' ? 'hub' : k === 'haushalt' ? 'home' : k === 'besuch' ? 'guests' : k === 'ziele' ? 'goals' : k === 'kinder' ? 'kids' : 'fin';
  if (sec !== app.section) frame(sec);
  const view = $('#view'); if (!view) return;
  const y = window.scrollY, done = () => { if (keepScroll === true) window.scrollTo(0, y); else window.scrollTo(0, 0); };
  if (sec === 'hub') { hub(view); return done(); }
  scopeBar();
  if (sec === 'home') {
    const sub = HH.ROUTES[rest[0]] ? rest[0] : 'heute';
    $$('[data-k]').forEach(a => a.classList.toggle('on', a.dataset.k === sub));
    try { HH.ROUTES[sub](view, rest.slice(1)); } catch (e) { console.error(e); view.innerHTML = `<div class="note">Fehler: ${h(e.message)}</div>`; }
    return done();
  }
  if (sec === 'guests') {
    const sub = BS.ROUTES[rest[0]] ? rest[0] : 'besuche';
    $$('[data-k]').forEach(a => a.classList.toggle('on', a.dataset.k === (sub === 'v' ? 'besuche' : sub)));
    try { BS.ROUTES[sub](view, rest.slice(1).map(decodeURIComponent)); } catch (e) { console.error(e); view.innerHTML = `<div class="note">Fehler: ${h(e.message)}</div>`; }
    return done();
  }
  if (sec === 'kids') {
    const id = rest[0] ? decodeURIComponent(rest[0]) : '';
    $('#kdnav').innerHTML = KD.nav().map(([i, n]) => `<a href="#kinder/${h(i)}" class="${i === id ? 'on' : ''}">${h(n)}</a>`).join('');
    try { KD.view(view, [id]); } catch (e) { console.error(e); view.innerHTML = `<div class="note">Fehler: ${h(e.message)}</div>`; }
    return done();
  }
  if (sec === 'goals') {
    const sub = ZI.ROUTES[rest[0]] ? rest[0] : 'heute';
    $$('[data-k]').forEach(a => a.classList.toggle('on', a.dataset.k === sub || (a.dataset.k === 'mehr' && sub === 'erinnern') || (a.dataset.k === 'mehr' && ZI.NAV.slice(4).some(n => n[0] === sub)) || (a.dataset.k === 'heute' && sub === 'journal')));
    try { ZI.ROUTES[sub](view, rest.slice(1).map(decodeURIComponent)); } catch (e) { console.error(e); view.innerHTML = `<div class="note">Fehler: ${h(e.message)}</div>`; }
    return done();
  }
  if (k === 'menu') { $$('[data-k]').forEach(a => a.classList.toggle('on', a.dataset.k === 'menu')); return menu(view); }
  const fn = ROUTES[k] || V1.start;
  $$('[data-k]').forEach(a => a.classList.toggle('on', a.dataset.k === k || (k === 'konto' && a.dataset.k === 'konten') || (k === 'projekt' && a.dataset.k === 'projekte')));
  try { fn(view, rest.map(decodeURIComponent)); } catch (e) { console.error(e); view.innerHTML = `<div class="note">Fehler: ${h(e.message)}</div>`; }
  done();
}
function menu(view) {
  view.innerHTML = `<h1>Mehr</h1><div class="menu"><a href="#apps" data-raw>${L('‹ Alle Bereiche (Finanzen, Haushalt, Besuch, Ziele, Kinder)', '‹ All areas (Finances, Household, Entertaining, Goals, Children)')}</a>${NAV.slice(3).map(([k, l]) => `<a href="#${k}">${l}</a>`).join('')}<a href="#" id="lg2" data-raw>${lang() === 'en' ? 'Sprache: Deutsch' : 'Language: English'}</a><a href="#" id="lk2">Sperren</a></div>`;
  $('#lg2').onclick = e => { e.preventDefault(); setLang(lang() === 'en' ? 'de' : 'en'); };
  $('#lk2').onclick = e => { e.preventDefault(); lock(); };
}

// ---------- Über „Teilen“ empfangene Belege ----------
async function sharedReceipts() {
  try {
    const files = await takeSharedFiles(); if (!files.length) return;
    const r = await V2.importReceipts(files);
    toast(`${files.length} Beleg(e) empfangen` + (r.matched ? `, ${r.matched} automatisch zugeordnet` : '') + (r.open ? `, ${r.open} im Eingang` : ''));
    if (r.open) location.hash = '#belege';
  } catch (e) { console.warn('share', e); }
  try { const n = await V2.matchInbox(); if (n) toast(n + ' Beleg(e) aus dem Eingang zugeordnet'); } catch {}
}

// ---------- Abgleich zwischen Geräten ----------
function startSync() {
  const tick = async () => { if (document.visibilityState !== 'visible' || document.querySelector('dialog')) return; try { await app.vault.sync(); } catch (e) { console.warn('sync', e); } };
  document.addEventListener('visibilitychange', tick);
  setInterval(tick, 30000);
}
// ---------- Automatisches Backup ----------
export async function autoBackup() {
  try {
    if (!(await backupDue())) return;
    const r = await backupToFolder(app.store, { interactive: false });
    if (r.needsClick) { app.backupNeedsClick = true; route(true); }
    else if (r.ok) toast('Backup gespeichert: ' + r.name);
  } catch (e) { console.warn('backup', e); }
}

startI18n();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
boot();

// Tabellen auf dem Handy: Spaltenüberschrift als Beschriftung je Zelle
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; c.dataset.l = c.closest('table').querySelector('thead tr')?.cells[i]?.textContent || ''; } }).observe(document, { childList: true, subtree: true });
