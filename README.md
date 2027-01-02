# Homebase – private App für zuhause (Nachfolger von MoneyPlan)

Eigene Web-App für Finanzen, Haushalt, Besuch und Ziele. Läuft im Browser am PC und auf dem Handy (als App installierbar),
ohne Claude und ohne Firmenkonto. Alle Daten werden **im Browser verschlüsselt**, bevor sie gespeichert werden.

## Was sie kann

- **Buchungen** wie in MoneyPlan (von Konto → an Konto, mit Aufteilung), Suche, Filter, Belege als Foto/PDF
- **Schnellerfassung am Handy**: Text tippen → Konto und Aufteilung werden aus der Historie vorgeschlagen
- **Kontoauszug-Import (CSV)** von ING und anderen deutschen Banken: bereits gebuchte Umsätze werden erkannt und abgehakt,
  neue bekommen einen Kontierungsvorschlag (Historie, eigene Regeln, optional KI)
- **Abgleich** mit dem Kontoauszug (Saldo eingeben, Buchungen abhaken)
- **Budgets** je Ausgabenkonto mit Ø 3/6/12 Monate und Jahreskonto
- **Daueraufträge** inkl. automatischer Aufteilung von Darlehensraten in Zins und Tilgung; schon importierte Umsätze werden nicht doppelt gebucht
- **Deutsche Annuitätendarlehen**: Sollzins, Rate, **Zinsbindung**, Restschuld bei Ablauf, Zinsen bis dahin, Sondertilgung, Kündigungsrecht nach § 489 BGB, Tilgungsplan, Hinweis auf Anschlussfinanzierung
- **Projekte** (Hausprojekte) mit Mittelzuteilung und Kostenstellen/Handwerkern
- **Vermögen** (z. B. Hauswert) und **Nettovermögen** im Zeitverlauf
- **Auswertungen**: Einnahmen/Ausgaben je Monat, nach Kategorie/Konto, Jahresvergleich, Spenden je Jahr
- **Übernahme aus MoneyPlan**: liest die MoneyPlan-Datendatei (`.accdb`) direkt im Browser – beliebig oft wiederholbar, solange beide Programme parallel laufen
- **Backups**: verschlüsselt, automatisch in einen Ordner (z. B. OneDrive), plus Klartext-Export als CSV/JSON

## Haushalt (Putzplan)

Nach dem Entsperren erscheint eine Startseite mit **Finanzen** und **Haushalt**. Der Haushalt-Bereich:

- **Heute**: Routinen (Morgen-/Abendrunde …) zum Abhaken und ein Tagesplan, der die eingestellte Zeit füllt – das Überfälligste zuerst; „Nicht heute“ verschiebt auf morgen
- **Räume**: alle Aufgaben je Raum mit Frische-Balken; „Räume hinzufügen“ legt typische Aufgaben je Raumtyp an
- **Tipps/Gewohnheiten**: lernt, an welchen Tagen und wie oft ihr Aufgaben wirklich erledigt, und schlägt passendere Abstände, Wochenend-Aufgaben und Tageszeit vor; zeigt, wer was gemacht hat
- Ein gemeinsamer Zugang: jedes Handy merkt sich, wer es benutzt
- Daten liegen verschlüsselt im Tresor-Dokument `home` (`src/haushalt.js`)

## Ziele

- **5-Punkte-Plan**, **Ziele** (Quartal, Jahr, 3 Jahre), **Monatsplan** und **Checkliste** mit Punktestand, je Person umschaltbar
- **Heute**: Dankbarkeit, Big 3, täglicher Vers (J. N. Darby oder alte Elberfelder) oder Spruch, Tagesabschluss und Journal; seitlich wischen (oder ‹ ›) zeigt frühere Tage zum Nachtragen
- **Gewohnheiten**: 7-Tage-Ansicht, Serien, Monat und Jahr, Quote je Kalenderjahr mit Jahresvergleich (Vorgänger aus dem Archiv lassen sich verbinden), **Wochenrückblick** mit Quote und den letzten 12 Wochen (`src/gewohnheiten.js`, Dokumente `habits` und `day-JJJJ`)
- **Erinnerungen**: Web Push über Supabase, Texte bleiben auf dem Gerät (`src/erinnern.js`, Einrichtung in `ERINNERUNGEN.md`)
- **Checkliste**: Durchgänge mit Datum und Bewertung je Punkt, Entwicklungskurve, Ziele aus Punkten ableiten (`src/checkliste.js`)
- **Familie**: Entwicklungspläne und Projekte mit offen / angefangen / erledigt
- Inhalte kommen über eine Importdatei oder werden in der App eingetragen, liegen verschlüsselt im Tresor-Dokument `goals` (`src/ziele.js`) und stehen nie im Code

## Sicherheit

| Was | Wie |
|---|---|
| Inhalt (Buchungen, Konten, Darlehen, Belege) | AES-256-GCM im Browser, bevor irgendetwas hochgeladen wird |
| Schlüssel | entsteht aus deiner **Passphrase** (PBKDF2-SHA256, 600.000 Runden) – wird nie übertragen |
| Notfall | **Wiederherstellungsschlüssel** (256 Bit) zum Ausdrucken |
| Supabase | sieht nur Chiffretext; zusätzlich Login + Row-Level-Security |
| GitHub | enthält nur den Programmcode, keine Daten |
| Backups | sind verschlüsselt → dürfen in OneDrive liegen |

Was Supabase trotzdem sieht: deine E-Mail-Adresse, wann gespeichert wurde, und aus den Dokumentnamen (`tx-2026-12`),
in welchen Monaten es Buchungen gibt, sowie grob deren Menge (Dateigröße).

**Wichtig:** Ohne Passphrase *und* ohne Wiederherstellungsschlüssel sind die Daten nicht mehr zu öffnen – auch nicht durch einen Support.

Optional „KI“: Nur wenn du einen eigenen Anthropic-API-Schlüssel einträgst **und** auf „KI lesen“ / „per KI kontieren“ klickst,
wird genau dieser Beleg bzw. diese Umsatzliste an die Anthropic-API gesendet.

## Einrichtung

Siehe **ANLEITUNG.md** (Schritt für Schritt, ca. 20 Minuten).

## Weiterentwickeln

```bash
npm install
node build.mjs      # baut nach ./docs (das ist die veröffentlichte App)
```

Quellcode liegt in `src/`, statische Dateien in `public/`, Datenbank-Einrichtung in `supabase/setup.sql`.
Ohne Build-Server: `docs/` ist bereits fertig gebaut und kann direkt veröffentlicht werden.

| Datei | Inhalt |
|---|---|
| `src/crypto.js` | Verschlüsselung, Schlüsselbund, Wiederherstellungsschlüssel |
| `src/store.js` | Speicher: Supabase oder „nur dieses Gerät“ (IndexedDB) |
| `src/vault.js` | Entschlüsselte Daten im Speicher, Speichern mit Konflikterkennung |
| `src/model.js` | Salden, Budgets, Auswertungen, Vorschläge |
| `src/loans.js` | Annuitätendarlehen, Zinsbindung, Aufteilung Zins/Tilgung |
| `src/forecast.js` | Rechenlogik Vermögensplaner und Vergleich Sonderzahlung/Tagesgeld |
| `src/planer.js` | Oberfläche Vermögensplaner, Darlehen aus CSV-Datei |
| `src/bankimport.js` | CSV-Import und Auto-Kontierung |
| `src/mpimport.js` | Übernahme aus MoneyPlan (.accdb) |
| `src/backup.js` | Backups und Exporte |
| `src/views*.js` | Oberfläche |
