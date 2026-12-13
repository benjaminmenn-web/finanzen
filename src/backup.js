// Backups: verschlüsselt (sicher für OneDrive), automatisch in einen gewählten Ordner, plus Klartext-Export.
import { b64 } from './crypto.js';
import { device } from './store.js';
import { today, txAmount } from './model.js';

export const canPickFolder = () => typeof window.showDirectoryPicker === 'function';

// Verschlüsseltes Komplett-Backup: genau die Zeilen, wie sie gespeichert sind (Chiffretext) + Schlüsselbund
export async function makeBackup(store, { withFiles = true } = {}, progress = () => {}) {
  const keyring = await store.getKeyring();
  const rows = (await store.list()).map(r => ({ id: r.id, data: r.data }));
  const files = {};
  if (withFiles) {
    const names = await store.listFiles(); let i = 0;
    for (const n of names) { files[n] = b64.enc(await store.getFile(n)); progress(++i, names.length); }
  }
  return { format: 'finanzapp-backup', v: 1, created: new Date().toISOString(), encrypted: true, keyring, rows, files };
}
export async function backupBlob(store, opts, progress) {
  const json = JSON.stringify(await makeBackup(store, opts, progress));
  const gz = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(gz).blob();
}
export async function readBackupFile(file) {
  let buf = new Uint8Array(await file.arrayBuffer());
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const obj = JSON.parse(new TextDecoder().decode(buf));
  if (obj.format !== 'finanzapp-backup' || !obj.keyring || !Array.isArray(obj.rows)) throw new Error('Keine gültige Backup-Datei.');
  return obj;
}
// Backup in den aktuellen Speicher zurückspielen (ersetzt alles)
export async function restoreBackup(store, bk, progress = () => {}) {
  await store.wipe();
  await store.putKeyring(bk.keyring);
  let i = 0; const total = bk.rows.length + Object.keys(bk.files || {}).length;
  for (const r of bk.rows) { await store.put(r.id, r.data, 0); progress(++i, total); }
  for (const [n, d] of Object.entries(bk.files || {})) { await store.putFile(n, b64.dec(d)); progress(++i, total); }
}

// ---------- Automatisches Backup in einen Ordner (z. B. OneDrive) ----------
export async function pickFolder() {
  const h = await window.showDirectoryPicker({ id: 'finanzapp-backup', mode: 'readwrite' });
  await device.set('backupDir', h); return h;
}
export async function folderState() {
  const h = await device.get('backupDir'); if (!h) return { handle: null };
  let perm = 'prompt'; try { perm = await h.queryPermission({ mode: 'readwrite' }); } catch {}
  return { handle: h, perm, name: h.name, last: await device.get('lastBackup'), keep: (await device.get('backupKeep')) || 30, every: (await device.get('backupEveryH')) || 24 };
}
// Muss aus einem Klick heraus aufgerufen werden, falls die Berechtigung neu bestätigt werden muss
export async function backupToFolder(store, { interactive = false, withFiles = true } = {}, progress) {
  const st = await folderState(); if (!st.handle) throw new Error('Kein Backup-Ordner gewählt.');
  if (st.perm !== 'granted') {
    if (!interactive) return { needsClick: true };
    if ((await st.handle.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('Zugriff auf den Backup-Ordner wurde nicht erlaubt.');
  }
  const blob = await backupBlob(store, { withFiles }, progress);
  const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
  const name = `Finanzen-Backup_${stamp}.json.gz`;
  const fh = await st.handle.getFileHandle(name, { create: true });
  const w = await fh.createWritable(); await w.write(blob); await w.close();
  // alte Backups aufräumen (die neuesten N behalten)
  const all = [];
  for await (const [n, e] of st.handle.entries()) if (e.kind === 'file' && /^Finanzen-Backup_.*\.json\.gz$/.test(n)) all.push(n);
  all.sort().reverse();
  for (const n of all.slice(st.keep)) { try { await st.handle.removeEntry(n); } catch {} }
  const at = new Date().toISOString(); await device.set('lastBackup', at);
  return { ok: true, name, size: blob.size, at };
}
export async function backupDue() {
  const st = await folderState(); if (!st.handle) return false;
  const every = (await device.get('backupEveryH')) || 24;
  return !st.last || (Date.now() - Date.parse(st.last)) > every * 3600e3;
}

// ---------- Klartext-Export (unverschlüsselt!) ----------
export function exportCSV(model) {
  const esc = s => '"' + String(s ?? '').replace(/"/g, '""') + '"';
  const n = x => x.toFixed(2).replace('.', ',');
  const lines = ['Datum;Text;Art;Von;An;Betrag;Notiz'];
  for (const t of model.sortedTxAsc()) {
    lines.push([t.d, esc(t.t), esc(t.r), esc(t.f.map(l => model.accName(l[0]) + (t.f.length > 1 ? ' ' + n(l[1]) : '')).join(' + ')),
      esc(t.o.map(l => model.accName(l[0]) + (t.o.length > 1 ? ' ' + n(l[1]) : '')).join(' + ')), n(txAmount(t)), esc(t.n)].join(';'));
  }
  return new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
}
export function exportJSON(vault) {
  return new Blob([JSON.stringify({ format: 'finanzapp-export', v: 1, created: new Date().toISOString(), encrypted: false, meta: vault.meta, tx: [...vault.tx.values()] })], { type: 'application/json' });
}
export function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
export const stampName = (base, ext) => `${base}_${today()}.${ext}`;
