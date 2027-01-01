# Erinnerungen einrichten (einmalig, ca. 5 Minuten)

Geht am PC oder am Handy im Browser. Am PC ist das Kopieren bequemer.
Der Server erfährt nur Uhrzeiten und Wochentage. Die Texte bleiben auf deinem Gerät.

## 1. Datenbank vorbereiten

1. [Die Datei erinnerungen.sql öffnen](https://github.com/benjaminmenn-web/finanzen/blob/main/supabase/erinnerungen.sql) und oben rechts auf das Kopier-Symbol tippen.
2. Auf [supabase.com/dashboard](https://supabase.com/dashboard) dein Projekt öffnen, links **SQL Editor** wählen, dann **New query**.
3. Alles einfügen und **Run** drücken. Falls Supabase nachfragt, bestätigen. Am Ende darf kein Fehler stehen.

## 2. Versand anlegen

1. [Die Datei index.ts öffnen](https://github.com/benjaminmenn-web/finanzen/blob/main/supabase/functions/erinnern/index.ts) und wieder alles kopieren.
2. In Supabase links **Edge Functions** wählen, dann **Deploy a new function** und **Via Editor**.
3. Den vorhandenen Beispielcode komplett löschen und den kopierten Code einfügen.
4. Als Namen genau `erinnern` eintragen und **Deploy function** drücken.
5. Die Funktion `erinnern` öffnen, in ihren Einstellungen **Verify JWT** ausschalten und speichern.
   Der Aufruf ist durch ein eigenes Geheimnis geschützt, das Schritt 1 automatisch erzeugt hat.

## 3. In der App einschalten (auf jedem Gerät)

1. Zwei Minuten warten, dann in der App **Ziele > Mehr > Erinnerungen** öffnen.
2. Uhrzeiten anpassen, **Einschalten** drücken und Benachrichtigungen erlauben.
3. Für einzelne Gewohnheiten oben auf derselben Seite die Gewohnheit antippen und beliebig viele Uhrzeiten eintragen.
4. **Testnachricht** drücken. Sie kommt in etwa einer Minute.

Klappt etwas nicht, steht oben auf der Seite „Erinnerungen“, welcher Schritt noch fehlt.

## Wieder entfernen

Im SQL Editor `select cron.unschedule('erinnern');` ausführen und die Funktion `erinnern` löschen.
