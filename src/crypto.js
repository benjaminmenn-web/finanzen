// Ende-zu-Ende-Verschlüsselung: alles wird im Browser verschlüsselt, bevor es das Gerät verlässt.
// Schlüssel-Hierarchie:
//   Passphrase --PBKDF2(600k)--> KEK_pass --wrap--> DEK
//   Wiederherstellungsschlüssel (256 Bit, zum Ausdrucken) = KEK_rec --wrap--> DEK
//   DEK (AES-256-GCM) verschlüsselt alle Dokumente und Belege.
const te = new TextEncoder(), td = new TextDecoder();
const subtle = crypto.subtle;
export const PBKDF2_ITER = 600000;

export const b64 = {
  enc(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); },
  dec(str) { const s = atob(str); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
};
const rnd = n => crypto.getRandomValues(new Uint8Array(n));

async function kekFromPass(pass, salt, iter = PBKDF2_ITER) {
  const base = await subtle.importKey('raw', te.encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
}
async function kekFromRecovery(raw) {
  return subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['wrapKey', 'unwrapKey']);
}
async function wrap(dek, kek) {
  const iv = rnd(12);
  const ct = await subtle.wrapKey('raw', dek, kek, { name: 'AES-GCM', iv });
  return { iv: b64.enc(iv), ct: b64.enc(ct) };
}
async function unwrap(w, kek, extractable = false) {
  return subtle.unwrapKey('raw', b64.dec(w.ct), kek, { name: 'AES-GCM', iv: b64.dec(w.iv) }, { name: 'AES-GCM' }, extractable, ['encrypt', 'decrypt']);
}

// Wiederherstellungsschlüssel als lesbare Gruppen (Crockford Base32, ohne I/L/O/U)
const ALPH = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function recoveryToText(raw) {
  let bits = 0, val = 0, out = '';
  for (const byte of raw) { val = (val << 8) | byte; bits += 8; while (bits >= 5) { out += ALPH[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += ALPH[(val << (5 - bits)) & 31];
  return out.match(/.{1,4}/g).join('-');
}
export function recoveryFromText(txt) {
  const s = txt.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  let bits = 0, val = 0; const out = [];
  for (const ch of s) { const i = ALPH.indexOf(ch); if (i < 0) throw new Error('Ungültiges Zeichen im Wiederherstellungsschlüssel'); val = (val << 5) | i; bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  if (out.length < 32) throw new Error('Wiederherstellungsschlüssel ist zu kurz');
  return new Uint8Array(out.slice(0, 32));
}

// Neuen Schlüsselbund anlegen. Liefert {keyring (darf gespeichert werden), dek, recoveryText (nur einmal anzeigen!)}
export async function createKeyring(pass) {
  const dek = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const salt = rnd(16), recRaw = rnd(32);
  const keyring = {
    v: 1, alg: 'AES-256-GCM', kdf: 'PBKDF2-SHA256', iter: PBKDF2_ITER, salt: b64.enc(salt),
    pass: await wrap(dek, await kekFromPass(pass, salt)),
    rec: await wrap(dek, await kekFromRecovery(recRaw)),
    created: new Date().toISOString()
  };
  keyring.check = await encryptJSON(await toSession(dek), { ok: true }, 'keyring-check');
  return { keyring, dek: await toSession(dek), recoveryText: recoveryToText(recRaw) };
}
export async function toSession(dek) { // nicht exportierbare Kopie für die laufende Sitzung
  const raw = await subtle.exportKey('raw', dek);
  return subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}
export async function unlockWithPass(keyring, pass) {
  try { return await unwrap(keyring.pass, await kekFromPass(pass, b64.dec(keyring.salt), keyring.iter)); }
  catch { throw new Error('Passphrase ist falsch.'); }
}
// Für Fingerabdruck-Einrichtung: exportierbarer Schlüssel, nur kurz im Speicher
export async function unlockForWrap(keyring, pass) {
  try { return await unwrap(keyring.pass, await kekFromPass(pass, b64.dec(keyring.salt), keyring.iter), true); }
  catch { throw new Error('Passphrase ist falsch.'); }
}
export async function unlockForWrapRecovery(keyring, txt) {
  try { return await unwrap(keyring.rec, await kekFromRecovery(recoveryFromText(txt)), true); }
  catch (e) { throw new Error(e.message.includes('Wiederherstellungsschlüssel') ? e.message : 'Wiederherstellungsschlüssel passt nicht.'); }
}
export async function unlockWithRecovery(keyring, txt) {
  try { return await unwrap(keyring.rec, await kekFromRecovery(recoveryFromText(txt))); }
  catch (e) { throw new Error(e.message.includes('Wiederherstellungsschlüssel') ? e.message : 'Wiederherstellungsschlüssel passt nicht.'); }
}
// Passphrase ändern (braucht aktuelle Passphrase oder Wiederherstellungsschlüssel)
export async function rewrapPass(keyring, { oldPass, recovery }, newPass) {
  const dek = oldPass
    ? await unwrap(keyring.pass, await kekFromPass(oldPass, b64.dec(keyring.salt), keyring.iter), true)
    : await unwrap(keyring.rec, await kekFromRecovery(recoveryFromText(recovery)), true);
  const salt = rnd(16);
  return { ...keyring, iter: PBKDF2_ITER, salt: b64.enc(salt), pass: await wrap(dek, await kekFromPass(newPass, salt)) };
}
export async function newRecovery(keyring, pass) {
  const dek = await unwrap(keyring.pass, await kekFromPass(pass, b64.dec(keyring.salt), keyring.iter), true);
  const recRaw = rnd(32);
  return { keyring: { ...keyring, rec: await wrap(dek, await kekFromRecovery(recRaw)) }, recoveryText: recoveryToText(recRaw) };
}

// Daten: gzip -> AES-GCM, Dokument-ID als "additional data" (verhindert Vertauschen von Dokumenten)
async function gzip(bytes) {
  if (typeof CompressionStream === 'undefined') return { z: 0, b: bytes };
  const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  return { z: 1, b: new Uint8Array(await new Response(s).arrayBuffer()) };
}
async function gunzip(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export async function encryptBytes(dek, bytes, aad) {
  const { z, b } = await gzip(bytes);
  const iv = rnd(12);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(aad) }, dek, b));
  const out = new Uint8Array(1 + 12 + ct.length);
  out[0] = z; out.set(iv, 1); out.set(ct, 13);
  return out;
}
export async function decryptBytes(dek, buf, aad) {
  const u = new Uint8Array(buf);
  const pt = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(1, 13), additionalData: te.encode(aad) }, dek, u.subarray(13)));
  return u[0] === 1 ? gunzip(pt) : pt;
}
export async function encryptJSON(dek, obj, aad) { return b64.enc(await encryptBytes(dek, te.encode(JSON.stringify(obj)), aad)); }
export async function decryptJSON(dek, str, aad) { return JSON.parse(td.decode(await decryptBytes(dek, b64.dec(str), aad))); }
export async function verifyKey(keyring, dek) { try { return (await decryptJSON(dek, keyring.check, 'keyring-check')).ok === true; } catch { return false; } }
