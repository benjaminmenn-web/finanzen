# Einrichtung Schritt für Schritt (ca. 20 Minuten)

Du brauchst zwei kostenlose Konten, beide **privat** (nicht mit der Firmen-Mail):
**Supabase** (Speicher für die verschlüsselten Daten) und **GitHub** (Hosting der App).

---

## 1. Supabase – der Speicher

1. Auf **supabase.com** → *Start your project* → Konto anlegen (am einfachsten „Continue with GitHub“, dann zuerst Schritt 2a machen).
2. **New project**
   - Name: `finanzen`
   - Database Password: ein langes Passwort erzeugen lassen und im Passwortmanager speichern (wird für die App nicht gebraucht)
   - Region: **Central EU (Frankfurt)**
   - Plan: Free
3. Warten, bis das Projekt bereit ist (1–2 Minuten).
4. Links **SQL Editor** → *New query* → den kompletten Inhalt der Datei `supabase/setup.sql` einfügen → **Run**.
   Es muss „Success“ erscheinen.
5. **Project Settings → API** (bzw. *API Keys*): notiere
   - **Project URL** (z. B. `https://abcdefgh.supabase.co`)
   - **anon public** bzw. **publishable** Key
   Den *service_role / secret* Key **niemals** verwenden oder weitergeben.

> Hinweis Free-Plan: Supabase pausiert kostenlose Projekte nach einer Woche ohne Nutzung. Die Daten bleiben erhalten,
> das Projekt lässt sich im Dashboard mit *Resume project* wieder starten. Bei täglicher Nutzung passiert das nicht.
> Der Free-Plan hat keine automatischen Backups – dafür sind die OneDrive-Backups der App da (Schritt 5).

## 2. GitHub – die App veröffentlichen

a. Auf **github.com** ein Konto anlegen.

b. Oben rechts **+ → New repository**
   - Name: `finanzen`
   - **Public** (der Code enthält keine Daten und keine Schlüssel; „Public“ ist nötig, damit GitHub Pages kostenlos ist)
   - *Add a README* **nicht** anhaken → *Create repository*

c. Auf der leeren Repository-Seite: **uploading an existing file** anklicken.
   Den entpackten Ordner `finanzen` öffnen, **alle Dateien und Ordner darin** markieren und ins Browserfenster ziehen
   (Ordner `docs`, `src`, `public`, `supabase`, `tools` und die Dateien). → *Commit changes*.

d. **Settings → Pages**: *Source* = **Deploy from a branch**, *Branch* = `main`, Ordner = **/docs** → *Save*.
   Nach 1–2 Minuten steht oben die Adresse, z. B. `https://DEINNAME.github.io/finanzen/`.

e. Zurück in **Supabase → Authentication → URL Configuration**: *Site URL* = diese Adresse eintragen → *Save*.
   (Damit führt der Bestätigungslink aus der Registrierungsmail zur App.)

**Optional, spart Tipparbeit auf jedem Gerät:** In GitHub die Datei `docs/config.js` öffnen → Stift-Symbol →
Project URL und anon/publishable Key eintragen → *Commit changes*. Der anon/publishable Key darf öffentlich sein.

## 3. Erster Start (am PC, Edge oder Chrome)

1. Die Pages-Adresse öffnen.
2. **Eigene Cloud (Supabase)** → URL und Key eintragen (entfällt, wenn in `config.js` eingetragen).
3. E-Mail + Passwort → **Neu registrieren** → Bestätigungsmail öffnen, Link anklicken → in der App **Anmelden**.
4. **Supabase → Authentication → Sign In / Providers → „Allow new users to sign up“ ausschalten.**
   Dann kann sich niemand sonst in deinem Projekt registrieren.
5. **Tresor einrichten**: Passphrase wählen (mind. 12 Zeichen, z. B. 4–5 zufällige Wörter).
6. **Wiederherstellungsschlüssel** ausdrucken und zu den Hausunterlagen legen. Nicht in OneDrive oder per Mail ablegen.

## 4. Daten aus MoneyPlan übernehmen

1. MoneyPlan schließen (oder die Datei vorher kopieren).
2. In der App **MoneyPlan-Datei wählen** → `C:\ProgramData\MoneyPlan\BenjaminMenndata.accdb`
   (der Ordner `ProgramData` ist versteckt: im Dateidialog oben in die Adresszeile `C:\ProgramData\MoneyPlan` eintippen).
3. Nach wenigen Sekunden sind alle Buchungen, Konten, Budgets, Daueraufträge, Darlehen, Projekte und Vermögenswerte da.
   Die Salden stimmen mit MoneyPlan überein (MoneyPlan zeigt bei „aktuell“ zusätzlich heute fällige Daueraufträge an).

Solange du MoneyPlan noch parallel nutzt: **Einstellungen → MoneyPlan erneut übernehmen**. Deine Darlehensangaben
(Zinsbindung usw.), Regeln, Belege und KI-Einstellungen bleiben dabei erhalten.

Danach unter **Darlehen** bei jedem Bankdarlehen *Bearbeiten*: Darlehensbetrag, Auszahlungsdatum, Zinsbindung bis, Sondertilgung %.

## 5. Automatisches Backup nach OneDrive

1. In OneDrive einen Ordner anlegen, z. B. `OneDrive\Finanzen\Backup`.
2. App → **Einstellungen → Backup-Ordner wählen** → diesen Ordner → Zugriff erlauben.
   Wenn Edge/Chrome fragt: **„Bei jedem Besuch zulassen“** wählen.
3. Ab jetzt sichert die App beim Öffnen am PC automatisch (Standard: täglich) und behält die letzten 30 Backups.
   Muss der Browser die Erlaubnis neu bestätigen lassen, erscheint auf der Übersicht ein Knopf „Jetzt sichern“.

Die Backups sind verschlüsselt. Wiederherstellen: **Einstellungen → Backup wiederherstellen** – das geht auch ganz ohne
Supabase im Modus „Nur dieses Gerät“, falls du den Anbieter einmal wechseln willst.

## 6. Handy

1. Die Pages-Adresse im Handy-Browser öffnen (iPhone: Safari, Android: Chrome).
2. Anmelden, Passphrase eingeben, „Auf diesem Gerät entsperrt bleiben“ anhaken.
3. **Zum Home-Bildschirm hinzufügen** (iPhone: Teilen-Symbol → *Zum Home-Bildschirm*; Android: Menü → *App installieren*).
4. Unten der **+**-Knopf: Betrag, Text (z. B. „Globus“) – Konten werden aus der Historie vorgeschlagen – optional Foto vom Beleg → Speichern.

## 7. Kontoauszug importieren (ING)

ING-Banking → Girokonto → Umsätze → **Export → CSV** → in der App **Bank-Import** → Datei wählen.
Bereits gebuchte Umsätze werden abgehakt, neue bekommen einen Vorschlag. Mit „als Regel merken“ lernt die App feste Zuordnungen.

## Wenn etwas nicht klappt

- **Registrierung: keine Mail** → Spam-Ordner prüfen; in Supabase unter *Authentication → Users* sieht man den Nutzer.
- **„permission denied for table vault“** → `supabase/setup.sql` noch einmal komplett ausführen.
- **Passphrase vergessen** → Entsperren-Seite → „Passphrase vergessen?“ → Wiederherstellungsschlüssel → danach unter Einstellungen eine neue Passphrase setzen.
- **Neue Version der App** → Dateien in GitHub ersetzen; die Daten bleiben unberührt.
