// Entsperren mit Fingerabdruck / Face ID (WebAuthn, Passkey auf diesem Gerät).
// Modus "prf": Der Passkey liefert über die PRF-Erweiterung ein Geheimnis, nur nach Fingerabdruck/Face ID.
//   Daraus wird ein Schlüssel abgeleitet, der den Datenschlüssel (DEK) auf diesem Gerät verpackt.
//   Ohne Fingerabdruck liegt auf dem Gerät nur der verpackte Schlüssel – die Daten bleiben verschlüsselt.
// Modus "gate": Gerät kann kein PRF (ältere Systeme). Dann bleibt der Schlüssel wie bei
//   „entsperrt bleiben“ auf dem Gerät, die App verlangt aber Fingerabdruck/Face ID vor dem Öffnen.
import { device } from './store.js';
import { b64 } from './crypto.js';

const te = new TextEncoder(), subtle = crypto.subtle;
const SALT = te.encode('finanzen-app-biolock-v1');
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const key = uid => 'bio:' + uid;

export const get = uid => device.get(key(uid));
export const supported = () => !!(window.isSecureContext && window.PublicKeyCredential && navigator.credentials?.create);
export async function available() {
  if (!supported()) return false;
  try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}

async function kekFrom(secret) {
  const base = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: SALT, info: te.encode('dek-wrap') }, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
}
async function assertion(id) {
  const a = await navigator.credentials.get({ publicKey: {
    challenge: rnd(32), rpId: location.hostname, userVerification: 'required', timeout: 120000,
    allowCredentials: [{ type: 'public-key', id: b64.dec(id) }],
    extensions: { prf: { eval: { first: SALT } } }
  } });
  const r = a.getClientExtensionResults?.()?.prf?.results?.first;
  return r ? new Uint8Array(r) : null;
}

// Einrichten in Schritten, jeder Schritt direkt nach einem Antippen (sonst lehnt das Handy ab).
// 1) register: Schlüssel anlegen – bewusst NICHT als synchronisierter Passkey (residentKey: discouraged).
//    Android legt ihn dann fest im Gerät ab, ohne Passwort-Manager wie Samsung Pass oder Google.
export async function register(uid, email) {
  const cred = await navigator.credentials.create({ publicKey: {
    rp: { name: 'Finanzen', id: location.hostname },
    user: { id: te.encode(String(uid)).slice(0, 64), name: email || 'Finanzen', displayName: email || 'Finanzen' },
    challenge: rnd(32), timeout: 120000,
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'discouraged', requireResidentKey: false, userVerification: 'required' },
    extensions: { prf: { eval: { first: SALT } } }
  } });
  const ext = cred.getClientExtensionResults?.()?.prf || {};
  return { id: b64.enc(cred.rawId), secret: ext.results?.first ? new Uint8Array(ext.results.first) : null, prf: ext.enabled };
}
// 2) falls nötig: Geheimnis per Anmeldung holen
export const secretFor = id => assertion(id);
// 3) speichern. dek muss exportierbar sein (frisch mit Passphrase/Wiederherstellungsschlüssel entpackt).
export async function save(uid, id, secret, dek) {
  if (secret) {
    const kek = await kekFrom(secret), iv = rnd(12);
    const ct = await subtle.wrapKey('raw', dek, kek, { name: 'AES-GCM', iv });
    await device.set(key(uid), { id, mode: 'prf', w: { iv: b64.enc(iv), ct: b64.enc(ct) }, at: Date.now() });
    await device.del('dek:' + uid); // kein unverpackter Schlüssel mehr auf dem Gerät
    return 'prf';
  }
  await device.set(key(uid), { id, mode: 'gate', at: Date.now() });
  return 'gate';
}
export const errText = e => e?.name === 'NotAllowedError' ? 'Abgebrochen oder vom Handy abgelehnt.'
  : e?.name === 'InvalidStateError' ? 'Auf diesem Handy gibt es schon einen Schlüssel für die App. Bitte erneut versuchen.'
  : e?.name === 'SecurityError' ? 'Der Browser erlaubt das auf dieser Adresse nicht (' + e.message + ').'
  : (e?.name ? e.name + ': ' : '') + (e?.message || e);

// Entsperren: liefert den Sitzungs-DEK (prf) bzw. true (gate, Schlüssel liegt als „entsperrt bleiben“ vor)
export async function unlock(uid) {
  const rec = await get(uid); if (!rec) throw new Error('Nicht eingerichtet');
  const secret = await assertion(rec.id);
  if (rec.mode === 'gate') return true;
  if (!secret) throw new Error('Dieses Gerät hat kein Geheimnis geliefert. Bitte mit Passphrase entsperren und Fingerabdruck neu einrichten.');
  const kek = await kekFrom(secret);
  return subtle.unwrapKey('raw', b64.dec(rec.w.ct), kek, { name: 'AES-GCM', iv: b64.dec(rec.w.iv) }, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export const disable = uid => device.del(key(uid));
