// Erzeugt src/verse.js aus tools/verse.txt und den gemeinfreien USFM-Dateien von ebible.org:
//   https://ebible.org/Scriptures/engDBY_usfm.zip (J. N. Darby) und https://ebible.org/Scriptures/deuelo_usfm.zip (Unrevidierte Elberfelder 1905)
// Aufruf: node tools/verse.mjs <Ordner engDBY> <Ordner deuelo>
import { readdirSync, readFileSync, writeFileSync } from 'fs';
const [en, de] = process.argv.slice(2);
const N = `GEN Genesis|1. Mose
EXO Exodus|2. Mose
NUM Numbers|4. Mose
DEU Deuteronomy|5. Mose
JOS Joshua|Josua
RUT Ruth|Ruth
1SA 1 Samuel|1. Samuel
2SA 2 Samuel|2. Samuel
1KI 1 Kings|1. Könige
1CH 1 Chronicles|1. Chronika
2CH 2 Chronicles|2. Chronika
NEH Nehemiah|Nehemia
JOB Job|Hiob
PSA Psalm|Psalm
PRO Proverbs|Sprüche
ECC Ecclesiastes|Prediger
SNG Song of Songs|Hohelied
ISA Isaiah|Jesaja
JER Jeremiah|Jeremia
LAM Lamentations|Klagelieder
EZK Ezekiel|Hesekiel
DAN Daniel|Daniel
MIC Micah|Micha
NAM Nahum|Nahum
HAB Habakkuk|Habakuk
ZEP Zephaniah|Zephanja
ZEC Zechariah|Sacharja
MAL Malachi|Maleachi
MAT Matthew|Matthäus
MRK Mark|Markus
LUK Luke|Lukas
JHN John|Johannes
ACT Acts|Apostelgeschichte
ROM Romans|Römer
1CO 1 Corinthians|1. Korinther
2CO 2 Corinthians|2. Korinther
GAL Galatians|Galater
EPH Ephesians|Epheser
PHP Philippians|Philipper
COL Colossians|Kolosser
1TH 1 Thessalonians|1. Thessalonicher
2TH 2 Thessalonians|2. Thessalonicher
1TI 1 Timothy|1. Timotheus
2TI 2 Timothy|2. Timotheus
TIT Titus|Titus
HEB Hebrews|Hebräer
JAS James|Jakobus
1PE 1 Peter|1. Petrus
2PE 2 Peter|2. Petrus
1JN 1 John|1. Johannes
JUD Jude|Judas
REV Revelation|Offenbarung`.split('\n').reduce((o, l) => (o[l.slice(0, 3)] = l.slice(4).split('|'), o), {});
function load(dir) { // { "GEN 1:1": Text }
  const out = {};
  for (const f of readdirSync(dir).filter(x => /\.usfm$/i.test(x))) {
    const s = readFileSync(dir + '/' + f, 'utf8'), id = s.match(/\\id\s+(\w{3})/)?.[1]; let c = 0, v = 0;
    const t = s.replace(/\\(f|x|fe)\s[\s\S]*?\\\1\*/g, '').replace(/\\\+?w\s+([^|\\]*)(\|[^\\]*)?\\\+?w\*/g, '$1');
    for (const part of t.split(/(?=\\(?:c|v|d|s\d?|r|ms\d?|mt\d?|cl|cp|qa|sp)\s)/)) {
      const m = part.match(/^\\(\w+)\s+/); if (!m) continue;
      if (m[1] === 'c') { c = parseInt(part.slice(m[0].length)); v = 0; continue; }
      if (m[1] !== 'v') continue;
      const b = part.slice(m[0].length).match(/^(\d+)\S*\s*([\s\S]*)$/); v = +b[1];
      out[`${id} ${c}:${v}`] = b[2].replace(/\\\+?[a-z]+\d?\*?/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
    }
  }
  return out;
}
// Überschriften der Psalmen, hebräische Buchstaben (Psalm 119), Betonungssternchen und Absatzstriche gehören nicht zum Vers
const clean = (t, title) => { t = t.replace(/^[A-Z]{2,}\. /, '').replace(/\*/g, '').replace(/\s*-$/, '').replace(/^—\s*/, ''); if (title) while (/^(Dem Vorsänger|Ein Psalm|Ein Stufenlied|Ein Maskil|Von (David|Salomo|den Söhnen))/.test(t)) t = t.replace(/^[^.]*\.\s*/, ''); return t; };
const E = load(en), D = load(de), rows = [];
for (const l of readFileSync(new URL('./verse.txt', import.meta.url), 'utf8').split('\n').filter(Boolean)) {
  const [, b, c, a, z] = l.match(/^(\w{3}) (\d+):(\d+)(?:-(\d+))?$/), get = T => Array.from({ length: (z || a) - a + 1 }, (_, i) => { const k = `${b} ${c}:${+a + i}`; if (!T[k]) throw new Error('fehlt: ' + k); return clean(T[k], b === 'PSA' && +a + i === 1); }).join(' ');
  const r = a + (z ? '-' + z : ''); rows.push([`${N[b][0]} ${c}:${r}`, get(E), `${N[b][1]} ${c},${r}`, get(D)]);
}
writeFileSync(new URL('../src/verse.js', import.meta.url), '// Erzeugt mit tools/verse.mjs, nicht von Hand ändern. Texte gemeinfrei: J. N. Darby (Englisch), Unrevidierte Elberfelder 1905 (Deutsch), Quelle ebible.org.\n// [Stelle englisch, Text englisch, Stelle deutsch, Text deutsch]\nexport const VERSES = [\n' + rows.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n];\n');
console.log(rows.length, 'Verse');
