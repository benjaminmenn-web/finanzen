// Sprachumschaltung Deutsch/Englisch. Die Oberfläche ist auf Deutsch geschrieben; in Englisch wird
// die angezeigte Oberfläche laufend übersetzt (exakte Texte + Muster für Texte mit Zahlen).
// Eingegebene Daten (Buchungstexte, Kontonamen) bleiben unverändert.
const D = {
  // Vermögensplaner
  'Vermögensplaner': 'Wealth planner', 'Zeitraum': 'Period', 'Zurücksetzen': 'Reset', 'Zurückgesetzt': 'Reset', 'Plan speichern': 'Save plan', 'Annahmen': 'Assumptions', 'Überschuss pro Monat vor Darlehensraten': 'Monthly surplus before loan payments', 'Zinsen auf Guthaben': 'Interest on cash', 'Wertzuwachs Vermögenswerte': 'Growth of assets', 'Steuer auf Zinsen': 'Tax on interest', 'Ausschüttung an dich pro Jahr': 'Distribution to you per year', 'Steuer auf Ausschüttung': 'Tax on distribution', 'Noch keine Buchungen für eine Schätzung.': 'No transactions for an estimate yet.', 'Bei der GmbH bitte den Überschuss nach Steuern eintragen.': 'For the GmbH, please enter the surplus after tax.', 'Darlehen bearbeiten': 'Edit loans', 'Fester Tilgungsplan': 'Fixed repayment plan', 'Rate pro Monat': 'Payment per month', 'Sonderzahlung jetzt': 'Extra payment now', 'Sonderzahlung jeden Dezember': 'Extra payment every December', 'Zins nach Zinsbindung': 'Rate after fixed period', 'Noch keine Darlehen in diesem Bereich.': 'No loans in this area yet.', 'Einmalige Beträge': 'One-off amounts', 'Einmaliger Betrag': 'One-off amount', '+ Betrag': '+ Amount', 'Zum Beispiel ein Autokauf, eine Steuererstattung oder ein neuer Kredit.': 'For example buying a car, a tax refund or a new loan.', 'Richtung': 'Direction', 'Ausgabe': 'Expense', 'Einlage in die GmbH': 'Contribution to the GmbH', 'Ausschüttung an dich': 'Distribution to you', 'Privat → GmbH': 'Private → GmbH', 'GmbH → Privat': 'GmbH → Private', 'Das Geld wechselt von Privat zur GmbH. Das Gesamtvermögen bleibt gleich.': 'The money moves from Private to the GmbH. Total net worth stays the same.', 'Das Geld wechselt von der GmbH zu Privat, abzüglich der Steuer auf Ausschüttung aus den Annahmen.': 'The money moves from the GmbH to Private, minus the tax on distribution from the assumptions.', 'Einnahme': 'Income', 'Bitte einen Betrag eintragen': 'Please enter an amount', 'Sonderzahlung oder Tagesgeld?': 'Extra payment or savings account?', 'Tagesgeld Neukundenzins': 'Savings intro rate', 'Gilt bis': 'Valid until', 'Mon.': 'mo.', 'Danach': 'Afterwards', 'Sparerpauschbetrag pro Jahr': 'Savings allowance per year', 'Tagesgeld insgesamt': 'Total in savings accounts', 'So viel Tagesgeld ist nicht da.': 'There is not that much in savings.', 'Zahlen nach Jahren': 'Figures by year', 'Stand': 'As of', 'Guthaben': 'Cash', 'Verliehen': 'Lent', 'Gespeicherter Plan': 'Saved plan', 'Nettovermögen heute': 'Net worth today', 'Schuldenfrei': 'Debt-free', 'nicht im Zeitraum': 'not within period', 'Darlehenszinsen im Zeitraum': 'Loan interest in period', 'Modellrechnung mit gleichbleibenden Annahmen, keine Beratung. Ausgangspunkt sind deine heutigen Kontostände. Frei werdende Raten bleiben als Guthaben liegen.': 'Projection with constant assumptions, not advice. It starts from your balances today. Payments freed up by repaid loans stay as cash.', 'Dafür braucht es ein Darlehen mit Zinssatz und Monatsrate.': 'This needs a loan with an interest rate and a monthly payment.', '12 Monate': '12 months', '5 Jahre': '5 years', 'Bis Ende der Zinsbindung': 'Until the fixed rate ends', 'Beides ist praktisch gleich gut.': 'Both are practically equal.', 'Die Sonderzahlung bringt mehr.': 'The extra payment is better.', 'Tagesgeld bringt mehr.': 'The savings account is better.', 'Tagesgeld bringt im ersten Jahr mehr, auf Dauer die Sonderzahlung.': 'The savings account is better in the first year, the extra payment in the long run.', 'Die Sonderzahlung bringt im ersten Jahr mehr, auf Dauer das Tagesgeld.': 'The extra payment is better in the first year, the savings account in the long run.', 'Gesparte Darlehenszinsen': 'Loan interest saved', 'Tagesgeld nach Steuern': 'Savings interest after tax', 'Vorteil der Sonderzahlung': 'Advantage of the extra payment', 'Aus Datei': 'From file', 'Darlehen übernehmen': 'Import loans', 'Vorhandene Darlehen werden nur ergänzt: Leere Felder bekommen den Wert aus der Datei, Kontostände und Buchungen bleiben unverändert.': 'Existing loans are only completed: empty fields get the value from the file, balances and transactions stay unchanged.', 'Übernehmen als': 'Import as', 'Neues Darlehen anlegen': 'Create new loan', 'Nicht übernehmen': 'Do not import', 'Zwei Zeilen zeigen auf dasselbe Darlehen.': 'Two rows point to the same loan.',
  // Navigation & Allgemein
  'Übersicht': 'Overview', 'Buchungen': 'Transactions', 'Konten': 'Accounts', 'Bank-Import': 'Bank import', 'Budgets': 'Budgets', 'Cashflow-Plan': 'Cash flow plan',
  'Darlehen': 'Loans', 'Projekte': 'Projects', 'Daueraufträge': 'Standing orders', 'Auswertung': 'Reports', 'Belege': 'Receipts', 'Einstellungen': 'Settings',
  'Mehr': 'More', 'Diese Buchung mischt Privat und GmbH.': 'This transaction mixes Private and GmbH.',
  'Bitte Konten aus nur einem Bereich wählen.': 'Please choose accounts from one area only.',
  'Ändere die Konten so, dass alle zu einem Bereich gehören, oder teile sie auf:': 'Change the accounts so they all belong to one area, or split it:',
  'In zwei Buchungen aufteilen': 'Split into two transactions',
  'Das darf nicht sein: Öffne die Buchung und ändere die Konten oder teile sie in zwei Buchungen auf.': 'This is not allowed: open the transaction and change the accounts or split it into two transactions.',
  'Aus dieser Buchung werden zwei: eine nur mit Privat-Konten und eine nur mit GmbH-Konten. Wähle je ein Gegenkonto, über das das Geld zwischen den Bereichen läuft.': 'This transaction becomes two: one with private accounts only and one with GmbH accounts only. Choose one contra account on each side through which the money moves between the areas.',
  'Beispiele: Einzahlung Stammkapital → Privat „Beteiligung …“ / GmbH „Stammkapital“ · Darlehen an die GmbH → Privat „Verrechnungskonto GmbH“ / GmbH „Verrechnungskonto Gesellschafter“ · Ausschüttung → Privat „Dividenden“ / GmbH „Gewinnausschüttungen“.': 'Examples: share capital payment → Private “Beteiligung …” / GmbH “Stammkapital” · loan to the GmbH → Private “Verrechnungskonto GmbH” / GmbH “Verrechnungskonto Gesellschafter” · dividend → Private “Dividenden” / GmbH “Gewinnausschüttungen”.',
  'Gegenkonto Privat': 'Contra account Private', 'Für eine Einzahlung von Stammkapital fehlen noch Konten:': 'For a share capital payment these accounts are still missing:', 'Jetzt anlegen': 'Create now', 'Doppelte prüfen': 'Check duplicates', 'Mögliche Doppelte (letzte 12 Monate)': 'Possible duplicates (last 12 months)', 'Keine möglichen Doppelten gefunden.': 'No possible duplicates found.',
  'Je Gruppe: Die Buchung aus dem Bankimport und eigene Buchungen mit gleichem Betrag bzw. gleicher Summe in ±5 Tagen, oder zwei gleiche Buchungen am selben Tag. Antippen öffnet die Buchung, dort kannst du die überzählige löschen.': 'Per group: the transaction from the bank import and your own transactions with the same amount or sum within ±5 days, or two identical transactions on the same day. Tap to open a transaction and delete the surplus one.', 'Abgleich aktualisieren': 'Refresh matching', 'Mit Beleg / Rechnungsdatum erfassen …': 'Book with receipt / invoice date …', 'Keine weiteren Treffer': 'No further matches', 'automatisch = Nettovermögen der GmbH': 'automatic = net worth of the GmbH', 'Tilgungsart': 'Repayment type', 'Monatsrate (Annuität)': 'Monthly instalment (annuity)', 'Fester Tilgungsplan (z. B. Verkäuferdarlehen)': 'Fixed repayment plan (e.g. vendor loan)',
  'Zinskonto': 'Interest account', '— automatisch —': '— automatic —', 'Tilgungsplan': 'Repayment plan', 'Tilgung je Rate': 'Repayment per instalment', 'Erste Rate am': 'First instalment on', 'Anzahl Raten': 'Number of instalments',
  'Termin': 'Due date', 'Zinsen bis Ende': 'Interest until end', 'Schuldenfrei laut Plan': 'Debt-free per plan',
  'Zinsen: Restschuld × Zinssatz für den Zeitraum seit der letzten Rate (erster Zeitraum ab Auszahlung, angefangener Monat zählt voll). Werte kannst du an den Vertrag anpassen.': 'Interest: outstanding balance × rate for the period since the last instalment (first period from disbursement, a started month counts in full). You can adjust the values to match the contract.',
  'Das Zinskonto muss zum selben Bereich gehören wie das Darlehen (Privat oder GmbH).': 'The interest account must belong to the same area as the loan (Private or GmbH).', 'Import verwerfen': 'Discard import', 'Umsätze ohne Konto bleiben offen und können später gebucht werden.': 'Entries without an account stay open and can be booked later.',
  'Diesen Import verwerfen? Bereits übernommene Umsätze bleiben gebucht.': 'Discard this import? Entries already taken over stay booked.', 'Verwerfen': 'Discard', 'Angefangener Import wiederhergestellt': 'Unfinished import restored',
  'Noch nichts zu übernehmen: gib Umsätzen ein Konto oder hake gebuchte ab.': 'Nothing to take over yet: give entries an account or tick booked ones.', 'IBAN bei diesem Konto speichern': 'Save IBAN to this account', 'Gegenkonto GmbH': 'Contra account GmbH',
  'Privat und GmbH dürfen nicht in einer Buchung gemischt werden – bitte Konten anpassen oder aufteilen.': 'Private and GmbH must never be mixed in one transaction – please change the accounts or split it.',
  'Von und An müssen zum selben Bereich gehören (Privat oder GmbH).': 'From and To must belong to the same area (Private or GmbH).', 'Eigenkapital': 'Equity', 'Buchung aufteilen': 'Split transaction', 'Aufteilen': 'Split', 'GmbH-Konten ergänzen': 'Add company accounts', 'Anlegen': 'Create', 'vorhanden': 'exists', 'Konto suchen …': 'Search account …', 'Kein Treffer': 'No match', 'Sperren': 'Lock', '+ Buchung': '+ Transaction', 'Finanzen': 'Finances', 'Start': 'Start', 'Nur dieses Gerät': 'This device only',
  'Speichern': 'Save', 'Abbrechen': 'Cancel', 'Löschen': 'Delete', 'Bearbeiten': 'Edit', 'bearbeiten': 'edit', 'Hinzufügen': 'Add', 'Weiter': 'Continue', 'Schließen': 'Close',
  'Gespeichert': 'Saved', 'Gelöscht': 'Deleted', 'Übernehmen': 'Apply', 'Ändern': 'Change', 'Kopieren': 'Copy', 'Kopiert': 'Copied', 'Drucken': 'Print', 'Herunterladen': 'Download',
  'alle': 'all', 'keine': 'none', 'Alle': 'All', 'nur': 'only', 'von': 'of', 'bis': 'to', 'am': 'on', 'Summe': 'Total', 'Name': 'Name', 'Text': 'Text', 'Datum': 'Date', 'Betrag': 'Amount',
  'Von': 'From', 'An': 'To', 'Art': 'Type', 'Notiz': 'Note', 'Konto': 'Account', 'Kategorie': 'Category', 'Klasse': 'Class', 'Saldo': 'Balance', 'Wert': 'Value', 'Rest': 'Remaining',
  'Jahr': 'Year', 'Monat': 'Month', 'Quartal': 'Quarter', 'Woche': 'Week', 'Tag': 'Day', 'Plan': 'Plan', 'Ist': 'Actual', 'inaktiv': 'inactive', 'Neu laden': 'Reload', 'Leer.': 'Empty.',
  'Lade Daten …': 'Loading data …', 'Entschlüssele auf diesem Gerät': 'Decrypting on this device', 'Fehler beim Laden': 'Error while loading', 'Prüfe …': 'Checking …',
  'Mindestens einen Monat wählen': 'Select at least one month', 'Popup blockiert': 'Popup blocked', 'Kopieren nicht möglich': 'Copy not possible',
  'Jan': 'Jan', 'Feb': 'Feb', 'Mär': 'Mar', 'Apr': 'Apr', 'Mai': 'May', 'Jun': 'Jun', 'Jul': 'Jul', 'Aug': 'Aug', 'Sep': 'Sep', 'Okt': 'Oct', 'Nov': 'Nov', 'Dez': 'Dec',
  // Arten
  'Karte': 'Card', 'Lastschrift': 'Direct debit', 'Abbuchung': 'Withdrawal', 'Umbuchung': 'Transfer', 'Bar': 'Cash', 'Eingang': 'Incoming', 'Einzahlung': 'Paid in', 'Haushaltsgeld': 'Housekeeping money',
  // Klassen & Kategorien
  'Einnahmen': 'Income', 'Geldkonten': 'Money accounts', 'Ausgaben': 'Expenses', 'Vermögen': 'Assets', 'Import': 'Import', 'Bankkonten': 'Bank accounts', 'Bargeld': 'Cash',
  'Kreditkarten': 'Credit cards', 'Gutscheine': 'Vouchers', 'Sparkonten': 'Savings accounts', 'Aufgenommene Darlehen': 'Loans taken', 'Verliehenes Geld': 'Money lent',
  'Haushalt': 'Housekeeping', 'Haus & Nebenkosten': 'Utilities', 'Auto': 'Motoring', 'Allgemeine Ausgaben': 'General expenses', 'Spenden & Geschenke': 'Gifts',
  'Vermögenswerte': 'Assets', 'Arbeitskosten': 'Work costs', 'Steuererstattungen': 'Tax returns',
  // Anmeldung / Einrichtung
  'Anmelden': 'Sign in', 'Neu registrieren': 'Register', 'Anmelden bei deinem eigenen Speicher.': 'Sign in to your own storage.', 'E-Mail': 'Email', 'Passwort': 'Password',
  'Das Passwort schützt den Zugang. Deine Daten selbst sind zusätzlich mit deiner Passphrase verschlüsselt.': 'The password protects access. Your data itself is additionally encrypted with your passphrase.',
  'Speicherort ändern': 'Change storage location', 'Abmelden': 'Sign out', 'Entsperren': 'Unlock', 'Passphrase': 'Passphrase',
  'Deine Daten sind Ende-zu-Ende-verschlüsselt. Gib deine Passphrase ein.': 'Your data is end-to-end encrypted. Enter your passphrase.',
  'Auf diesem Gerät entsperrt bleiben': 'Stay unlocked on this device',
  'Mit Fingerabdruck oder Face ID.': 'With fingerprint or Face ID.', 'Mit Passphrase entsperren': 'Unlock with passphrase',
  '✓ Passphrase stimmt. Jetzt Fingerabdruck einrichten:': '✓ Passphrase is correct. Now set up your fingerprint:', 'Fingerabdruck einrichten': 'Set up fingerprint',
  'Fast fertig – bitte noch einmal bestätigen:': 'Almost done – please confirm once more:', 'Noch einmal bestätigen': 'Confirm once more', 'Überspringen': 'Skip', 'Fingerabdruck': 'Fingerprint',
  'Deine Passphrase für die App': 'Your passphrase for the app', 'Passphrase nicht zur Hand?': 'Passphrase not to hand?',
  'Gemeint ist die Passphrase, mit der deine Daten verschlüsselt sind – nicht das Anmelde-Passwort und keine neue Passphrase.': 'This is the passphrase your data is encrypted with – not the sign-in password and not a new passphrase.',
  'Auf diesem Gerät öffnet sich die App dann nur noch mit deinem Fingerabdruck. Die Passphrase funktioniert weiterhin als Ersatz.': 'On this device the app will then only open with your fingerprint. Your passphrase still works as a fallback.',
  'Bitte Passphrase oder Wiederherstellungsschlüssel eingeben.': 'Please enter your passphrase or recovery key.', 'Abgebrochen oder vom Handy abgelehnt.': 'Cancelled or refused by the phone.',
  'Passphrase vergessen? Einfache Variante ohne Passphrase einrichten': 'Forgot your passphrase? Set up the basic version without it',
  'Eingerichtet (einfache Variante: Abfrage vor dem Öffnen).': 'Set up (basic version: check before opening).',
  'Passphrase ist falsch. Gemeint ist die Passphrase, mit der du die App beim ersten Einrichten verschlüsselt hast.': 'Wrong passphrase. This is the passphrase you encrypted the app with when you first set it up.',
  'Künftig mit Fingerabdruck / Face ID entsperren': 'Unlock with fingerprint / Face ID from now on',
  'Mit Fingerabdruck / Face ID entsperren': 'Unlock with fingerprint / Face ID',
  'Auf diesem Gerät öffnet sich die App dann nur noch mit deinem Fingerabdruck oder Face ID. Die Passphrase funktioniert weiterhin als Ersatz.': 'On this device the app will then only open with your fingerprint or Face ID. Your passphrase still works as a fallback.',
  'Passphrase (einmal zur Bestätigung)': 'Passphrase (once, to confirm)', 'Ausschalten': 'Turn off', 'Ausgeschaltet': 'Turned off', 'Abgebrochen.': 'Cancelled.',
  'Abgebrochen – erneut tippen oder mit Passphrase entsperren.': 'Cancelled – tap again or unlock with your passphrase.',
  'Bitte einmal mit Passphrase entsperren.': 'Please unlock once with your passphrase.',
  'Schlüssel passt nicht mehr. Bitte mit Passphrase entsperren.': 'The key no longer matches. Please unlock with your passphrase.',
  'Eingerichtet: Die App öffnet sich jetzt mit Fingerabdruck / Face ID.': 'Done: the app now opens with fingerprint / Face ID.',
  'Eingerichtet. Hinweis: Dieses Gerät unterstützt nur die einfache Variante (Abfrage vor dem Öffnen).': 'Done. Note: this device only supports the basic version (a check before opening).',
  'Fingerabdruck / Face ID auf diesem Gerät ausschalten? Beim nächsten Öffnen fragt die App wieder nach der Passphrase.': 'Turn off fingerprint / Face ID on this device? Next time the app will ask for your passphrase again.',
  'Fingerabdruck nicht eingerichtet – geht auch später unter Einstellungen.': 'Fingerprint not set up – you can do it later in Settings.',
  'Fingerabdruck / Face ID: wird geprüft …': 'Fingerprint / Face ID: checking …', 'Fingerabdruck / Face ID einrichten': 'Set up fingerprint / Face ID', 'Fingerabdruck / Face ID ausschalten': 'Turn off fingerprint / Face ID',
  'Fingerabdruck / Face ID: aus. Damit öffnet sich die App auf diesem Gerät nur nach deiner Bestätigung.': 'Fingerprint / Face ID: off. With it, the app only opens on this device after you confirm.',
  'Fingerabdruck / Face ID: auf diesem Gerät bzw. in diesem Browser nicht verfügbar.': 'Fingerprint / Face ID: not available on this device or browser.',
  'Fingerabdruck / Face ID: an – der Schlüssel auf diesem Gerät ist damit verschlüsselt.': 'Fingerprint / Face ID: on – the key on this device is encrypted with it.',
  'Fingerabdruck / Face ID: an (einfache Variante: Abfrage vor dem Öffnen).': 'Fingerprint / Face ID: on (basic version: check before opening).',
 'Passphrase vergessen?': 'Forgot passphrase?', 'Wiederherstellungsschlüssel': 'Recovery key',
  'Mit Schlüssel entsperren': 'Unlock with key', 'Danach unter Einstellungen eine neue Passphrase setzen.': 'Then set a new passphrase under Settings.', 'Passphrase ist falsch.': 'Wrong passphrase.',
  'Willkommen': 'Welcome', 'Wo sollen deine (verschlüsselten) Daten liegen?': 'Where should your (encrypted) data be stored?', 'Eigene Cloud (Supabase)': 'Own cloud (Supabase)',
  'Auf allen Geräten, auch am Handy. Supabase sieht nur verschlüsselte Daten.': 'On all devices, including your phone. Supabase only sees encrypted data.',
  'Supabase-Projekt-URL': 'Supabase project URL', 'Ohne Konto, Daten bleiben in diesem Browser. Zum Ausprobieren oder als Notfall-Lösung mit einem Backup.': 'No account; data stays in this browser. For trying out or as an emergency solution with a backup.',
  'Tresor einrichten': 'Set up vault', 'Tresor anlegen': 'Create vault', 'Wähle eine': 'Choose a', 'Wiederholen': 'Repeat', 'Erzeuge Schlüssel …': 'Generating key …',
  'Tipp: 4–5 zufällige Wörter, z. B. „Laterne Kiesel Fahrrad Honig Mond“. Mindestens 12 Zeichen.': 'Tip: 4–5 random words, e.g. “lantern pebble bicycle honey moon”. At least 12 characters.',
  'Dein Wiederherstellungsschlüssel': 'Your recovery key', 'Falls du die Passphrase vergisst, kommst du': 'If you forget your passphrase, you can', 'hiermit wieder an deine Daten. Niemand sonst kann helfen – auch kein Support.': 'get back to your data with this key. Nobody else can help – not even support.',
  'Bitte ausdrucken oder abschreiben und sicher aufbewahren (z. B. bei den Hausunterlagen). Nicht unverschlüsselt in OneDrive oder per Mail ablegen.': 'Please print or write it down and keep it safe (e.g. with your house documents). Do not store it unencrypted in OneDrive or email.',
  'Ich habe den Schlüssel sicher notiert.': 'I have stored the key safely.', 'Die Passphrasen stimmen nicht überein.': 'The passphrases do not match.',
  'Daten übernehmen': 'Import data', 'Aus MoneyPlan': 'From MoneyPlan', 'Wähle deine MoneyPlan-Datendatei. Bei dir:': 'Choose your MoneyPlan data file. Yours is:',
  '(ggf. vorher kopieren, wenn MoneyPlan offen ist). Die Datei wird nur hier im Browser gelesen und verschlüsselt gespeichert.': '(copy it first if MoneyPlan is open). The file is only read here in the browser and stored encrypted.',
  'MoneyPlan-Datei wählen': 'Choose MoneyPlan file', 'Aus einem Backup': 'From a backup', 'Eine Backup-Datei dieser App wiederherstellen.': 'Restore a backup file of this app.', 'Backup wählen': 'Choose backup',
  'Leer beginnen': 'Start empty', 'Mit einem einfachen Kontenplan starten.': 'Start with a simple chart of accounts.', 'MoneyPlan-Daten übernehmen': 'Importing MoneyPlan data',
  // Übersicht
  'Nettovermögen': 'Net worth', 'Über Budget': 'Over budget', 'Alle Budgets im Rahmen.': 'All budgets on track.', 'Alle Budgets →': 'All budgets →',
  'Nichts fällig.': 'Nothing due.', 'Demnächst': 'Upcoming', 'Alle fälligen buchen': 'Book all due', 'Hinweise': 'Notes', 'Keine offenen Punkte.': 'No open items.',
  'Backup in deinen Ordner ist fällig.': 'Backup to your folder is due.', 'Jetzt sichern': 'Back up now', ': Zinsbindung noch nicht eingetragen.': ': fixed-rate period not entered yet.',
  // Buchungen
  'Suchen: Text, Betrag, Notiz': 'Search: text, amount, note', 'Alle Konten': 'All accounts', 'Weitere anzeigen': 'Show more', 'Neue Buchung': 'New transaction', 'Buchung bearbeiten': 'Edit transaction',
  '+ aufteilen': '+ split', 'Kostenstelle': 'Cost centre', 'Foto / QR-Code': 'Photo / QR code', 'PDF / Bild wählen': 'Choose PDF / image', 'Speichern + neu': 'Save + new',
  'z. B. Globus, Strom, Tanken': 'e.g. Globus, electricity, fuel', 'Diese Buchung löschen?': 'Delete this transaction?', 'Beträge prüfen': 'Check amounts', 'Bitte alle Konten wählen': 'Please select all accounts',
  'KI lesen': 'Read with AI', 'liest …': 'reading …', 'gelesen': 'read', 'Lese Beleg …': 'Reading receipt …', 'Positionen': 'Line items', 'Die App merkt sich die Zuordnung je Artikel für künftige Belege.': 'The app remembers the account for each item for future receipts.',
  'Im neuen Tab öffnen': 'Open in new tab', '— Konto wählen —': '— select account —', 'Beleg': 'Receipt', 'ansehen': 'view',
  // Konten
  'Konten verwalten': 'Manage accounts', 'Kontoauszug importieren': 'Import statement', 'Abgleichen': 'Reconcile', 'Abgleich läuft': 'Reconciling', 'Wert erfassen': 'Record value',
  'Kontoauszug vom': 'Statement date', 'Saldo laut Bank': 'Balance per bank', 'Abgeglichen': 'Reconciled', 'Differenz:': 'Difference:', 'Abgleich abschließen': 'Finish reconciliation',
  'Gegenkonto': 'Contra account', 'nur Buchungen ohne Beleg': 'only transactions without receipt', 'nur nicht abgeglichene': 'only unreconciled', '← Konten': '← Accounts', 'Konto nicht gefunden.': 'Account not found.',
  '– hake die Buchungen an, die auf dem Auszug stehen.': '– tick the transactions shown on the statement.', '– passt.': '– matches.', 'abhaken': 'tick',
  // Bank-Import
  'Bankkonto': 'Bank account', 'CSV-Datei wählen': 'Choose CSV file',
  'CSV-Export deiner Bank hochladen (ING: Umsätze → Export → CSV; andere Banken ähnlich). Bereits gebuchte Umsätze werden erkannt und abgehakt, neue Umsätze bekommen einen Kontierungsvorschlag aus deiner Historie und deinen Regeln.': 'Upload your bank’s CSV export (ING: transactions → export → CSV; other banks similar). Transactions already booked are recognised and ticked; new ones get an account suggestion from your history and rules.',
  'Umsatz': 'Transaction', 'Aktion': 'Action', 'Konto / Text': 'Account / text', 'neu buchen': 'book new', 'überspringen': 'skip', 'als Regel merken': 'remember as rule', 'aufgeteilt': 'split',
  'bearbeitet': 'done', 'Betrag ab €': 'Amount from €', 'Betrag bis €': 'Amount to €', '✓ abgeglichen': '✓ reconciled', 'Abgleich': 'Reconciled', 'Alle Buchungen': 'All transactions', '✓ mit Bank verknüpft': '✓ linked to bank', '✓ von Hand abgeglichen': '✓ reconciled by hand', 'noch nicht abgeglichen': 'not reconciled yet', 'Kontostand prüfen': 'Check balance', '✓ Kontostand stimmt': '✓ Balance matches', 'Kontostand stimmt noch nicht': 'Balance does not match yet', 'Bankstand ändern': 'Change bank balance', 'Differenz': 'Difference', 'Prüfen': 'Check', 'Buchungstext': 'Description', 'Offene per KI kontieren': 'Assign open ones with AI', 'KI arbeitet …': 'AI working …', 'schon gebucht': 'already booked', 'bereits importiert': 'already imported',
  'Bitte Bankkonto wählen': 'Please select a bank account', 'Bitte allen neuen Umsätzen ein Konto geben (oder überspringen).': 'Please give every new transaction an account (or skip it).', 'KI-Vorschlag': 'AI suggestion',
  // Budgets
  'Budget': 'Budget', 'Budget Monat': 'Monthly budget', 'Ausgegeben': 'Spent', 'Verfügbar': 'Available', 'Verbrauch': 'Usage', 'Ø 3 M': 'Avg 3 m', 'Ø 12 M': 'Avg 12 m', 'Jahr bis heute': 'Year to date',
  'Monatsbudget': 'Monthly budget', 'Jahresbudget': 'Annual budget', 'Soll bis heute': 'Plan to date', 'Hochrechnung': 'Forecast', 'Hochrechnung Jahresende': 'Forecast year end', 'Verfügbar im Jahr': 'Available this year',
  'entspricht im Jahr': 'equals per year', 'Budget gespeichert': 'Budget saved',
  'Beträge sind Monatsbudgets. Klick auf einen Budgetbetrag zum Ändern (gilt ab diesem Monat). „Jahr bis heute“ = Budget seit Januar minus Ausgaben seit Januar.': 'Amounts are monthly budgets. Click a budget amount to change it (applies from this month). “Year to date” = budget since January minus spending since January.',
  'Jahresbudget = Summe der Monatsbudgets (normalerweise 12 × Monatsbudget). „Verfügbar“ = Jahresbudget minus Ausgaben im Jahr – wie „Available“ in MoneyPlan. „Soll bis heute“ = anteiliges Budget bis heute; liegt „Ausgegeben“ darüber, bist du über Plan. Klick auf das Monatsbudget zum Ändern.': 'Annual budget = sum of the monthly budgets (normally 12 × monthly). “Available” = annual budget minus spending this year – like “Available” in MoneyPlan. “Plan to date” = pro-rata budget up to today; if “Spent” is higher, you are over plan. Click the monthly budget to change it.',
  // Cashflow-Plan
  '+ Konto': '+ Account', 'Budgets erneut festlegen': 'Set budgets again', 'Einnahmen geplant': 'Planned income', 'Ausgaben geplant': 'Planned expenses', 'Umbuchungen, Darlehen, Projekte': 'Transfers, loans, projects',
  'Ergebnis Jahr': 'Result for the year', 'Umbuchungen & Sparen': 'Transfers & savings', 'Darlehen (Tilgung)': 'Loans (repayment)', 'Anschaffungen (Vermögen)': 'Purchases (assets)',
  'Überschuss / Fehlbetrag': 'Surplus / deficit', 'Kumuliert': 'Cumulative', 'Jahresbetrag': 'Annual amount', 'Verteilen auf': 'Spread over', 'Verteilen': 'Spread', 'Zeile entfernen': 'Remove row', 'Vorjahr übernehmen': 'Use previous year',
  'Konto zum Plan hinzufügen': 'Add account to plan', 'Festlegen': 'Set', 'Vorbefüllen': 'Pre-fill', 'Neu vorbefüllen': 'Pre-fill again', 'Rückgängig machen': 'Undo', 'Wiederhergestellt': 'Restored', 'Bisher': 'Before', 'Neuer Betrag': 'New amount', 'andere Monate': 'different months', 'nur Darlehen': 'loans only', 'aus Darlehen berechnet': 'calculated from loans', 'Zinsen und Tilgung sind aus deinen Darlehen berechnet. Sonderzahlungen sind nicht enthalten, trag sie danach selbst beim Darlehen ein.': 'Interest and repayments are calculated from your loans. Extra payments are not included, so add them to the loan yourself afterwards.', 'Der Plan entspricht schon den aktuellen Zahlen': 'The plan already matches the current figures', 'Mindestens ein Konto wählen': 'Choose at least one account', 'Diese Konten bekommen neue Planzahlen. Nimm den Haken weg, wo deine bisherigen Zahlen bleiben sollen. Alle anderen Konten bleiben unverändert.': 'These accounts get new planned figures. Untick any where your current figures should stay. All other accounts stay unchanged.', 'Deine Budgets ändern sich erst, wenn du sie danach erneut festlegst.': 'Your budgets only change once you set them again afterwards.', 'Die Zahlen von vor dem letzten Vorbefüllen wiederherstellen? Spätere Änderungen an diesen Konten gehen dabei verloren.': 'Restore the figures from before the last pre-fill? Later changes to these accounts will be lost.', 'Leerer Plan': 'Empty plan', 'Konten selbst hinzufügen.': 'Add accounts yourself.', 'Übernimmt die Planzahlen eines vorhandenen Plans.': 'Copies the figures of an existing plan.',
  'Übernimmt je Konto die tatsächlichen Beträge des Vorjahres': 'Takes each account’s actual amounts from the previous year', 'Monat für Monat': 'month by month',
  '(z. B. Versicherung im Fälligkeitsmonat) und ergänzt Daueraufträge mit ihren Terminen. Zinsen und Tilgung werden aus deinen Darlehen berechnet. Danach anpassen.': '(e.g. insurance in its due month) and adds standing orders on their dates. Interest and repayments are calculated from your loans. Adjust afterwards.',
  'Beträge sind positiv einzutragen. Ausgaben werden beim Festlegen zu monatsgenauen Budgets; Umbuchungen, Darlehen und Einnahmen dienen nur der Planung.': 'Enter amounts as positive numbers. When set, expenses become month-by-month budgets; transfers, loans and income are for planning only.',
  // Darlehen
  '+ Darlehen': '+ Loan', 'Restschuld gesamt': 'Total outstanding', 'Raten / Monat': 'Payments / month', 'davon Zinsen': 'of which interest', 'Restschuld': 'Outstanding', 'Offen': 'Open',
  'Sollzins': 'Interest rate', 'Rate': 'Payment', 'Zinsbindung bis': 'Fixed rate until', 'Restschuld bei Ablauf': 'Outstanding at end of fixed rate', 'Zinsen bis dahin': 'Interest until then',
  'Zinsbindung fehlt': 'Fixed-rate period missing', '– bitte eintragen': '– please enter', 'Schuldenfrei (bei gleicher Rate)': 'Debt-free (same payment)', 'Rate deckt die Zinsen nicht': 'Payment does not cover interest',
  'Sondertilgung erlaubt / Jahr': 'Special repayment allowed / year', 'Kündigungsrecht § 489 BGB ab': 'Right to terminate (§ 489 BGB) from', 'Frist 6 Monate': '6 months’ notice', 'Tilgungsplan nach Jahren': 'Repayment plan by year',
  'Zinsen': 'Interest', 'Tilgung': 'Repayment', 'Bezeichnung': 'Name', 'Bank / Gläubiger': 'Bank / lender', 'aufgenommen (ich schulde)': 'taken (I owe)', 'verliehen (mir wird geschuldet)': 'lent (owed to me)',
  'Darlehenskonto': 'Loan account', 'Darlehensbetrag': 'Loan amount', 'Auszahlung am': 'Paid out on', 'Sollzins % p. a.': 'Interest rate % p.a.', 'Monatsrate': 'Monthly payment', 'Sondertilgung % / Jahr': 'Special repayment % / year',
  'aus Buchungen': 'from transactions', 'z. B. Forward-Darlehen angefragt': 'e.g. forward loan requested', 'Neues Darlehen': 'New loan', '— neues Konto anlegen —': '— create new account —', '— wählen —': '— select —',
  'Restschuld = tatsächlicher Kontostand aus deinen Buchungen. Prognosen rechnen mit gleichbleibender Rate ab heute. Monatliche Raten aus Daueraufträgen werden automatisch in Tilgung und Zinsen aufgeteilt.': 'Outstanding = actual account balance from your transactions. Forecasts assume the same payment from today. Monthly payments from standing orders are split automatically into repayment and interest.',
  // Projekte
  '+ Projekt': '+ Project', 'Projekt': 'Project', 'Zugeteilt': 'Allocated', 'abgeschlossen': 'completed', '← Projekte': '← Projects', 'Nach Kostenstelle / Handwerker': 'By cost centre / contractor',
  'Mittel zugeteilt': 'Funds allocated', 'noch keine': 'none yet', 'Zuteilen': 'Allocate', 'ohne Zuordnung': 'unassigned', 'Neues Projekt': 'New project', 'Finanziert aus': 'Funded from',
  'Kostenstellen / Handwerker (eine pro Zeile)': 'Cost centres / contractors (one per line)', 'Zugeordnet': 'Assigned',
  // Daueraufträge
  '+ Dauerauftrag': '+ Standing order', 'Feste Ausgaben / Monat': 'Fixed expenses / month', 'Feste Einnahmen / Monat': 'Fixed income / month', 'Nächste': 'Next', 'Von → An': 'From → To', 'Rhythmus': 'Frequency',
  'buchen': 'book', 'pausiert': 'paused', 'Neuer Dauerauftrag': 'New standing order', 'Nächster Termin': 'Next date', 'Darlehensrate (Zins/Tilgung aufteilen)': 'Loan payment (split interest/repayment)', 'Dauerauftrag löschen?': 'Delete standing order?', 'Gebucht': 'Booked', 'Buchen': 'Book',
  // Auswertung
  'Einnahmen und Ausgaben, letzte 12 Monate': 'Income and expenses, last 12 months', 'Nach Kategorie': 'By category', 'Nach Konto': 'By account', 'Jahre im Vergleich': 'Years compared', 'Spenden je Jahr': 'Donations per year', 'Nettovermögen, 5 Jahre': 'Net worth, 5 years',
  // Belege
  'Belege hinzufügen': 'Add receipts', 'Buchungen mit Beleg': 'Transactions with receipt', 'zuordnen': 'assign', 'neue Buchung': 'new transaction', 'nicht erkannt': 'not recognised', 'Beleg zuordnen': 'Assign receipt', 'Beleg löschen?': 'Delete receipt?', 'Erkannt': 'Recognised',
  'Belege hier sammeln (PDF aus Händler-Apps, Fotos von Kassenbons). Am Handy geht es auch direkt aus der Händler-App:': 'Collect receipts here (PDFs from store apps, photos of paper receipts). On your phone you can also share directly from the store app:',
  'Teilen → Homebase': 'Share → Homebase',
  '. Die App liest Betrag und Datum aus und hängt den Beleg automatisch an die passende Buchung. Was noch nicht passt, wartet hier – zum Beispiel bis der Kontoauszug importiert ist.': '. The app reads amount and date and attaches the receipt to the matching transaction automatically. Anything without a match waits here – for example until the bank statement is imported.',
  // Einstellungen
  'Backup': 'Backup', 'Backups sind': 'Backups are', 'verschlüsselt': 'encrypted', '– du kannst sie bedenkenlos in OneDrive ablegen. Zum Öffnen brauchst du deine Passphrase (bzw. den Wiederherstellungsschlüssel).': '– you can safely keep them in OneDrive. To open them you need your passphrase (or the recovery key).',
  'Automatisch:': 'Automatic:', 'kein Ordner gewählt': 'no folder selected', 'Backup-Ordner wählen': 'Choose backup folder', 'Anderen Ordner wählen': 'Choose another folder', 'Intervall': 'Interval', 'Backup herunterladen': 'Download backup', 'Backup wiederherstellen': 'Restore backup',
  'Wähle einen Ordner in deinem OneDrive (z. B.': 'Choose a folder in your OneDrive (e.g.', 'Automatische Ordner-Backups gehen in Chrome oder Edge am PC. Hier kannst du ein Backup herunterladen.': 'Automatic folder backups work in Chrome or Edge on a PC. Here you can download a backup.',
  'Sicherheit': 'Security', 'Speicher:': 'Storage:', 'Passphrase ändern': 'Change passphrase', 'Neuen Wiederherstellungsschlüssel': 'New recovery key', 'Sperren (Schlüssel auf diesem Gerät vergessen)': 'Lock (forget key on this device)',
  'Standardkonten': 'Default accounts', 'Zahlkonto für neue Buchungen': 'Payment account for new transactions', 'Zinskonto für Darlehensraten': 'Interest account for loan payments',
  'Kontierungsregeln': 'Assignment rules', 'Entstehen beim Bank-Import („als Regel merken“). Text-Teil → Konto.': 'Created during bank import (“remember as rule”). Text part → account.', 'Noch keine Regeln.': 'No rules yet.',
  'KI (optional)': 'AI (optional)', 'API-Schlüssel': 'API key', 'Modell': 'Model',
  'Belege auslesen und unbekannte Bankumsätze kontieren – mit deinem eigenen Anthropic-API-Schlüssel (console.anthropic.com). Gesendet wird nur der jeweilige Beleg bzw. Umsatz und nur, wenn du auf „KI lesen“ bzw. „per KI kontieren“ klickst. Der Schlüssel wird verschlüsselt gespeichert.': 'Read receipts and assign unknown bank transactions – with your own Anthropic API key (console.anthropic.com). Only the receipt or transaction concerned is sent. The key is stored encrypted.',
  'Daten': 'Data', 'Konten & Kategorien verwalten': 'Manage accounts & categories', 'MoneyPlan erneut übernehmen': 'Re-import MoneyPlan',
  'Erneute Übernahme ersetzt alle Buchungen durch den Stand aus MoneyPlan (z. B. solange du beide Programme parallel nutzt). Deine Darlehensangaben, Regeln, KI-Einstellungen und Belege bleiben erhalten.': 'Re-importing replaces all transactions with the current MoneyPlan data (e.g. while you use both programs in parallel). Your loan details, rules, AI settings and receipts are kept.',
  'Buchungen als CSV (Excel)': 'Transactions as CSV (Excel)', 'Alles als JSON': 'Everything as JSON', 'Achtung: CSV/JSON-Exporte sind unverschlüsselt.': 'Note: CSV/JSON exports are not encrypted.',
  'Sprache': 'Language', 'Ordner gewählt': 'Folder selected', 'Erstelle Backup …': 'Creating backup …', 'Sichere in deinen Ordner …': 'Backing up to your folder …', 'Stelle wieder her …': 'Restoring …', 'Wiederherstellen': 'Restore',
  'Aktuelle Passphrase': 'Current passphrase', 'Aktuelle Passphrase vergessen?': 'Forgot current passphrase?', 'Neue Passphrase': 'New passphrase', 'Neuer Wiederherstellungsschlüssel': 'New recovery key',
  'Der alte Schlüssel wird damit ungültig.': 'The old key becomes invalid.', 'Erzeugen': 'Generate', 'Neuer Schlüssel aktiv': 'New key active', 'Neue Passphrasen stimmen nicht überein.': 'New passphrases do not match.',
  'Aktuelle Passphrase bzw. Wiederherstellungsschlüssel ist falsch.': 'Current passphrase or recovery key is wrong.', 'Passphrase geändert. Andere Geräte müssen neu entsperrt werden, wenn sie gesperrt sind.': 'Passphrase changed. Other devices must be unlocked again if they are locked.',
  'Alle Buchungen durch den Stand aus dieser MoneyPlan-Datei ersetzen?': 'Replace all transactions with the data from this MoneyPlan file?',
  // Konten verwalten
  'Konten & Kategorien': 'Accounts & categories', '+ Kategorie': '+ Category', 'inaktive Konten zeigen': 'show inactive accounts', 'umbenennen': 'rename', '← Einstellungen': '← Settings', 'Neues Konto': 'New account',
  'E-Mail oder Passwort falsch.': 'Wrong email or password.', 'Für diese E-Mail gibt es schon ein Konto.': 'An account already exists for this email.',
  'E-Mail noch nicht bestätigt – bitte den Link in der Bestätigungsmail anklicken.': 'Email not confirmed yet – please click the link in the confirmation email.',
  'Fast geschafft: Bitte den Link in der Bestätigungsmail anklicken und dann hier anmelden.': 'Almost done: please click the link in the confirmation email, then sign in here.',
  'Sprache / Language': 'Sprache / Language', 'Projekte (Ausgaben gesamt)': 'Projects (total spent)', 'Ausgaben nach Konto': 'Expenses by account', 'Einnahmen nach Konto': 'Income by account', 'nur dieses Gerät': 'this device only',
  'Privat': 'Private', 'Gesamt': 'Combined', 'Bereiche': 'Areas', 'Bereich': 'Area', 'GmbH-Bereich einrichten': 'Set up company (GmbH) area', 'Einrichten': 'Set up', 'Name der Gesellschaft': 'Company name',
  'Die Finanzen deiner GmbH getrennt von den privaten führen – mit gemeinsamem Nettovermögen in der Ansicht „Gesamt“.': 'Keep your company’s finances separate from your private ones – with a combined net worth in the “Combined” view.',
  'GmbH-Bereich eingerichtet': 'Company area set up', 'in „Gesamt“ herausrechnen (Beteiligung an der eigenen GmbH)': 'exclude in “Combined” (stake in own company)', 'in Gesamt herausgerechnet': 'excluded in Combined',
  'GmbH Bankkonten': 'Company bank accounts', 'GmbH Beteiligungen': 'Company shareholdings', 'GmbH Einnahmen': 'Company income', 'GmbH Ausgaben': 'Company expenses', 'GmbH Darlehen': 'Company loans',
  'Dividenden': 'Dividends', 'Zinserträge GmbH': 'Company interest income', 'Steuerberatung GmbH': 'Company tax advice', 'Bankgebühren GmbH': 'Company bank charges', 'Steuern GmbH (KSt/GewSt)': 'Company taxes (CIT/trade tax)', 'Sonstige Kosten GmbH': 'Other company costs', 'Beteiligung DuraGroup': 'Shareholding DuraGroup', 'GmbH Bankkonto': 'Company bank account',
  'Anfangssaldo': 'Opening balance', 'IBAN': 'IBAN', 'inaktiv (ausblenden)': 'inactive (hide)', 'Kategorie wählen': 'Select category', 'Neue Kategorie': 'New category', 'Kategorie umbenennen': 'Rename category'
};
const P = [ // Muster für Texte mit Zahlen/Namen
  [/^(-?[\d.,]+\s*€) nach Steuern$/, '$1 after tax'],
  [/^Aus deinen Buchungen geschätzt: (.+) pro Monat \((\d+) Monate\)\.$/, 'Estimated from your transactions: $1 per month ($2 months).'], [/^(\d+) Jahre$/, '$1 years'], [/^In (\d+) Jahren$/, 'In $1 years'],
  [/^(.+) gegenüber gespeichertem Plan$/, '$1 compared with saved plan'], [/^(GmbH|Privat): Das Guthaben reicht ab (.+) nicht mehr aus\.$/, (m, a, b) => `${a === 'Privat' ? 'Private' : a}: cash runs out from ${b}.`], [/^Gespeicherter Plan: (.+)$/, 'Saved plan: $1'],
  [/^Erlaubt sind höchstens (.+) pro Kalenderjahr\.$/, 'At most $1 per calendar year is allowed.'], [/^Sonderzahlung höchstens (.+) pro Kalenderjahr$/, 'extra payment at most $1 per calendar year'], [/^Nach der Sonderzahlung bleiben (.+) auf dem Tagesgeld\.$/, 'After the extra payment, $1 stays in savings.'], [/^Abbezahlt (.+), Zinsen (.+)$/, 'Repaid $1, interest $2'], [/^Im Zeitraum nicht abbezahlt, Zinsen (.+)$/, 'Not repaid within period, interest $1'],
  [/^Gleichstand bei dauerhaft (.+) % Tagesgeld, solange der Pauschbetrag reicht, sonst (.+) %\. Eine Sonderzahlung bekommst du nicht zurück: Behalte deine Notreserve\.$/, 'Break-even at a permanent savings rate of $1 % while the allowance lasts, otherwise $2 %. You cannot get an extra payment back: keep your emergency reserve.'],
  [/^(\d+) Buchungen$/, '$1 transactions'], [/^(\d+) Buchungen · (\d+) mit Beleg$/, '$1 transactions · $2 with receipt'],
  [/^(\d+) fällig$/, '$1 due'], [/^: (\d+) Buchungen nicht abgeglichen$/, ': $1 transactions not reconciled'],
  [/^Zuletzt abgeglichen: (.+) mit (.+)$/, 'Last reconciled: $1 at $2'],
  [/^: Zinsbindung endet (.+) \(in (\d+) Monaten\), Restschuld dann ca\. (.+)\. Anschlussfinanzierung prüfen\.$/, ': fixed rate ends $1 (in $2 months), then approx. $3 outstanding. Check follow-up financing.'],
  [/^Vormonat: Einnahmen (.+), Ausgaben (.+)$/, 'Previous month: income $1, expenses $2'],
  [/^Geld (.+) · Vermögenswerte (.+) · Darlehen (.+?)( · verliehen (.+))?$/, (m, a, b, c, d, e) => `Money ${a} · Assets ${b} · Loans ${c}${d ? ' · lent ' + e : ''}`],
  [/^(\d+) Buchungen erzeugt(, (\d+) waren schon gebucht)?$/, (m, a, b, c) => `${a} transactions created${b ? `, ${c} were already booked` : ''}`],
  [/^(\d+) Umsätze übernommen(, (\d+) Beleg\(e\) zugeordnet)?$/, (m, a, b, c) => `${a} transactions imported${b ? `, ${c} receipt(s) assigned` : ''}`],
  [/^(\d+) Buchungen übernommen$/, '$1 transactions imported'], [/^Backup gespeichert: (.+)$/, 'Backup saved: $1'],
  [/^(\d+) Beleg\(e\) (gespeichert|empfangen)(, (\d+) automatisch zugeordnet)?(, (\d+) im Eingang)?$/, (m, a, b, c, d, e, f) => `${a} receipt(s) ${b === 'empfangen' ? 'received' : 'saved'}${c ? `, ${d} assigned automatically` : ''}${e ? `, ${f} in inbox` : ''}`],
  [/^(\d+) Beleg\(e\) aus dem Eingang zugeordnet$/, '$1 receipt(s) assigned from inbox'],
  [/^Ausgegeben (\d{4})$/, 'Spent $1'], [/^Ist (\d{4})$/, 'Actual $1'], [/^Einnahmen (\d{4})$/, 'Income $1'], [/^Ausgaben (\d{4})$/, 'Expenses $1'],
  [/^Neu vorbefüllen aus (\d{4})$/, 'Pre-fill again from $1'], [/^Neu vorbefüllt am (.+)\.$/, 'Pre-filled again on $1.'], [/^(\d+) Konten neu vorbefüllt$/, '$1 accounts pre-filled again'],
  [/^Als Budgets (\d{4}) festlegen$/, 'Set as budgets $1'], [/^Budgets (\d{4}) festgelegt am (.+)\. Änderungen am Plan wirken erst nach erneutem Festlegen\.$/, 'Budgets $1 set on $2. Changes to the plan only take effect after setting them again.'],
  [/^Budgets (\d{4}) festgelegt$/, 'Budgets $1 set'], [/^Cashflow-Plan (\d{4})$/, 'Cash flow plan $1'], [/^Für (\d{4}) gibt es noch keinen Plan\.$/, 'There is no plan for $1 yet.'],
  [/^Aus (\d{4}) vorbefüllen$/, 'Pre-fill from $1'], [/^Plan (\d{4}) kopieren$/, 'Copy plan $1'],
  [/^Plan (.+) · Ist (\d{4}): (.+)$/, 'Plan $1 · Actual $2: $3'],
  [/^(\d+) Ausgabenkonten als monatsgenaue Budgets für (\d{4}) festlegen\?.*$/, '$1 expense accounts will be set as month-by-month budgets for $2. Existing budgets of these accounts for $2 are replaced. Accounts without a plan row keep their budget.'],
  [/^Ausgaben · Ø Saldo (.+) \/ Monat$/, 'Expenses · avg balance $1 / month'],
  [/^(\d+) fällige buchen$/, 'Book $1 due'], [/^\)\. Beim Öffnen der App am PC wird automatisch gesichert, wenn das letzte Backup älter als das Intervall ist\. Die letzten (\d+) Backups bleiben erhalten\.$/, '). When the app is opened on a PC it backs up automatically if the last backup is older than the interval. The latest $1 backups are kept.'],
  [/^(Ausgaben|Einnahmen) (\d{4})$/, (m, a, y) => (a === 'Ausgaben' ? 'Expenses ' : 'Income ') + y],
  [/^Vorhandenes Konto „(.+)“ \((.+)\)$/, 'Existing account “$1” ($2)'],
  [/^Budget: (.+)$/, 'Budget: $1'], [/^Gilt ab (.+?)\.(.*)$/, (m, a, b) => `Applies from ${a}.${b.replace(/Ø (\d) Monate/g, 'avg $1 months').replace(/Ø 12 Monate/g, 'avg 12 months').replace('Ø bisher', 'avg so far').replace('/ Monat', '/ month')}`],
  [/^Monatsbudget ab (.+)$/, 'Monthly budget from $1'], [/^(.+) \((\d+) Mon\.\)$/, '$1 ($2 mo.)'], [/^Zins (.+) · Tilgung (.+)$/, 'Interest $1 · repayment $2'],
  [/^von (.+) · Rest (.+)$/, 'of $1 · remaining $2'], [/^Budget (.+)$/, 'Budget $1'],
  [/^(\d+) Positionen · (\d+) neu – bitte Konto prüfen$/, '$1 line items · $2 new – please check account'], [/^(\d+) Positionen · alle bekannt$/, '$1 line items · all known'],
  [/^Erkannt: (.+)$/, (m, a) => 'Recognised: ' + a.replace(' vom ', ' on ').replace(' · bar', ' · cash').replace(' · Karte', ' · card').replace(' · Kasse bekannt', ' · register known').replace(' · neue Kasse – wird nach dem Speichern gemerkt', ' · new register – remembered after saving')],
  [/^Kein Kassen-QR-Code erkannt – Beleg ist trotzdem angehängt\.$/, 'No register QR code found – receipt is attached anyway.'], [/^Betrag nicht erkannt – Beleg ist trotzdem angehängt\.$/, 'Amount not recognised – receipt is attached anyway.'],
  [/^Aufteilung stimmt nicht: Von (.+), An (.+), Betrag (.+)$/, 'Split does not add up: from $1, to $2, amount $3'],
  [/^wie „(.+)“$/, 'like “$1”'], [/^Aufteilung wie „(.+)“$/, 'split like “$1”'], [/^Regel „(.+)“$/, 'rule “$1”'],
  [/^alle (\d+) (.+)$/, 'every $1 $2'], [/^„(.+)“ schon jetzt für den (.+) buchen\?$/, 'Book “$1” now for $2?'],
  [/^(\d+) neu$/, '$1 new'], [/^(\d+) Treffer – bitte wählen$/, '$1 matches – please choose'], [/^1 Buchung mischt Privat und GmbH\.$/, '1 transaction mixes Private and GmbH.'], [/^(\d+) Buchungen mischen Privat und GmbH\.$/, '$1 transactions mix Private and GmbH.'], [/^In (\d+) Buchungen aufgeteilt$/, 'Split into $1 transactions'], [/^gleicher Betrag schon gebucht am ([\d.]+) – falls dieselbe: „abhaken“ wählen(.*)$/, 'same amount already booked on $1 – if it is the same, choose “tick”$2'], [/^abhaken \(([\d.]+)\)$/, 'tick ($1)'], [/^Alle \((\d+)\)$/, 'All ($1)'], [/^Neu buchen \((\d+)\)$/, 'Book new ($1)'], [/^Ohne Konto \((\d+)\)$/, 'No account ($1)'], [/^Noch nicht bearbeitet \((\d+)\)$/, 'Not done yet ($1)'], [/^Schon gebucht \((\d+)\)$/, 'Already booked ($1)'], [/^Übersprungen \((\d+)\)$/, 'Skipped ($1)'], [/^Bankimport ([\d.]+) · (.+) – gleiche Buchung schon vorhanden$/, 'Bank import $1 · $2 – same transaction already exists'], [/^Bankimport ([\d.]+) · (.+) – schon als 2 Buchungen erfasst$/, 'Bank import $1 · $2 – already entered as 2 transactions'], [/^([\d.]+) · (.+) – (\d+)× gleiche Buchung$/, '$1 · $2 – $3× identical transaction'], [/^schon gebucht in 2 Buchungen \((.+)\)$/, 'already booked as 2 transactions ($1)'], [/^geteilt: (.+)$/, 'split: $1'], [/^neu erfasst am ([\d.]+)$/, 'newly booked on $1'], [/^(\d+) Umsätze jetzt zugeordnet$/, '$1 entries now matched'], [/^schon gebucht \(zusammen ([\d,]+) €\)$/, 'already booked (together $1 €)'], [/^Nächste Rate \(([\d.]+)\)$/, 'Next instalment ($1)'], [/^Import auf: (.+)$/, 'Importing into: $1'], [/^Die IBAN aus der Datei \((.+)\) ist keinem Konto zugeordnet – bitte oben prüfen, ob das richtige Bankkonto gewählt ist\.$/, 'The IBAN in the file ($1) is not linked to any account – please check above that the right bank account is selected.'], [/^IBAN gespeichert – künftige Importe wählen das Konto automatisch$/, 'IBAN saved – future imports pick the account automatically'], [/^(\d+) schon gebucht$/, '$1 already booked'],
  [/^Passend zu (.+)$/, 'Matching $1'], [/^Neueste Buchungen – auf eine Buchung klicken\.$/, 'Latest transactions – click a transaction.'],
  [/^Ordner (.+), letztes Backup (.+)$/, 'Folder $1, last backup $2'], [/^Wert erfassen: (.+)$/, 'Record value: $1'], [/^Budget (\d{4})$/, 'Budget $1']
];
const LONG = { Januar: 'January', Februar: 'February', März: 'March', April: 'April', Mai: 'May', Juni: 'June', Juli: 'July', August: 'August', September: 'September', Oktober: 'October', November: 'November', Dezember: 'December' };
const SHORT = { Mär: 'Mar', Mai: 'May', Okt: 'Oct', Dez: 'Dec' };

export const lang = () => { try { return localStorage.getItem('lang') || 'de'; } catch { return 'de'; } };
export function setLang(l) { try { localStorage.setItem('lang', l); } catch {} location.reload(); }

function tr(s) {
  const t = s.trim(); if (!t || !/[A-Za-zÄÖÜäöüß]/.test(t)) return null;
  let out = D[t];
  if (out == null) {
    let m = t.match(/^(Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember) (\d{4})$/);
    if (m) out = LONG[m[1]] + ' ' + m[2];
    else if ((m = t.match(/^(Jan|Feb|Mär|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez) (\d\d)$/))) out = (SHORT[m[1]] || m[1]) + ' ' + m[2];
    else for (const [re, rep] of P) if (re.test(t)) { out = t.replace(re, rep); break; }
  }
  if (out == null || out === t) return null;
  return s.replace(t, out);
}
function trAttr(el, a) {
  const v = el.getAttribute(a); if (!v) return;
  const parts = v.split(' · '); const tp = parts.map(p => tr(p) ?? p).join(' · ');
  if (tp !== v) el.setAttribute(a, tp);
}
function walk(root) {
  if (root.nodeType === 3) { const p = root.parentElement; if (p && !/^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName) && !p.closest('[data-raw]')) { const n = tr(root.nodeValue); if (n != null) root.nodeValue = n; } return; }
  if (root.nodeType !== 1) return;
  const els = [root, ...root.querySelectorAll('*')];
  for (const el of els) {
    if (el.tagName === 'OPTION' && !el.hasAttribute('value')) el.setAttribute('value', el.textContent); // Wert nicht mitübersetzen
    for (const a of ['placeholder', 'title', 'aria-label', 'label']) if (el.hasAttribute(a)) trAttr(el, a);
  }
  const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  const list = []; while ((n = it.nextNode())) list.push(n);
  for (const t of list) walk(t);
}
export function startI18n() {
  document.documentElement.lang = lang();
  if (lang() !== 'en') return;
  document.title = 'Homebase';
  walk(document.body);
  new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') walk(m.target); else m.addedNodes.forEach(walk); } })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
}
