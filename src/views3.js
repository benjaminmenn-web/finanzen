// Einrichtung (Speicherort, Tresor, Wiederherstellungsschlüssel), Erst-Übernahme, Einstellungen.
import { app, shell, lock, autoBackup, bioSetup, bioOff } from './app.js';
import * as BIO from './biolock.js';
import { h, $, $$, eur, dDE, toast, modal, confirmBox, accOptions, parseNum, num2, progressBox } from './ui.js';
import { device } from './store.js';
import { rewrapPass, newRecovery } from './crypto.js';
import { readMoneyPlan } from './mpimport.js';
import { canPickFolder, pickFolder, folderState, backupToFolder, backupBlob, readBackupFile, restoreBackup, exportCSV, exportJSON, download, stampName } from './backup.js';
import { today } from './model.js';
import { lang, setLang } from './i18n.js';

const root = () => $('#app');
const M = () => app.model, Vt = () => app.vault;

// ---------- Speicherort ----------
export function setupStorage(done) {
  root().innerHTML = `<main class="gate"><section class="card">
  <h1>Willkommen</h1><p>Wo sollen deine (verschlüsselten) Daten liegen?</p>
  <form id="sf"><label class="opt"><input type="radio" name="m" value="supabase" checked> <b>Eigene Cloud (Supabase)</b><span class="small muted">Auf allen Geräten, auch am Handy. Supabase sieht nur verschlüsselte Daten.</span></label>
  <div id="sbx"><label>Supabase-Projekt-URL<input name="url" placeholder="https://xxxx.supabase.co"></label><label>Anon/Publishable Key<input name="key" placeholder="eyJ… oder sb_publishable_…"></label></div>
  <label class="opt"><input type="radio" name="m" value="local"> <b>Nur dieses Gerät</b><span class="small muted">Ohne Konto, Daten bleiben in diesem Browser. Zum Ausprobieren oder als Notfall-Lösung mit einem Backup.</span></label>
  <button class="primary">Weiter</button></form></section></main>`;
  const f = $('#sf');
  f.onchange = () => { $('#sbx').hidden = f.m.value !== 'supabase'; };
  f.onsubmit = e => {
    e.preventDefault();
    if (f.m.value === 'local') return done({ mode: 'local' });
    const url = f.url.value.trim().replace(/\/$/, ''), key = f.key.value.trim();
    if (!/^https:\/\/.+/.test(url) || key.length < 20) return toast('Bitte URL und Key aus Supabase eintragen (Project Settings → API).', 'err');
    done({ mode: 'supabase', url, key });
  };
}

// ---------- Tresor anlegen ----------
export function createVault(onPass) {
  root().innerHTML = `<main class="gate"><section class="card"><h1>Tresor einrichten</h1>
  <p>Wähle eine <b>Passphrase</b>. Damit werden deine Daten auf deinen Geräten ver- und entschlüsselt. Sie wird nirgends gespeichert oder übertragen.</p>
  <p class="small muted">Tipp: 4–5 zufällige Wörter, z. B. „Laterne Kiesel Fahrrad Honig Mond“. Mindestens 12 Zeichen.</p>
  <form id="vf"><label>Passphrase<input type="password" name="a" minlength="12" required autocomplete="new-password"></label>
  <label>Wiederholen<input type="password" name="b" minlength="12" required autocomplete="new-password"></label>
  <button class="primary">Tresor anlegen</button></form></section></main>`;
  $('#vf').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if (f.a.value !== f.b.value) return toast('Die Passphrasen stimmen nicht überein.', 'err');
    f.querySelector('button').disabled = true; f.querySelector('button').textContent = 'Erzeuge Schlüssel …';
    await onPass(f.a.value);
  };
}
export function showRecovery(text, first) {
  return new Promise(res => {
    const d = modal(`<h2>Dein Wiederherstellungsschlüssel</h2>
    <p>Falls du die Passphrase vergisst, kommst du <b>nur</b> hiermit wieder an deine Daten. Niemand sonst kann helfen – auch kein Support.</p>
    <p class="reckey">${h(text)}</p>
    <p>Bitte ausdrucken oder abschreiben und sicher aufbewahren (z. B. bei den Hausunterlagen). Nicht unverschlüsselt in OneDrive oder per Mail ablegen.</p>
    <div class="row"><button id="cp">Kopieren</button><button id="pr">Drucken</button></div>
    <label class="check"><input type="checkbox" id="ok"> Ich habe den Schlüssel sicher notiert.</label>
    <div class="row end"><button class="primary" id="go" disabled>Weiter</button></div>`, { onClose: () => res() });
    if (first) { d.querySelector('.x').remove(); d.addEventListener('cancel', e => e.preventDefault()); }
    $('#ok', d).onchange = e => { $('#go', d).disabled = !e.target.checked; };
    $('#go', d).onclick = () => d.close();
    $('#cp', d).onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Kopiert'); } catch { toast('Kopieren nicht möglich', 'err'); } };
    $('#pr', d).onclick = () => { const w = window.open('', '_blank'); if (!w) return toast('Popup blockiert', 'err'); w.document.write(`<title>Wiederherstellungsschlüssel</title><body style="font:16px system-ui;padding:40px"><h1>Finanzen – Wiederherstellungsschlüssel</h1><p>Erstellt am ${new Date().toLocaleDateString('de-DE')}</p><p style="font:600 22px ui-monospace,monospace;letter-spacing:1px;word-break:break-all">${h(text)}</p><p>Damit lassen sich die verschlüsselten Finanzdaten öffnen, wenn die Passphrase vergessen wurde. Sicher aufbewahren.</p></body>`); w.document.close(); w.print(); };
  });
}

// ---------- Erst-Einrichtung der Daten ----------
export function onboarding() {
  root().innerHTML = `<main class="gate wide"><section class="card"><h1>Daten übernehmen</h1>
  <div class="choices">
    <div><h2>Aus MoneyPlan</h2><p>Wähle deine MoneyPlan-Datendatei. Bei dir: <code>C:\\ProgramData\\MoneyPlan\\BenjaminMenndata.accdb</code> (ggf. vorher kopieren, wenn MoneyPlan offen ist). Die Datei wird nur hier im Browser gelesen und verschlüsselt gespeichert.</p>
      <label class="btn primary">MoneyPlan-Datei wählen<input type="file" id="mp" accept=".accdb,.mdb" hidden></label></div>
    <div><h2>Aus einem Backup</h2><p>Eine Backup-Datei dieser App wiederherstellen.</p><label class="btn">Backup wählen<input type="file" id="bk" accept=".gz,.json" hidden></label></div>
    <div><h2>Leer beginnen</h2><p>Mit einem einfachen Kontenplan starten.</p><button id="em">Leer beginnen</button></div>
  </div></section></main>`;
  $('#mp').onchange = e => importMoneyPlan(e.target.files[0], true);
  $('#bk').onchange = e => restoreFlow(e.target.files[0]);
  $('#em').onclick = async () => { await Vt().replaceAll(emptyMeta(), []); shell(); };
}
export async function importMoneyPlan(file, first) {
  if (!file) return;
  const p = progressBox('MoneyPlan-Daten übernehmen');
  try {
    const { meta, tx, stats } = await readMoneyPlan(file, msg => p.set(0.1, msg));
    if (!first && Vt().meta) { // eigene Einstellungen & Ergänzungen behalten
      const old = Vt().meta;
      meta.settings = { ...meta.settings, ...old.settings };
      meta.rules = old.rules || []; meta.inbox = old.inbox || [];
      for (const l of meta.loans) { const o = old.loans.find(x => x.acc === l.acc); if (o) for (const k of ['fixedUntil', 'payment', 'payDay', 'extraPct', 'bank', 'note', 'amount', 'start', 'rate']) if (o[k] != null && o[k] !== '') l[k] = o[k]; }
      const oldDocs = new Map([...Vt().tx.values()].filter(t => t.docs).map(t => [t.id, t.docs]));
      for (const t of tx) if (oldDocs.has(t.id)) t.docs = oldDocs.get(t.id);
    }
    p.set(0.2, `${stats.tx} Buchungen (${dDE(stats.from)} – ${dDE(stats.to)}), ${stats.accounts} Konten – verschlüssele und speichere …`);
    await Vt().replaceAll(meta, tx, (d, n) => p.set(0.2 + 0.8 * d / n));
    p.close(); toast(`${stats.tx} Buchungen übernommen`);
    location.hash = '#start'; shell(); autoBackup();
  } catch (e) { p.close(); console.error(e); toast('Übernahme fehlgeschlagen: ' + e.message, 'err'); }
}
async function restoreFlow(file) {
  if (!file) return;
  try {
    const bk = await readBackupFile(file);
    if (!(await confirmBox(`Backup vom ${new Date(bk.created).toLocaleString('de-DE')} wiederherstellen? Alle aktuellen Daten in diesem Speicher werden ersetzt. Danach brauchst du die Passphrase, die zum Zeitpunkt des Backups galt.`, { ok: 'Wiederherstellen', danger: true }))) return;
    const p = progressBox('Stelle wieder her …');
    await restoreBackup(app.store, bk, (d, n) => p.set(d / n));
    await device.del('dek:' + app.user.id);
    p.close(); location.reload();
  } catch (e) { toast(e.message, 'err'); }
}
function emptyMeta() {
  const cats = [[1, 1, 'Einnahmen'], [2, 2, 'Bankkonten'], [3, 2, 'Bargeld'], [6, 2, 'Sparkonten'], [7, 3, 'Aufgenommene Darlehen'], [8, 3, 'Verliehenes Geld'], [9, 4, 'Haushalt'], [10, 4, 'Haus & Nebenkosten'], [11, 4, 'Auto'], [12, 4, 'Allgemeine Ausgaben'], [13, 4, 'Spenden & Geschenke'], [14, 5, 'Vermögenswerte'], [21, 7, 'Projekte']]
    .map(([id, c, name]) => ({ id, cls: c, name, inactive: false, gift: id === 13 }));
  const acc = [[1, 2, 'Girokonto'], [2, 3, 'Bargeld'], [3, 1, 'Gehalt'], [4, 1, 'Sonstige Einnahmen'], [5, 9, 'Lebensmittel'], [6, 9, 'Drogerie'], [7, 10, 'Strom'], [8, 10, 'Versicherungen'], [9, 11, 'Tanken'], [10, 12, 'Kleidung'], [11, 12, 'Zinsen'], [12, 12, 'Bankgebühren'], [13, 13, 'Spenden']]
    .map(([id, cat, name]) => ({ id, cat, name, inactive: false, ob: 0 }));
  return { v: 1, classes: [[1, 'Einnahmen'], [2, 'Geldkonten'], [3, 'Darlehen'], [4, 'Ausgaben'], [5, 'Vermögen'], [6, 'Import'], [7, 'Projekte']].map(([id, name]) => ({ id, name })), cats, accounts: acc, loans: [], recur: [], budgets: [], projects: [], assets: [], recon: [], rules: [], settings: { defaultPay: 1, interestAcc: 11, currency: 'EUR' } };
}

// ---------- Einstellungen ----------
export async function einstellungen(view, [sub]) {
  if (sub === 'konten') return kontenVerwalten(view);
  const m = M(), s = m.meta.settings;
  const fs = await folderState();
  view.innerHTML = `<h1>Einstellungen</h1>
  <section class="card"><h2>Sprache / Language</h2><div class="seg" data-raw><button data-lang="de" class="${lang() === 'de' ? 'on' : ''}">Deutsch</button><button data-lang="en" class="${lang() === 'en' ? 'on' : ''}">English</button></div></section>
  <section class="card"><h2>Bereiche</h2>${m.hasGmbH
    ? `<p>Privat und <b>${h(m.meta.entities.find(e => e.id === 'g').name)}</b> werden getrennt geführt. Oben schaltest du zwischen Privat, GmbH und Gesamt um; „Gesamt“ zeigt dein Nettovermögen aus beidem.</p><p class="small muted">Welches Konto zu welchem Bereich gehört, stellst du unter Konten & Kategorien verwalten ein. Eine Buchung darf nie Konten aus beiden Bereichen enthalten.</p><button id="gmbhAcc">GmbH-Konten ergänzen</button><p class="small muted"></p>`
    : `<p>Die Finanzen deiner GmbH getrennt von den privaten führen – mit gemeinsamem Nettovermögen in der Ansicht „Gesamt“.</p><button class="primary" id="gmbh">GmbH-Bereich einrichten</button>`}</section>
  <section class="card"><h2>Backup</h2>
    <p>Backups sind <b>verschlüsselt</b> – du kannst sie bedenkenlos in OneDrive ablegen. Zum Öffnen brauchst du deine Passphrase (bzw. den Wiederherstellungsschlüssel).</p>
    ${canPickFolder() ? `<p>Automatisch: ${fs.handle ? `Ordner <b>${h(fs.name)}</b>${fs.last ? ', letztes Backup ' + new Date(fs.last).toLocaleString('de-DE') : ', noch kein Backup'}` : '<span class="neg">kein Ordner gewählt</span>'}</p>
    <p class="small muted">Wähle einen Ordner in deinem OneDrive (z. B. <code>OneDrive\\Finanzen\\Backup</code>). Beim Öffnen der App am PC wird automatisch gesichert, wenn das letzte Backup älter als das Intervall ist. Die letzten ${fs.keep || 30} Backups bleiben erhalten.</p>
    <div class="row wrap"><button id="pf">${fs.handle ? 'Anderen Ordner wählen' : 'Backup-Ordner wählen'}</button>${fs.handle ? '<button class="primary" id="bn">Jetzt sichern</button>' : ''}
    <label class="inline">Intervall <select id="bi">${[12, 24, 72, 168].map(x => `<option value="${x}"${x === ((fs.every) || 24) ? ' selected' : ''}>${x < 24 ? x + ' Std.' : x / 24 + ' Tag(e)'}</option>`).join('')}</select></label></div>`
    : '<p class="muted">Automatische Ordner-Backups gehen in Chrome oder Edge am PC. Hier kannst du ein Backup herunterladen.</p>'}
    <div class="row wrap"><button id="bd">Backup herunterladen</button><label class="btn">Backup wiederherstellen<input type="file" id="br" accept=".gz,.json" hidden></label></div></section>
  <section class="card"><h2>Sicherheit</h2>
    <p>Speicher: <b>${app.store.kind === 'local' ? 'nur dieses Gerät' : 'Supabase'}</b> · ${h(app.user.email || '')}</p>
    <p id="bioLine" class="muted small">Fingerabdruck / Face ID: wird geprüft …</p>
    <div class="row wrap"><button id="bioBtn" hidden></button><button id="cp">Passphrase ändern</button><button id="nr">Neuen Wiederherstellungsschlüssel</button><button id="lk">Sperren (Schlüssel auf diesem Gerät vergessen)</button>${app.store.kind !== 'local' ? '<button id="so">Abmelden</button>' : ''}</div></section>
  <section class="card"><h2>Standardkonten</h2><form id="sd" class="g2">
    <label>Zahlkonto für neue Buchungen<select name="defaultPay">${accOptions(m, s.defaultPay, { filter: a => m.isMoney(a.id) })}</select></label>
    <label>Zinskonto für Darlehensraten<select name="interestAcc">${accOptions(m, s.interestAcc, { filter: a => m.isExpense(a.id) })}</select></label></form></section>
  <section class="card"><h2>Kontierungsregeln</h2><p class="small muted">Entstehen beim Bank-Import („als Regel merken“). Text-Teil → Konto.</p>
    ${(m.meta.rules || []).length ? `<table class="list">${m.meta.rules.map(r => `<tr><td>„${h(r.q)}“</td><td>${h(m.accName(r.acc))}</td><td>${h(r.text || '')}</td><td><button class="link" data-rr="${h(r.id)}">×</button></td></tr>`).join('')}</table>` : '<p class="muted">Noch keine Regeln.</p>'}</section>
  <section class="card"><h2>KI (optional)</h2><p>Belege auslesen und unbekannte Bankumsätze kontieren – mit deinem eigenen Anthropic-API-Schlüssel (console.anthropic.com). Gesendet wird nur der jeweilige Beleg bzw. Umsatz und nur, wenn du auf „KI lesen“ bzw. „per KI kontieren“ klickst. Der Schlüssel wird verschlüsselt gespeichert.</p>
    <form id="ai" class="g2"><label>API-Schlüssel<input name="aiKey" type="password" value="${h(s.aiKey || '')}" placeholder="sk-ant-…" autocomplete="off"></label><label>Modell<input name="aiModel" value="${h(s.aiModel || 'claude-haiku-5-5')}"></label></form></section>
  <section class="card"><h2>Daten</h2>
    <div class="row wrap"><a class="btn" href="#einstellungen/konten">Konten & Kategorien verwalten</a><label class="btn">MoneyPlan erneut übernehmen<input type="file" id="mp" accept=".accdb,.mdb" hidden></label></div>
    <p class="small muted">Erneute Übernahme ersetzt alle Buchungen durch den Stand aus MoneyPlan (z. B. solange du beide Programme parallel nutzt). Deine Darlehensangaben, Regeln, KI-Einstellungen und Belege bleiben erhalten.</p>
    <div class="row wrap"><button id="ec">Buchungen als CSV (Excel)</button><button id="ej">Alles als JSON</button></div>
    <p class="small neg">Achtung: CSV/JSON-Exporte sind unverschlüsselt.</p></section>`;
  $('#gmbh')?.addEventListener('click', () => setupGmbH(view));
  $('#gmbhAcc')?.addEventListener('click', () => gmbhAccounts());
  $('#pf')?.addEventListener('click', async () => { try { await pickFolder(); toast('Ordner gewählt'); await runBackup(); einstellungen(view, []); } catch (e) { if (e.name !== 'AbortError') toast(e.message, 'err'); } });
  $('#bn')?.addEventListener('click', async () => { await runBackup(); einstellungen(view, []); });
  $('#bi')?.addEventListener('change', async e => { await device.set('backupEveryH', +e.target.value); toast('Gespeichert'); });
  $('#bd').onclick = async () => { const p = progressBox('Erstelle Backup …'); try { download(await backupBlob(app.store, { withFiles: true }, (d, n) => p.set(d / n)), stampName('Finanzen-Backup', 'json.gz')); } finally { p.close(); } };
  $('#br').onchange = e => restoreFlow(e.target.files[0]);
  $('#lk').onclick = () => lock();
  $('#so')?.addEventListener('click', async () => { await device.del('dek:' + app.user.id); await app.store.signOut(); location.reload(); });
  $('#cp').onclick = changePass;
  BIO.available().then(ok => {
    const line = $('#bioLine'), b = $('#bioBtn'); if (!line) return;
    if (app.bio) { line.textContent = app.bio.mode === 'prf' ? 'Fingerabdruck / Face ID: an – der Schlüssel auf diesem Gerät ist damit verschlüsselt.' : 'Fingerabdruck / Face ID: an (einfache Variante: Abfrage vor dem Öffnen).'; b.textContent = 'Fingerabdruck / Face ID ausschalten'; b.hidden = false; b.onclick = () => bioOff(() => einstellungen(view, [])); }
    else if (ok) { line.textContent = 'Fingerabdruck / Face ID: aus. Damit öffnet sich die App auf diesem Gerät nur nach deiner Bestätigung.'; b.textContent = 'Fingerabdruck / Face ID einrichten'; b.className = 'primary'; b.hidden = false; b.onclick = () => bioSetup(() => einstellungen(view, [])); }
    else line.textContent = 'Fingerabdruck / Face ID: auf diesem Gerät bzw. in diesem Browser nicht verfügbar.';
  });
  $('#nr').onclick = async () => {
    const d = modal(`<h2>Neuer Wiederherstellungsschlüssel</h2><p>Der alte Schlüssel wird damit ungültig.</p><form id="nf"><label>Aktuelle Passphrase<input type="password" name="p" required></label><div class="row end"><button class="primary">Erzeugen</button></div></form>`);
    $('#nf', d).onsubmit = async e => { e.preventDefault(); try { const { keyring, recoveryText } = await newRecovery(await app.store.getKeyring(), e.target.p.value); d.close(); await showRecovery(recoveryText, true); await app.store.putKeyring(keyring); toast('Neuer Schlüssel aktiv'); } catch { toast('Passphrase ist falsch.', 'err'); } };
  };
  $('#sd').onchange = async e => { const f = e.currentTarget; await Vt().saveMeta(meta => { meta.settings.defaultPay = +f.defaultPay.value || null; meta.settings.interestAcc = +f.interestAcc.value || null; }); toast('Gespeichert'); };
  $('#ai').onchange = async e => { const f = e.currentTarget; await Vt().saveMeta(meta => { meta.settings.aiKey = f.aiKey.value.trim() || undefined; meta.settings.aiModel = f.aiModel.value.trim() || undefined; }); toast('Gespeichert'); };
  view.addEventListener('click', e => { const l = e.target.dataset.lang; if (l && l !== lang()) setLang(l); });
  view.addEventListener('click', async e => { const id = e.target.dataset.rr; if (id) { await Vt().saveMeta(meta => { meta.rules = meta.rules.filter(r => r.id !== id); }); } });
  $('#mp').onchange = async e => { const f = e.target.files[0]; if (f && await confirmBox('Alle Buchungen durch den Stand aus dieser MoneyPlan-Datei ersetzen?', { ok: 'Übernehmen', danger: true })) importMoneyPlan(f, false); };
  $('#ec').onclick = () => download(exportCSV(m), stampName('Buchungen', 'csv'));
  $('#ej').onclick = () => download(exportJSON(Vt()), stampName('Finanzen-Export', 'json'));
}
async function runBackup() {
  const p = progressBox('Sichere in deinen Ordner …');
  try { const r = await backupToFolder(app.store, { interactive: true }, (d, n) => p.set(d / n)); app.backupNeedsClick = false; toast('Backup gespeichert: ' + r.name); }
  catch (e) { toast(e.message, 'err'); } finally { p.close(); }
}
function changePass() {
  const d = modal(`<h2>Passphrase ändern</h2><form id="pf"><label>Aktuelle Passphrase<input type="password" name="o" autocomplete="current-password"></label>
    <details><summary>Aktuelle Passphrase vergessen?</summary><label>Wiederherstellungsschlüssel<input name="r" autocomplete="off"></label></details>
    <label>Neue Passphrase<input type="password" name="a" minlength="12" required autocomplete="new-password"></label><label>Wiederholen<input type="password" name="b" minlength="12" required autocomplete="new-password"></label>
    <div class="row end"><button class="primary">Ändern</button></div></form>`);
  $('#pf', d).onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if (f.a.value !== f.b.value) return toast('Neue Passphrasen stimmen nicht überein.', 'err');
    try { const kr = await rewrapPass(await app.store.getKeyring(), { oldPass: f.o.value || null, recovery: f.r.value || null }, f.a.value); await app.store.putKeyring(kr); d.close(); toast('Passphrase geändert. Andere Geräte müssen neu entsperrt werden, wenn sie gesperrt sind.'); }
    catch { toast('Aktuelle Passphrase bzw. Wiederherstellungsschlüssel ist falsch.', 'err'); }
  };
}

// ---------- GmbH-Bereich ----------
function setupGmbH(view) {
  const m = M();
  const cand = m.meta.accounts.filter(a => /invest|gmbh/i.test(a.name));
  const d = modal(`<h2>GmbH-Bereich einrichten</h2><form id="gf">
    <label>Name der Gesellschaft<input name="name" value="Benjamin Menn Invest GmbH" required></label>
    <p>Angelegt werden: GmbH-Bankkonto, Beteiligungen (z. B. an der DuraGroup, Wert über „Wert erfassen“), Einnahmen (Dividenden, Zinsen) und Ausgaben (Steuerberatung, Bankgebühren, Steuern, Sonstiges). Weitere Konten kannst du jederzeit ergänzen.</p>
    ${cand.map(a => `<fieldset><legend>Vorhandenes Konto „${h(a.name)}“ (${eur(m.balance(a.id))})</legend>
      <label class="check"><input type="radio" name="c${a.id}" value="bank" checked> ist das <b>Bankkonto der GmbH</b> → in den GmbH-Bereich verschieben</label>
      <label class="check"><input type="radio" name="c${a.id}" value="stake"> ist meine <b>private Beteiligung / Stammeinlage</b> → bleibt privat, wird in „Gesamt“ herausgerechnet</label>
      <label class="check"><input type="radio" name="c${a.id}" value="keep"> nicht ändern</label></fieldset>`).join('')}
    <div class="row end"><button class="primary">Einrichten</button></div></form>`, { wide: true });
  $('#gf', d).onsubmit = async e => {
    e.preventDefault(); const f = e.target; const choice = Object.fromEntries(cand.map(a => [a.id, f['c' + a.id].value]));
    await Vt().saveMeta(meta => {
      meta.entities = [{ id: 'p', name: 'Privat' }, { id: 'g', name: f.name.value.trim(), short: 'GmbH' }];
      let cid = Math.max(...meta.cats.map(c => c.id)), aid = Math.max(...meta.accounts.map(a => a.id));
      const cat = (cls, name) => { const c = { id: ++cid, cls, name, inactive: false, ent: 'g' }; meta.cats.push(c); return c.id; };
      const acc = (catId, name) => { meta.accounts.push({ id: ++aid, cat: catId, name, inactive: false, ob: 0, ent: 'g' }); return aid; };
      const cBank = cat(2, 'GmbH Bankkonten'), cBet = cat(5, 'GmbH Beteiligungen'), cInc = cat(1, 'GmbH Einnahmen'), cExp = cat(4, 'GmbH Ausgaben');
      cat(3, 'GmbH Darlehen');
      let hasBank = false;
      for (const a of cand) {
        const x = meta.accounts.find(y => y.id === a.id);
        if (choice[a.id] === 'bank') { x.ent = 'g'; x.cat = cBank; hasBank = true; }
        if (choice[a.id] === 'stake') { x.elim = true; }
      }
      if (!hasBank) acc(cBank, 'GmbH Bankkonto');
      acc(cBet, 'Beteiligung DuraGroup');
      acc(cInc, 'Dividenden'); acc(cInc, 'Zinserträge GmbH');
      for (const n of ['Steuerberatung GmbH', 'Bankgebühren GmbH', 'Steuern GmbH (KSt/GewSt)', 'Sonstige Kosten GmbH']) acc(cExp, n);
    });
    d.close(); toast('GmbH-Bereich eingerichtet'); M().setScope('g'); location.hash = '#konten';
  };
}

// ---------- GmbH-Konten ergänzen (Holding: Beteiligung, Verkäuferdarlehen, Eigenkapital, Kosten) ----------
// Legt nur fehlende Konten an (Vergleich über den Namen im GmbH-Bereich); persönliche Angaben kommen aus dem Dialog, nicht aus dem Code.
const GMBH_SET = [
  [8, 'GmbH Eigenkapital', ['Stammkapital', 'Gewinnausschüttungen an Gesellschafter']],
  [3, 'GmbH Darlehen', ['Verrechnungskonto Gesellschafter']],
  [5, 'GmbH Beteiligungen', []],
  [1, 'GmbH Einnahmen', ['Dividenden', 'Zinserträge GmbH', 'Sonstige Erträge GmbH']],
  [4, 'GmbH Ausgaben', ['Gründungskosten (Notar, Gericht)', 'Steuerberatung & Jahresabschluss', 'Rechts- und Beratungskosten', 'Zinsaufwand Verkäuferdarlehen', 'Bankgebühren GmbH',
    'Beiträge (IHK, Transparenzregister, Unternehmensregister)', 'Rundfunkbeitrag GmbH', 'Versicherungen GmbH', 'Büro, Porto & Software GmbH', 'Steuern GmbH (KSt/GewSt)', 'Quellensteuer Ausland', 'Sonstige Kosten GmbH']]
];
export function gmbhAccounts() {
  const m = M(), have = new Set(m.meta.accounts.filter(a => m.ent(a.id) === 'g').map(a => a.name.toLowerCase()));
  const privStake = m.meta.accounts.some(a => m.ent(a.id) === 'p' && a.elim);
  const privVr = m.meta.accounts.some(a => m.ent(a.id) === 'p' && /^verrechnungskonto gmbh$/i.test(a.name));
  const row = (n, k) => `<label class="check"><input type="checkbox" name="a" value="${h(k)}" ${have.has(n.toLowerCase()) ? 'disabled' : 'checked'}> ${h(n)}${have.has(n.toLowerCase()) ? ' <span class="tag">vorhanden</span>' : ''}</label>`;
  const d = modal(`<h2>GmbH-Konten ergänzen</h2><form id="ga">
    <p>Konten für eine Holding-GmbH, die eine Beteiligung hält und per Verkäuferdarlehen gekauft hat. Vorhandene Konten bleiben unverändert, du kannst alles später umbenennen.</p>
    <p class="small muted">Keine Umsatzsteuerkonten: Eine GmbH, die nur Beteiligungen hält, ist in der Regel keine Unternehmerin im Sinne der Umsatzsteuer. Rechnungen werden dann mit dem Bruttobetrag gebucht. Klär das bitte mit deinem Steuerberater.</p>
    <label>Beteiligung an (Name der Gesellschaft)<input name="bet" value="DuraGroup" placeholder="z. B. DuraGroup"></label>
    <label>Verkäuferdarlehen – ein Darlehensgeber pro Zeile<textarea name="vd" rows="2" placeholder="z. B. Verkäufer 1&#10;Verkäufer 2"></textarea></label>
    ${GMBH_SET.map(([cls, cat, list], gi) => list.length ? `<fieldset><legend>${h(m.meta.classes.find(c => c.id === cls)?.name || 'Eigenkapital')} · ${h(cat)}</legend>${list.map((n, i) => row(n, gi + ':' + i)).join('')}</fieldset>` : '').join('')}
    <fieldset><legend>Privat (Gegenseite zur GmbH)</legend>${privStake ? '' : `<label class="check"><input type="checkbox" name="ps" checked> „Beteiligung ${h(m.entName('g'))}“ – deine Stammeinlage, in „Gesamt“ herausgerechnet</label>`}
      ${privVr ? '<p class="small muted">„Verrechnungskonto GmbH“ ist vorhanden.</p>' : '<label class="check"><input type="checkbox" name="pv" checked> „Verrechnungskonto GmbH“ – für Geld, das du der GmbH leihst oder das sie dir schuldet</label>'}</fieldset>
    <div class="row end"><button type="button" data-close>Abbrechen</button><button class="primary">Anlegen</button></div></form>`, { wide: true });
  $('#ga', d).onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    const pick = new Set($$('input[name=a]:checked', f).map(x => x.value));
    const bet = f.bet.value.trim(), lenders = f.vd.value.split('\n').map(x => x.trim()).filter(Boolean);
    let added = 0;
    await Vt().saveMeta(meta => {
      if (!meta.classes.some(c => c.id === 8)) meta.classes.push({ id: 8, name: 'Eigenkapital' });
      let cid = Math.max(...meta.cats.map(c => c.id)), aid = Math.max(...meta.accounts.map(a => a.id));
      const catOf = (cls, name) => (meta.cats.find(c => c.cls === cls && c.ent === 'g' && c.name === name) || meta.cats.find(c => c.cls === cls && c.ent === 'g')
        || (meta.cats.push({ id: ++cid, cls, name, inactive: false, ent: 'g' }), meta.cats[meta.cats.length - 1])).id;
      const add = (cls, cat, name, extra = {}) => { if (have.has(name.toLowerCase())) return; have.add(name.toLowerCase()); meta.accounts.push({ id: ++aid, cat: catOf(cls, cat), name, inactive: false, ob: 0, ent: 'g', ...extra }); added++; };
      GMBH_SET.forEach(([cls, cat, list], gi) => list.forEach((n, i) => { if (pick.has(gi + ':' + i)) add(cls, cat, n); }));
      if (bet) add(5, 'GmbH Beteiligungen', 'Beteiligung ' + bet);
      for (const l of lenders) add(3, 'GmbH Darlehen', 'Verkäuferdarlehen ' + l);
      if (!privStake && f.ps?.checked) {
        const pc = meta.cats.find(c => c.cls === 5 && (c.ent || 'p') === 'p') || (meta.cats.push({ id: ++cid, cls: 5, name: 'Vermögenswerte', inactive: false }), meta.cats[meta.cats.length - 1]);
        meta.accounts.push({ id: ++aid, cat: pc.id, name: 'Beteiligung ' + (meta.entities.find(x => x.id === 'g')?.name || 'GmbH'), inactive: false, ob: 0, ent: 'p', elim: true }); added++;
      }
      if (!privVr && f.pv?.checked) {
        const lc = meta.cats.find(c => c.cls === 3 && (c.ent || 'p') === 'p' && /verliehen/i.test(c.name)) || meta.cats.find(c => c.cls === 3 && (c.ent || 'p') === 'p') || (meta.cats.push({ id: ++cid, cls: 3, name: 'Verliehenes Geld', inactive: false }), meta.cats[meta.cats.length - 1]);
        meta.accounts.push({ id: ++aid, cat: lc.id, name: 'Verrechnungskonto GmbH', inactive: false, ob: 0, ent: 'p' }); added++;
      }
    });
    d.close(); toast(added ? added + ' Konten angelegt' : 'Alle Konten waren schon vorhanden');
  };
}

// ---------- Konten & Kategorien ----------
function kontenVerwalten(view) {
  const m = M();
  const cats = [...m.meta.cats].sort((a, b) => a.cls - b.cls || a.name.localeCompare(b.name, 'de'));
  view.innerHTML = `<p><a href="#einstellungen">← Einstellungen</a></p><div class="row between"><h1>Konten & Kategorien</h1><div class="row"><button id="nk">+ Kategorie</button><button class="primary" id="na">+ Konto</button></div></div>
  <label class="check"><input type="checkbox" id="si"> inaktive Konten zeigen</label>
  ${cats.map(c => `<section class="card"><div class="row between"><h2>${h(c.name)} <span class="small muted">${h(m.meta.classes.find(x => x.id === c.cls)?.name)}</span></h2><button class="link" data-ec="${c.id}">umbenennen</button></div>
    <table class="list">${m.meta.accounts.filter(a => a.cat === c.id).sort((a, b) => a.name.localeCompare(b.name, 'de')).map(a => `<tr class="${a.inactive ? 'inact' : ''}"><td>${h(a.name)}${a.inactive ? ' <span class="tag">inaktiv</span>' : ''}${m.hasGmbH && m.ent(a.id) === 'g' ? ' <span class="tag">GmbH</span>' : ''}${a.elim ? ' <span class="tag">in Gesamt herausgerechnet</span>' : ''}</td><td class="num">${eur(m.balance(a.id))}</td><td><button class="link" data-ea="${a.id}">bearbeiten</button></td></tr>`).join('')}</table></section>`).join('')}`;
  const tog = () => view.classList.toggle('showinact', $('#si').checked); $('#si').onchange = tog; tog();
  $('#na').onclick = () => editAccount(null);
  $('#nk').onclick = () => editCat(null);
  view.onclick = e => { if (e.target.dataset.ea) editAccount(m.acc(+e.target.dataset.ea)); if (e.target.dataset.ec) editCat(m.catMap().get(+e.target.dataset.ec)); };
}
function editAccount(a) {
  const m = M(), isNew = !a;
  a = a || { id: null, cat: null, name: '', inactive: false, ob: 0, obDate: today(), iban: '', ent: m.scope === 'g' ? 'g' : 'p' };
  const catOpts = [...m.meta.cats].sort((x, y) => x.cls - y.cls).map(c => `<option value="${c.id}"${c.id === a.cat ? ' selected' : ''}>${h(m.meta.classes.find(x => x.id === c.cls)?.name)} · ${h(c.name)}</option>`).join('');
  const d = modal(`<h2>${isNew ? 'Neues Konto' : h(a.name)}</h2><form id="af">
    <div class="g2"><label>Name<input name="name" value="${h(a.name)}" required></label><label>Kategorie<select name="cat" required><option value="">—</option>${catOpts}</select></label></div>
    <div class="g3"><label>Anfangssaldo<input name="ob" inputmode="decimal" value="${num2(a.ob || 0)}"></label><label>am<input type="date" name="obDate" value="${a.obDate || ''}"></label><label>IBAN<input name="iban" value="${h(a.iban || '')}"></label></div>
    ${m.hasGmbH ? `<div class="g2"><label>Bereich<select name="ent"><option value="p"${m.ent(a.id ?? -1) !== 'g' && a.ent !== 'g' ? ' selected' : ''}>Privat</option><option value="g"${a.ent === 'g' || (a.id && m.ent(a.id) === 'g') ? ' selected' : ''}>${h(m.meta.entities.find(e => e.id === 'g').name)}</option></select></label>
    <label class="check"><input type="checkbox" name="elim" ${a.elim ? 'checked' : ''}> in „Gesamt“ herausrechnen (Beteiligung an der eigenen GmbH)</label></div>` : ''}
    <label class="check"><input type="checkbox" name="inactive" ${a.inactive ? 'checked' : ''}> inaktiv (ausblenden)</label>
    <div class="row end"><button class="primary">Speichern</button></div></form>`, { wide: true });
  $('#af', d).onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    const v = { name: f.name.value.trim(), cat: +f.cat.value, ob: parseNum(f.ob.value) || 0, obDate: f.obDate.value || null, iban: f.iban.value.replace(/\s/g, ''), inactive: f.inactive.checked };
    if (f.ent) { v.ent = f.ent.value; v.elim = f.elim.checked; }
    if (!v.cat) return toast('Kategorie wählen', 'err');
    if (a.id && v.ent && v.ent !== m.ent(a.id)) { // Bereich wechseln: Buchungen mit Konten des bisherigen Bereichs würden gemischt
      const n = [...Vt().tx.values()].filter(t => [...t.f, ...t.o].some(l => l[0] === a.id) && [...t.f, ...t.o].some(l => l[0] !== a.id && m.ent(l[0]) !== v.ent)).length;
      if (n && !(await confirmBox(`„${a.name}“ wird in ${n} Buchung${n === 1 ? '' : 'en'} zusammen mit Konten aus „${m.entName(m.ent(a.id))}“ verwendet. Nach dem Wechsel mischen diese Buchungen Privat und GmbH und müssen korrigiert oder aufgeteilt werden (Liste unter Konten). Trotzdem wechseln?`, { ok: 'Wechseln' }))) return;
    }
    await Vt().saveMeta(meta => { const x = meta.accounts.find(y => y.id === a.id); if (x) Object.assign(x, v, { inactiveDate: v.inactive ? (x.inactiveDate || today()) : null }); else meta.accounts.push({ ...v, id: Math.max(0, ...meta.accounts.map(y => y.id)) + 1 }); });
    d.close(); toast('Gespeichert');
  };
}
function editCat(c) {
  const m = M(), isNew = !c;
  const d = modal(`<h2>${isNew ? 'Neue Kategorie' : 'Kategorie umbenennen'}</h2><form id="cf"><label>Name<input name="name" value="${h(c?.name || '')}" required></label>
    ${isNew ? `<label>Klasse<select name="cls">${m.meta.classes.map(x => `<option value="${x.id}">${h(x.name)}</option>`).join('')}</select></label>` : ''}
    <div class="row end"><button class="primary">Speichern</button></div></form>`);
  $('#cf', d).onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    await Vt().saveMeta(meta => { if (c) meta.cats.find(x => x.id === c.id).name = f.name.value.trim(); else meta.cats.push({ id: Math.max(...meta.cats.map(x => x.id)) + 1, cls: +f.cls.value, name: f.name.value.trim(), inactive: false, ...(m.hasGmbH && m.scope === 'g' ? { ent: 'g' } : {}) }); });
    d.close(); toast('Gespeichert');
  };
}
