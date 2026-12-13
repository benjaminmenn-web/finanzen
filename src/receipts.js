// Belege auslesen ohne KI: PDF-Text (z. B. REWE-eBon) und TSE-QR-Code von Kassenbons.
// Alles läuft auf dem Gerät; nichts wird dafür an einen Dienst geschickt.
import { addDays, r2, txAmount } from './model.js';

const CHAINS = ['REWE', 'Lidl', 'Aldi', 'Edeka', 'Kaufland', 'Penny', 'Netto', 'Globus', 'dm-drogerie', 'dm', 'Rossmann', 'Müller', 'Hagebau', 'OBI', 'Bauhaus', 'Hornbach', 'toom', 'IKEA', 'Amazon', 'Tegut', 'Norma', 'Real', 'MediaMarkt', 'Saturn', 'Aral', 'Shell', 'Esso', 'Jet', 'Total', 'Deichmann', 'Apotheke', 'Bäckerei', 'McDonald', 'Burger King', 'XXXLutz', 'Decathlon', 'Thalia'];

// ---------- PDF ----------
export async function pdfText(blob) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', document.baseURI).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
  const lines = [];
  for (let p = 1; p <= Math.min(doc.numPages, 5); p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    // Text nach Zeilen (y-Position) gruppieren
    const rows = new Map();
    for (const it of tc.items) { if (!it.str) continue; const y = Math.round(it.transform[5]); if (!rows.has(y)) rows.set(y, []); rows.get(y).push([it.transform[4], it.str]); }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) lines.push(rows.get(y).sort((a, b) => a[0] - b[0]).map(x => x[1]).join(' ').replace(/\s+/g, ' ').trim());
  }
  return lines.filter(Boolean).join('\n');
}

const AMT = '(-?\\d{1,3}(?:[.\\s]\\d{3})*,\\d{2}|-?\\d+[.,]\\d{2})';
const toNum = s => Number(String(s).replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
export function parseReceiptText(text) {
  const out = { total: null, date: null, merchant: null };
  const lines = text.split('\n');
  const keys = [/^\s*(summe|gesamtsumme|gesamtbetrag|endbetrag|zu zahlen|zahlbetrag|total|betrag)\b/i, /\b(summe|gesamt|zu zahlen|total)\b/i];
  for (const re of keys) {
    for (const l of lines) {
      if (!re.test(l) || /zwischensumme|mwst|netto|steuer|rabatt|gespart/i.test(l)) continue;
      const m = [...l.matchAll(new RegExp(AMT, 'g'))].map(x => toNum(x[1])).filter(x => x > 0);
      if (m.length) { out.total = m.at(-1); break; }
    }
    if (out.total) break;
  }
  if (!out.total) { const all = [...text.matchAll(new RegExp(AMT + '\\s*(?:EUR|€)', 'g'))].map(x => toNum(x[1])); if (all.length) out.total = Math.max(...all); }
  const d = text.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})\b/);
  if (d) { const y = d[3].length === 2 ? '20' + d[3] : d[3]; out.date = `${y}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}`; }
  const head = lines.slice(0, 12).join(' ');
  const chain = CHAINS.find(c => new RegExp('\\b' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(head)) || CHAINS.find(c => new RegExp('\\b' + c + '\\b', 'i').test(text));
  out.merchant = chain || (lines.find(l => /[a-zäöü]{3}/i.test(l) && !/beleg|bon|kasse|datum/i.test(l)) || '').slice(0, 40) || null;
  if (out.total != null) out.total = r2(out.total);
  return out;
}

// ---------- QR-Code (TSE nach KassenSichV) ----------
// Format: V0;<Kassen-Seriennr>;<Prozesstyp>;<Prozessdaten>;<TA-Nr>;<Sig-Zähler>;<Start>;<Ende>;…
// Prozessdaten bei Kassenbeleg-V1: "Beleg^<Brutto je USt-Satz _-getrennt>^<Betrag>:<Bar|Unbar>_…"
export function parseTSE(s) {
  if (!s || !/^V0;/.test(s)) return null;
  const p = s.split(';');
  const data = p[3] || '';
  const parts = data.split('^');
  if (!/Kassenbeleg/i.test(p[2] || '') || parts.length < 2) return null;
  const total = r2(parts[1].split('_').reduce((a, x) => a + (Number(x) || 0), 0));
  const pays = (parts[2] || '').split('_').map(x => x.split(':')).filter(x => x[0]);
  const bar = pays.reduce((a, x) => a + (/^bar$/i.test(x[1] || '') ? Number(x[0]) || 0 : 0), 0);
  const time = (p[7] || p[6] || '').slice(0, 10);
  return { serial: p[1], total, date: /^\d{4}-\d{2}-\d{2}$/.test(time) ? time : null, pay: bar >= total - 0.005 && total > 0 ? 'Bar' : 'Unbar' };
}
export async function scanQR(blob) {
  const bmp = await createImageBitmap(blob);
  try {
    if ('BarcodeDetector' in window) {
      const det = new window.BarcodeDetector({ formats: ['qr_code'] });
      const codes = await det.detect(bmp);
      if (codes.length) return codes.map(c => c.rawValue);
    }
    // Rückfall ohne BarcodeDetector (z. B. iPhone): jsQR auf verkleinertem Bild
    const { default: jsQR } = await import('jsqr');
    const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    const ctx = c.getContext('2d'); ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const r = jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    return r ? [r.data] : [];
  } finally { bmp.close?.(); }
}

// Liest einen Beleg (PDF oder Bild) aus: {total, date, merchant, serial?, pay?, source}
export async function analyzeFile(file) {
  try {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')) {
      const txt = await pdfText(file); const r = parseReceiptText(txt);
      return { ...r, items: parseItems(txt), source: 'pdf' };
    }
    if ((file.type || '').startsWith('image/')) {
      const codes = await scanQR(file);
      for (const c of codes) { const t = parseTSE(c); if (t) return { ...t, merchant: null, source: 'qr' }; }
    }
  } catch (e) { console.warn('Beleg nicht lesbar', e); }
  return null;
}

// Passende Buchung finden: gleicher Betrag, Datum ±4 Tage, noch ohne Beleg. Nur bei genau einem Treffer.
export function findMatch(model, info) {
  if (!info?.total) return null;
  const from = info.date ? addDays(info.date, -4) : null, to = info.date ? addDays(info.date, 4) : null;
  const c = model.v.sortedTx().filter(t => Math.abs(txAmount(t) - info.total) < 0.005 && !(t.docs?.length) && (!from || (t.d >= from && t.d <= to)));
  if (c.length === 1) return c[0];
  if (c.length > 1 && info.merchant) { const m = c.filter(t => t.t.toLowerCase().includes(info.merchant.toLowerCase().slice(0, 4))); if (m.length === 1) return m[0]; }
  return null;
}

// ---------- Geteilte Dateien (vom Teilen-Menü des Handys, abgelegt vom Service Worker) ----------
function shareDb() { return new Promise((res, rej) => { const r = indexedDB.open('finanzapp-share', 1); r.onupgradeneeded = () => r.result.createObjectStore('files', { autoIncrement: true }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
export async function takeSharedFiles() {
  const db = await shareDb();
  return new Promise((res, rej) => {
    const t = db.transaction('files', 'readwrite'), s = t.objectStore('files'); const out = [];
    s.openCursor().onsuccess = e => { const c = e.target.result; if (c) { out.push(c.value); c.delete(); c.continue(); } };
    t.oncomplete = () => res(out.map(x => new File([x.blob], x.name || 'Beleg', { type: x.type || x.blob.type })));
    t.onerror = () => rej(t.error);
  });
}

// ---------- Positionen ----------
const SKIP = /summe|zwischensumme|mwst|ust|netto|brutto|steuer|gegeben|rückgeld|rueckgeld|bar\b|karte|girocard|visa|mastercard|ec-|payback|punkte|datum|uhrzeit|bon-nr|beleg|kasse|tse|signatur|seriennummer|transaktion|terminal|trace|betrag|total|zu zahlen|gespart|vielen dank|öffnungszeiten|www\.|tel\.|ust-id|steuer-nr|^\s*[a-c]\s*=|eur\s*$/i;
export function parseItems(text) {
  const items = [];
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    const m = l.match(/^(.*?[A-Za-zÄÖÜäöüß].*?)\s+(-?\d{1,4},\d{2})\s*(?:-)?\s*(?:[A-D*]{1,2}|\d{1,2}\s?%)?\s*$/);
    if (!m || SKIP.test(l)) continue;
    let name = m[1].replace(/\s+\d+\s*(stk|st|x)\s*$/i, '').replace(/\s{2,}/g, ' ').trim();
    let amt = toNum(m[2]); if (/-\s*[A-D*]?\s*$/.test(l) && amt > 0) amt = -amt;
    if (name.length < 2 || Math.abs(amt) > 5000) continue;
    items.push({ name: name.slice(0, 60), amt: r2(amt) });
  }
  return items;
}
export const itemKey = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\b\d+([.,]\d+)?\s*(g|kg|ml|l|stk|st|x|er|%)?\b/g, ' ').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Aufteilung aus Positionen: gelernte Zuordnung (meta.itemMap), unbekannte auf fallback
export function splitFromItems(model, items, total, fallback) {
  const map = model.meta.itemMap || {};
  const by = new Map(); let unknown = 0;
  for (const it of items) {
    const acc = map[itemKey(it.name)] && model.acc(map[itemKey(it.name)]) ? map[itemKey(it.name)] : null;
    if (!acc) unknown++;
    const a = acc || fallback; by.set(a, r2((by.get(a) || 0) + it.amt));
  }
  let legs = [...by].filter(([a, v]) => a && Math.abs(v) > 0.004).map(([a, v]) => [a, v, '']);
  if (!legs.length) return { legs: [[fallback, total, '']], unknown };
  // auf Belegsumme abstimmen (Rabatte, Pfand, Rundung) – Differenz auf das größte Konto
  const diff = r2(total - legs.reduce((s, l) => s + l[1], 0));
  legs.sort((a, b) => b[1] - a[1]); legs[0][1] = r2(legs[0][1] + diff);
  legs = legs.filter(l => l[1] > 0.004);
  return { legs, unknown };
}
