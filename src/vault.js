// Tresor: hält die entschlüsselten Daten im Speicher und schreibt Änderungen verschlüsselt zurück.
// Dokumente: "meta" (Stammdaten) und "tx-JJJJ-MM" (Buchungen eines Monats).
import { encryptJSON, decryptJSON, encryptBytes, decryptBytes } from './crypto.js';

export const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const monthOf = d => 'tx-' + d.slice(0, 7);

export class Vault {
  constructor(store, dek) {
    this.store = store; this.dek = dek;
    this.docs = new Map();   // id -> {rev, obj}
    this.tx = new Map();     // txId -> tx
    this.meta = null; this.lastSync = '1970-01-01T00:00:00Z';
    this.listeners = new Set();
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(what) { this.listeners.forEach(f => { try { f(what); } catch (e) { console.error(e); } }); }

  async _decRow(r) { return { rev: r.rev, obj: await decryptJSON(this.dek, r.data, r.id) }; }
  async load(progress) {
    const rows = await this.store.list();
    let done = 0;
    await Promise.all(rows.map(async r => {
      this.docs.set(r.id, await this._decRow(r));
      if (r.updated_at > this.lastSync) this.lastSync = r.updated_at;
      progress && progress(++done, rows.length);
    }));
    this._rebuild();
  }
  _rebuild() {
    this.meta = this.docs.get('meta')?.obj || null;
    this.tx.clear();
    for (const [id, d] of this.docs) if (id.startsWith('tx-')) for (const t of Object.values(d.obj.txs || {})) if (t) this.tx.set(t.id, t);
    this._sorted = null;
  }
  get empty() { return !this.meta; }
  sortedTx() { // neueste zuerst
    if (!this._sorted) this._sorted = [...this.tx.values()].sort((a, b) => b.d < a.d ? -1 : b.d > a.d ? 1 : (b.c || 0) - (a.c || 0));
    return this._sorted;
  }

  // Liest ein Dokument frisch vom Server (bei Konflikt)
  async _fresh(id) {
    const r = await this.store.get(id);
    if (!r) { this.docs.delete(id); return null; }
    const d = await this._decRow(r); this.docs.set(id, d); return d;
  }
  // Ändert ein Dokument: fn bekommt eine Kopie und ändert sie. Bei Konflikt (anderes Gerät) neu laden und fn erneut anwenden.
  async mutate(id, fn, init = () => ({})) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const cur = this.docs.get(id);
      const obj = structuredClone(cur ? cur.obj : init());
      const res = fn(obj);
      if (res === false) return;
      const data = await encryptJSON(this.dek, obj, id);
      const r = await this.store.put(id, data, cur ? cur.rev : 0);
      if (r.ok) { this.docs.set(id, { rev: r.rev, obj }); if (r.updated_at > this.lastSync) this.lastSync = r.updated_at; return obj; }
      await this._fresh(id);
    }
    throw new Error('Speichern fehlgeschlagen: Das Dokument wurde gleichzeitig auf einem anderen Gerät geändert. Bitte erneut versuchen.');
  }
  async saveMeta(fn) { await this.mutate('meta', fn, () => this.meta || {}); this._rebuild(); this.emit('meta'); }

  // Buchungen speichern/löschen. upserts: [tx], deletes: [txId]
  async saveTx(upserts = [], deletes = []) {
    const byDoc = new Map();
    const add = (doc, op) => { if (!byDoc.has(doc)) byDoc.set(doc, []); byDoc.get(doc).push(op); };
    for (const t of upserts) {
      const old = this.tx.get(t.id);
      if (old && monthOf(old.d) !== monthOf(t.d)) add(monthOf(old.d), { del: t.id });
      if (!t.c) t.c = Date.now();
      add(monthOf(t.d), { set: t });
    }
    for (const id of deletes) { const old = this.tx.get(id); if (old) add(monthOf(old.d), { del: id }); }
    for (const [doc, ops] of byDoc) {
      await this.mutate(doc, o => { o.txs = o.txs || {}; for (const op of ops) { if (op.set) o.txs[op.set.id] = op.set; else delete o.txs[op.del]; } }, () => ({ txs: {} }));
    }
    this._rebuild(); this.emit('tx');
  }

  // Massenimport (Übernahme): schreibt alle Dokumente neu
  async replaceAll(meta, txList, progress) {
    const months = new Map();
    for (const t of txList) { const m = monthOf(t.d); if (!months.has(m)) months.set(m, { txs: {} }); months.get(m).txs[t.id] = t; }
    const ids = ['meta', ...months.keys()];
    // alte Monatsdokumente, die es nicht mehr gibt, leeren
    for (const id of this.docs.keys()) if (id.startsWith('tx-') && !months.has(id)) { months.set(id, { txs: {} }); ids.push(id); }
    let done = 0;
    const queue = [...ids];
    const worker = async () => {
      while (queue.length) {
        const id = queue.shift();
        const obj = id === 'meta' ? meta : months.get(id);
        await this.mutate(id, o => { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, structuredClone(obj)); });
        progress && progress(++done, ids.length);
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    this._rebuild(); this.emit('all');
  }

  // Änderungen anderer Geräte holen
  async sync() {
    const rows = await this.store.listSince(this.lastSync);
    let changed = false;
    for (const r of rows) {
      const cur = this.docs.get(r.id);
      if (r.updated_at > this.lastSync) this.lastSync = r.updated_at;
      if (cur && cur.rev >= r.rev) continue;
      this.docs.set(r.id, await this._decRow(r)); changed = true;
    }
    if (changed) { this._rebuild(); this.emit('all'); }
    return changed;
  }

  // Belege (verschlüsselte Dateien)
  async putFile(file) {
    const id = newId('f');
    const bytes = new Uint8Array(await file.arrayBuffer());
    await this.store.putFile(id, await encryptBytes(this.dek, bytes, 'file:' + id));
    return { id, name: file.name || 'Beleg', type: file.type || 'application/octet-stream', size: bytes.length, at: new Date().toISOString() };
  }
  async getFile(f) {
    const enc = await this.store.getFile(f.id);
    return new Blob([await decryptBytes(this.dek, enc, 'file:' + f.id)], { type: f.type });
  }
  async delFile(f) { await this.store.delFile(f.id); }
}
