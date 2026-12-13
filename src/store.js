// Speicher-Adapter. Beide speichern nur verschlüsselte Zeilen {id, data, rev}.
// - SupabaseStore: Cloud (Login, eigene Zeilen per Row-Level-Security)
// - LocalStore: nur dieses Gerät (IndexedDB) – zum Testen oder ohne Cloud
import { createClient } from '@supabase/supabase-js';

// ---------- kleines IndexedDB-Hilfsmodul ----------
function idb(name, stores) {
  return new Promise((res, rej) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => stores.forEach(s => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s));
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
function tx(db, store, mode, fn) {
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode); const s = t.objectStore(store);
    let out; Promise.resolve(fn(s, v => (out = v))).catch(rej);
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

// Geräte-Speicher: Einstellungen, Ordner-Handle fürs Backup, gemerkter Schlüssel (nicht exportierbar)
let _dev;
async function devDb() { return _dev || (_dev = await idb('finanzapp-device', ['kv'])); }
export const device = {
  async get(k) { const db = await devDb(); return tx(db, 'kv', 'readonly', (s, set) => req(s.get(k)).then(set)); },
  async set(k, v) { const db = await devDb(); return tx(db, 'kv', 'readwrite', s => req(s.put(v, k))); },
  async del(k) { const db = await devDb(); return tx(db, 'kv', 'readwrite', s => req(s.delete(k))); }
};

export class LocalStore {
  constructor() { this.kind = 'local'; }
  async init() { this.db = await idb('finanzapp-local', ['rows', 'files']); return this; }
  async session() { return { user: { id: 'local', email: 'Nur dieses Gerät' } }; }
  async signOut() {}
  async getKeyring() { const r = await this._get('keyring'); return r ? JSON.parse(r.data) : null; }
  async putKeyring(k) { const r = await this._get('keyring'); return this.put('keyring', JSON.stringify(k), r ? r.rev : 0); }
  _get(id) { return tx(this.db, 'rows', 'readonly', (s, set) => req(s.get(id)).then(set)); }
  async list() { return (await tx(this.db, 'rows', 'readonly', (s, set) => req(s.getAll()).then(set))).filter(r => r.id !== 'keyring'); }
  async listSince(ts) { return (await this.list()).filter(r => r.updated_at > ts); }
  async put(id, data, expectedRev) {
    const cur = await this._get(id);
    if ((cur ? cur.rev : 0) !== expectedRev) return { conflict: true };
    const row = { id, data, rev: expectedRev + 1, updated_at: new Date().toISOString() };
    await tx(this.db, 'rows', 'readwrite', s => req(s.put(row, id)));
    return { ok: true, rev: row.rev, updated_at: row.updated_at };
  }
  async get(id) { return this._get(id); }
  async del(id) { await tx(this.db, 'rows', 'readwrite', s => req(s.delete(id))); }
  async wipe() { await tx(this.db, 'rows', 'readwrite', s => req(s.clear())); await tx(this.db, 'files', 'readwrite', s => req(s.clear())); }
  async putFile(name, bytes) { await tx(this.db, 'files', 'readwrite', s => req(s.put(bytes, name))); }
  async getFile(name) { return tx(this.db, 'files', 'readonly', (s, set) => req(s.get(name)).then(set)); }
  async delFile(name) { await tx(this.db, 'files', 'readwrite', s => req(s.delete(name))); }
  async listFiles() { return tx(this.db, 'files', 'readonly', (s, set) => req(s.getAllKeys()).then(set)); }
}

export class SupabaseStore {
  constructor(url, anonKey) {
    this.kind = 'supabase';
    this.sb = createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  }
  async init() { return this; }
  async session() { const { data } = await this.sb.auth.getSession(); return data.session ? { user: data.session.user } : null; }
  async signIn(email, password) { const { error } = await this.sb.auth.signInWithPassword({ email, password }); if (error) throw new Error(deErr(error.message)); }
  async signUp(email, password) { const { data, error } = await this.sb.auth.signUp({ email, password }); if (error) throw new Error(deErr(error.message)); return data; }
  async signOut() { await this.sb.auth.signOut(); }
  async uid() { return (await this.session())?.user.id; }
  async getKeyring() { const r = await this.get('keyring'); return r ? JSON.parse(r.data) : null; }
  async putKeyring(k) { const r = await this.get('keyring'); return this.put('keyring', JSON.stringify(k), r ? r.rev : 0); }
  async get(id) {
    const { data, error } = await this.sb.from('vault').select('id,data,rev,updated_at').eq('id', id).maybeSingle();
    if (error) throw error; return data;
  }
  async list() {
    const out = []; const page = 500;
    for (let from = 0; ; from += page) {
      const { data, error } = await this.sb.from('vault').select('id,data,rev,updated_at').neq('id', 'keyring').order('id').range(from, from + page - 1);
      if (error) throw error; out.push(...data); if (data.length < page) break;
    }
    return out;
  }
  async listSince(ts) {
    const { data, error } = await this.sb.from('vault').select('id,data,rev,updated_at').gt('updated_at', ts).neq('id', 'keyring');
    if (error) throw error; return data;
  }
  async put(id, data, expectedRev) {
    // updated_at setzt der Server (Trigger), damit Geräte mit abweichender Uhr nichts verpassen
    if (expectedRev === 0) {
      const { data: row, error } = await this.sb.from('vault').insert({ id, data, rev: 1 }).select('rev,updated_at').single();
      if (error) { if (error.code === '23505') return { conflict: true }; throw error; }
      return { ok: true, rev: row.rev, updated_at: row.updated_at };
    }
    const { data: rows, error } = await this.sb.from('vault').update({ data, rev: expectedRev + 1 }).eq('id', id).eq('rev', expectedRev).select('rev,updated_at');
    if (error) throw error;
    if (!rows.length) return { conflict: true };
    return { ok: true, rev: rows[0].rev, updated_at: rows[0].updated_at };
  }
  async del(id) { const { error } = await this.sb.from('vault').delete().eq('id', id); if (error) throw error; }
  async wipe() {
    const uid = await this.uid();
    const { error } = await this.sb.from('vault').delete().neq('id', '__none__'); if (error) throw error;
    const names = await this.listFiles(); if (names.length) await this.sb.storage.from('belege').remove(names.map(n => uid + '/' + n));
  }
  async putFile(name, bytes) {
    const uid = await this.uid();
    const { error } = await this.sb.storage.from('belege').upload(uid + '/' + name, new Blob([bytes], { type: 'application/octet-stream' }), { upsert: true, contentType: 'application/octet-stream' });
    if (error) throw error;
  }
  async getFile(name) {
    const uid = await this.uid();
    const { data, error } = await this.sb.storage.from('belege').download(uid + '/' + name);
    if (error) throw error; return new Uint8Array(await data.arrayBuffer());
  }
  async delFile(name) { const uid = await this.uid(); await this.sb.storage.from('belege').remove([uid + '/' + name]); }
  async listFiles() {
    const uid = await this.uid(); const out = [];
    for (let off = 0; ; off += 1000) {
      const { data, error } = await this.sb.storage.from('belege').list(uid, { limit: 1000, offset: off });
      if (error) throw error; out.push(...data.map(f => f.name)); if (data.length < 1000) break;
    }
    return out;
  }
}

function deErr(m) {
  const map = {
    'Invalid login credentials': 'E-Mail oder Passwort falsch.',
    'Email not confirmed': 'E-Mail noch nicht bestätigt – bitte den Link in der Bestätigungsmail anklicken.',
    'User already registered': 'Für diese E-Mail gibt es schon ein Konto.'
  };
  return map[m] || m;
}
