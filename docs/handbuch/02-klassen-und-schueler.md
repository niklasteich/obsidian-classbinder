# 2 Klassen und Schülerinnen und Schüler anlegen

Bevor du Noten einträgst, legst du deine Klassen an und füllst sie mit Namen. Das geht von Hand oder mit einer Klassenliste aus Untis. Alles dazu findest du in der **Verwaltung**: der Reiter oben rechts neben **Noten**. Links wählst du den Bereich, hier **Klassen**.

![Verwaltung › Klassen: die Klassen mit Zahl der Schüler und Fächern](bilder/classes.png)

## Eine Klasse anlegen

1. Öffne die **Verwaltung** und klicke bei **Klassen** auf **Klasse anlegen**.
2. Trage den **Klassennamen** ein, wie er im Stundenplan steht, z. B. „AX24“.
3. Wähle den **Notenschlüssel** der Klasse. Er bestimmt, wie gerechnet wird, z. B. ob Noten, Notenpunkte oder Prozent gelten. Vorgabe ist „Anlage A“; mitgeliefert sind außerdem „Anlage B/C und AV“, „Anlage D (EF)“, „Anlage D (Q1/Q2)“ und „IHK“.
4. Hake die **Fächer** an, die die Klasse hat. Fehlt eins, legst du es vorher unter **Verwaltung › Fächer** an und weist es der Klasse danach zu (Seite 3); der Dialog sagt das unter den Haken.
5. Klicke auf **Anlegen**.

![Dialog „Klasse anlegen“ mit Klassenname, Notenschlüssel und den Fächern zum Anhaken](bilder/class-new.png)

Weitere Fächer weist du später auf der Seite der Klasse zu; das beschreibt Seite 3.

## Namen von Hand eintragen

1. Klicke in der Liste auf die Klasse. Ihre Seite zeigt die Fächer und darunter die Schülerinnen und Schüler. Klicke bei **Schüler** auf **Schüler hinzufügen**.

![Seite der Klasse AX23: Fächer mit Gewichtung, darunter die Schülerinnen und Schüler mit Kürzel und Zugangsdatum](bilder/admin-class.png)
2. Schreibe einen Namen je Zeile, als „Vorname Nachname“ oder „Nachname, Vorname“.
3. Prüfe das Datum unter **Zugang ab**.
4. Klicke auf **Schüler hinzufügen**.

![Dialog „Schüler hinzufügen“ mit zwei Namen und dem Zugangsdatum](bilder/students-add.png)

Jede Person bekommt ein zufälliges **Kürzel** wie „GV390“. In den Notendaten steht nur dieses Kürzel; der Name steht allein in der Schlüsseldatei (siehe [Seite 1](01-einrichten.md)). Sie entsteht von selbst.

## Klassenliste aus Untis übernehmen

1. Exportiere in Untis die Klassenliste als CSV: *Unterricht › Klasse › Berichte › „Schüler\*innen im Unterricht“*.
2. Öffne in der Verwaltung die Klasse und klicke bei **Schüler** auf **Aus CSV importieren**.
3. Klicke auf **Datei wählen** und wähle die exportierte Datei. Noch wird nichts gespeichert.
4. Classbinder zeigt dir, was sich ändern würde:
   - **Neu in der Klasse:** Namen, die noch fehlen.
   - **Schon in der Klasse:** Namen, die es schon gibt. Fehlende E-Mail-Adressen werden ergänzt.
   - **Ausgetreten laut Untis:** Namen mit Austrittsdatum. Sie bekommen dieses Datum als Abgang.
   - **Andere Klasse, nicht übernommen:** Zeilen einer anderen Klasse. Steht hier fast alles, hast du vermutlich die falsche Datei gewählt.
5. Klicke auf **Änderungen übernehmen**.

Übernommen werden nur Name, Vorname, Klasse, Eintritt, Austritt und E-Mail. Geschlecht und Telefonnummern bleiben außen vor. Die Datei selbst wird nicht gespeichert; lösche sie nach dem Import aus deinem Download-Ordner.

Du kannst den Import später mit einer neueren Liste wiederholen. Er ergänzt dann nur, was neu ist.

## Angaben ändern, Klasse wechseln

Am Ende jeder Zeile in der Liste der Schülerinnen und Schüler stehen drei Symbole: Stift (**Bearbeiten**), Pfeile (**In andere Klasse wechseln**) und Papierkorb (**Löschen**). Ein Klick auf die Zeile öffnet ebenfalls **Bearbeiten**.

![Dialog „Bearbeiten“ mit Vorname, Nachname, Spitzname, E-Mail, „Zugang ab“ und „Letzter Tag in der Klasse“](bilder/person-edit.png)

- **Name und E-Mail:** etwa nach einer Namensänderung. Die Noten bleiben beim Kürzel.
- **Spitzname (optional):** für alle, die lieber so angesprochen werden. Er steht in Klammern hinter dem Namen („Alexander Beispiel (Alex)“), solange Namen angezeigt werden; mit dem Auge ausgeblendet verschwindet auch er. Sortiert wird weiter nach dem offiziellen Namen. Er steht nur in der Schlüsseldatei (höchstens 30 Zeichen).
- **Zugang ab:** der erste Tag in der Klasse. Liegt eine Leistung davor, weist Classbinder in den Hinweisen zur Person darauf hin.
- **Letzter Tag in der Klasse:** Trage ihn ein, wenn jemand die Klasse verlässt. Leer heißt: noch in der Klasse. Noten und Kürzel bleiben erhalten, und du kannst das Datum jederzeit ändern oder wieder leeren. Nach diesem Tag steht die Person nicht mehr in **Stunde benoten** und in der Eingabe neuer Leistungen.

**In andere Klasse wechseln:** Wähle die neue Klasse und den ersten Tag dort. Das Kürzel bleibt gleich; in der alten Klasse endet die Zugehörigkeit am Tag davor.

![Dialog „Klasse wechseln“ mit der neuen Klasse und dem ersten Tag dort](bilder/person-move.png)

## Eine Person löschen

Löschen ist für Fälle gedacht, in denen die Daten wirklich weg sollen, etwa nach Ablauf der Aufbewahrungsfrist oder bei einer versehentlich angelegten Person. Hat jemand nur die Klasse verlassen, trage stattdessen den letzten Tag ein.

1. Klicke am Ende der Zeile auf den **Papierkorb**. Classbinder zeigt, was gelöscht wird, und zwar in allen Klassen und Halbjahren: Noten, Bemerkungen, Gespräche, Notizen zur Person, Einträge in Listen und Gruppen und der Name in der Schlüsseldatei.
2. Klicke auf **Weiter** und gib das Kürzel der Person ein. Erst dann lässt sich **Endgültig löschen** anklicken.

![Dialog zum Löschen einer Person: oben der Hinweis auf „Bearbeiten“, darunter, was gelöscht wird und was bestehen bleibt](bilder/erase.png)

**Danach gibt es kein Rückgängig.** Bestehen bleibt:

- das Kürzel ohne Namen, damit es niemand anderes bekommt,
- die Daten in den **Sicherungen**, weiter unter dem Kürzel; stellst du eine davon wieder her, sind sie zurück. Classbinder behält die letzten 30 Sicherungen,
- PDF- und CSV-Dateien, die du schon erstellt hast,
- die gelöschte Notiz im Papierkorb, bis du ihn leerst,
- Namen, die du selbst in andere Notizen oder Texte geschrieben hast.

Auch Kopien deines Vaults, etwa in einem Cloud-Ordner, kennt Classbinder nicht. Willst du alles entfernen, sieh dort selbst nach.

## Eine Klasse archivieren

Eine Klasse, die du nicht mehr unterrichtest, kannst du mit dem Knopf **Archivieren** oben auf ihrer Seite ablegen. Sie wandert in der Klassenliste in den eingeklappten Abschnitt **Archiviert (n)**, ihre Noten und Kürzel bleiben erhalten, und du kannst sie jederzeit mit **Wieder aktivieren** zurückholen. In den Auswahlen der Noten und der Notizen steht sie hinter den anderen Klassen mit dem Zusatz „(archiviert)“, damit du ihre alten Noten ansehen kannst; beim Start wird nie eine archivierte Klasse vorgewählt.

## Stolperstellen

- **„Für Namen brauchst du eine Schlüsseldatei.“** Lege sie zuerst unter **Verwaltung › Datenablage** fest ([Seite 1](01-einrichten.md)).
- **Spalten fehlen beim Import.** Die Datei braucht die Spalten Langname (oder Nachname), Vorname und Klasse. Aus Untis passt der Bericht „Schüler\*innen im Unterricht“.
- **Zeilen werden übersprungen.** Die Hinweise unter „Hinweise zur Datei“ nennen die Zeile und den Grund, z. B. ein Datum nicht im Format TT.MM.JJJJ.

---

[← 1 Einrichten](01-einrichten.md) · [Startseite](README.md) · [Weiter: 3 Fächer, Gewichtung und Notenschlüssel →](03-faecher-gewichtung-notenschluessel.md)
