# 10 Ergebnisse aus einer Datei, Abhaklisten und Nachschreiben

Drei Hilfen für den Schulalltag: Ergebnisse einer Leistung aus einer Tabelle übernehmen, abhaken, wer etwas abgegeben oder bezahlt hat, und die Liste derer, die noch nachschreiben müssen (im Druckdialog der Noten).

## Ergebnisse aus einer Datei übernehmen

Hast du die Ergebnisse einer Leistung schon in einer Tabelle (zum Beispiel aus einem Online-Test oder einer Auswertung), musst du sie nicht abtippen.

1. Öffne wie gewohnt **Leistung hinzufügen** und lege die Leistung an (Seite 5). Es erscheint die Liste der Klasse zum Eintragen.
2. Klicke oben auf **Aus CSV füllen**.
3. Wähle die CSV-Datei. Excel und LibreOffice speichern sie unter *Speichern unter › CSV*. Trennzeichen (Semikolon, Komma, Tabulator) und Zeichensatz erkennt Classbinder selbst.
4. Prüfe oben, welche Spalte die Person nennt (Kürzel oder Name) und welche das Ergebnis. Classbinder rät beides (hat die Datei eine Kürzel- und eine Namensspalte, wählt es das Kürzel vor); du kannst es ändern.

   ![Dialog „Aus CSV füllen“ mit der gewählten Datei, den beiden Spalten, der Zusammenfassung und den nicht zugeordneten Zeilen](bilder/results-import.png)

5. Lies die Zusammenfassung („18 von 24 übernommen, 3 nicht zugeordnet, 2 ungültig, 1 leer, 2 fehlen in der Datei“; die Zahlen der Personen ergeben zusammen die Klasse) und kläre, was markiert ist. Dann klickst du auf **Tabelle füllen**. Ungültige, leere und fehlende Zeilen und die, die du weglässt, bleiben einfach leer und blockieren das Füllen nicht.

   ![Unterer Teil des Dialogs: nicht übernommene Werte, Abweichungen von der Tabelle mit „Übernehmen“, fehlende Personen und der Knopf „Tabelle füllen“](bilder/results-import-conflicts.png)

6. Die Werte stehen jetzt in der Eingabe, **noch nicht gespeichert**. Sieh sie dir an und speichere wie gewohnt.

   ![Gefüllte Eingabeliste, darunter die Meldung „17 Ergebnisse in die Tabelle eingetragen“](bilder/results-import-fill.png)

Wichtig zu wissen:

- Die Werte gelten **in der Einheit, die du für die Leistung gewählt hast** (Punkte, Prozent oder Note). Der Dialog zeigt sie in einer Zeile an. Classbinder rechnet nichts um. Ein Prozentzeichen hinter einer Zahl wird ignoriert; ein Dezimalpunkt gilt wie ein Komma.
- **Das Kürzel ist der empfohlene Weg:** Es ist eindeutig und datensparsam, die Datei muss dann keine Namen enthalten. Ein Kürzel genügt immer. Ein Name muss genau eine Person der Klasse treffen. Passt er auf keine oder auf mehrere, steht die Zeile unter „Nicht zugeordnet“; dort wählst du die Person selbst (die Auswahl ist wie die Tabelle sortiert; haben zwei Personen denselben Namen, steht das Kürzel dahinter) oder lässt die Zeile weg.
- **Ein „E“ im Ergebnisfeld bedeutet entschuldigt.** Ein leeres Feld bleibt leer.
- **Vorhandene Eingaben werden nie stillschweigend überschrieben.** Weicht ein Wert in der Datei von dem schon Eingetragenen ab, steht er unter „Weichen von der Tabelle ab“, und du übernimmst ihn einzeln oder alle zusammen.
- Werte, die über der Höchstpunktzahl liegen oder in der Einheit nicht möglich sind, werden aufgeführt und nicht übernommen.
- Sind Namen ausgeblendet, zeigt der Dialog statt der Namen aus der Datei nur „Zeile 4“ usw.

## Abhaklisten

Eine **Liste** hakt für eine Klasse ab, wer etwas erledigt hat: Zettel abgegeben, Geld für den Ausflug bezahlt, Buch mitgebracht. Du findest sie im Reiter **Listen** (Noten · Notizen · Listen · Verwaltung). Oben wählst du eine **Klasse** oder **Alle Klassen**. Eine Liste hängt nur an ihrer Klasse, nicht an einem Halbjahr oder Schuljahr; ein Datum schreibst du am besten in den Namen.

![Reiter „Listen“: vier Listen, eine davon überfällig, darunter das Archiv; jede Zeile hat Symbole zum Kopieren, Exportieren, Archivieren und Löschen](bilder/lists-overview.png)

### Eine Liste anlegen

1. Wähle im Reiter **Listen** die Klasse und klicke in der Gruppe **Listen** auf **Neue Liste**. Bei **Alle Klassen** fragt Classbinder zuerst nach der Klasse. Solange es keine Liste gibt, steht dort ein Hinweis.
2. Gib der Liste einen **Namen**, zum Beispiel „Ausflug Berlin“.
3. Lege die **Spalten** an: Jede Spalte ist etwas, das für jede Person abgehakt wird („Zettel abgegeben“, „Geld bezahlt“). Mit **Spalte hinzufügen** kommen weitere dazu, mit dem ✕ geht eine weg. Bei einer Geldspalte trägst du den **Betrag je Person** ein, zum Beispiel 15 oder 12,50. Ein Betrag ist freiwillig.
4. Optional: **Fällig am** (siehe unten).
5. Mit dem Schalter **Bemerkungen** bekommt jede Person ein Textfeld. Er ist zunächst aus; ausschalten blendet die Spalte nur aus, der Text bleibt gespeichert.
6. Unter **Personen** steht die ganze Klasse. Nimm heraus, wer nicht dabei ist.

![Dialog „Neue Liste“ mit Name, Fälligkeit, Spalten, Bemerkungen und den Personen zum Anhaken](bilder/list-form.png)

Wer später in die Klasse kommt, steht automatisch auf der Liste und gilt als offen. Wer die Klasse verlässt, zählt nicht mehr als offen; steht für ihn schon etwas in der Liste, bleibt er sichtbar, als „ausgetreten“ gekennzeichnet.

### Abhaken

![Eine geöffnete Liste mit Kreisen vor den Namen, zwei Spalten zum Abhaken und den Symbolen in der Kopfleiste](bilder/list-page.png)

Ein Klick auf ein Kästchen speichert sofort. Unter **Rückgängig** nimmst du den letzten Haken zurück. Die Tabelle lässt sich auch mit der Tastatur bedienen: mit Tab von Kästchen zu Kästchen, mit der Leertaste abhaken. Vor jedem Namen steht ein Kreis. Ein Klick darauf hakt alle Spalten der Person ab; sind schon alle abgehakt, nimmt er alle Haken wieder weg (ein Schritt unter **Rückgängig**). Ist eine Zeile vollständig abgehakt, ist der Kreis grün mit Haken und die Zeile abgesetzt. Mit dem Papierkorb am Zeilenende nimmst du eine Person aus der Liste (mit **Rückgängig** zurück); ihre Haken bleiben gespeichert, und über **Bearbeiten** kommt sie wieder auf die Liste. Ist **Bemerkungen** eingeschaltet, steht rechts ein Textfeld je Person.

Mit **Alle / Nur offene** oben rechts blendest du ab, wer schon fertig ist. Die letzte Zeile der Tabelle zeigt unter jeder Spalte, wie weit sie ist: „22 von 24“. Hat eine Spalte einen Betrag, steht darunter, wie viel schon da ist: „270 € von 360 €“. Die Summen gelten immer für die ganze Liste, auch bei **Nur offene**. Mit **‹ Listen** oben links oder der Escape-Taste kommst du zurück; ein Schließen-Knopf ist nicht nötig, weil jeder Haken sofort gespeichert wird.

### Fälligkeit

Im Dialog kannst du ein Datum bei **Fällig am** eintragen, einen Tag ohne Uhrzeit. In der Übersicht steht dann „fällig Fr., 15.01.“ oder „heute fällig“. Ist der Tag vorbei und noch etwas offen, steht die Liste als **überfällig** da: mit Warnsymbol und dem Text „überfällig seit 3 Tagen“ (nicht nur in Farbe). Eine fertige oder archivierte Liste ist nie überfällig. Die Übersicht sortiert überfällige Listen nach oben, dann nach Fälligkeit, dann Listen ohne Datum, fertige zuletzt. Ist in einer Klasse, die noch in Gebrauch ist, mindestens eine Liste überfällig, trägt der Reiter **Listen** ein kleines Warnsymbol. Es gibt keine Benachrichtigungen und keine Pop-ups. Als „heute“ gilt das Datum deines Geräts.

### Wichtig bei Geld

Eine Liste mit Beträgen ist eine **Strichliste, keine Kasse**: Classbinder zählt mit, wer gezahlt hat, und rechnet es zusammen. Es kennt keine Teilzahlungen, kein Zahlungsdatum und keine Quittungen, und es ersetzt keine Kassenführung. **Kläre vorher mit deiner Schule, ob du Geld auf diese Weise führen darfst.**

### Bearbeiten, archivieren, löschen, drucken

- **Bearbeiten:** Name, Spalten, Bemerkungen und Personen ändern. Entfernst du eine Spalte, in der schon Haken stehen, fragt Classbinder vorher; die Haken gehen mit der Spalte verloren.
Die Knöpfe oben rechts tragen nur ein Symbol; der Name erscheint beim Darüberfahren.

- **Kopieren:** Das Symbol mit den zwei Blättern („Kopieren (ohne Einträge)“) steht in der Zeile der Übersicht (vor Exportieren, Archivieren und Papierkorb, wie bei den Notenschlüsseln); in der geöffneten Liste gibt es sie nicht. Es öffnet den Dialog „Liste kopieren“, gefüllt mit Name, Spalten samt Beträgen und der Einstellung zu den Bemerkungen; auch bei archivierten Listen. Du kannst die **Klasse** wählen (nicht archivierte Klassen, vorgewählt ist die der Vorlage; die Personen kommen aus der gewählten Klasse), das **Fälligkeitsdatum** bleibt leer, und alles lässt sich vor dem Anlegen ändern. Erst **Anlegen** speichert, danach öffnet sich die neue Liste; **Abbrechen** legt nichts an. Die Kopie ist eine eigene Liste ohne Haken, Bemerkungstexte und Archivstatus; die Vorlage bleibt unverändert. So brauchst du eine wiederkehrende Liste („Ausflug“) nicht jedes Mal neu aufzubauen.

  ![Dialog „Liste kopieren“ mit Name, Klasse, Fälligkeit und den Spalten der Vorlage](bilder/list-copy.png)

- **Archivieren:** Das Symbol mit der Kiste steht in der Zeile der Übersicht. Die Liste wandert aus der Gruppe **Listen** in die Gruppe **Archiv** darunter (sie erscheint nur, wenn etwas archiviert ist). Dort holt das Symbol „Wieder aktivieren“ sie zurück.
- **Löschen:** nach einer Rückfrage; **Rückgängig** holt die Liste zurück. Den Papierkorb gibt es auch schon in der Zeile der Übersicht.
- **Als CSV exportieren:** das Symbol mit dem Pfeil nach unten, in der Zeile der Übersicht und oben in der geöffneten Liste, öffnet einen Dialog, danach fragt das System nach dem Speicherort. Die Datei ist für Excel gedacht (Semikolon, UTF-8). Du wählst:
  - **Personen:** Name und Kürzel (zwei Spalten), nur Name oder nur Kürzel. Namen gibt es nur, wenn die Schlüsseldatei geladen und die Namen eingeblendet sind; sonst bleibt „Nur Kürzel“.
  - **Spalten:** je Spalte der Liste ein Haken (alle sind angehakt), dazu **Bemerkung**, wenn die Liste Bemerkungen hat. In der Datei steht je Spalte „ja“ oder „nein“; hat eine Spalte einen Betrag, kommt der gezahlte Betrag als eigene Zahlenspalte dazu. Ohne Spalten bleibt eine reine Namensliste.
  - **Zeilen:** **Alle**, **Nur offene** oder **Nur erledigte**. Offen ist, wer noch in der Klasse ist und bei mindestens einer der **gewählten** Spalten keinen Haken hat (wer die Klasse verlassen hat, gilt nie als offen, wie in der Liste selbst).
  Der Dateiname wird mit dem heutigen Datum vorgeschlagen („Ausflug Berlin 2026-12-26.csv“), damit eine ältere Datei nicht versehentlich überschrieben wird. Eine Zeile im Dialog sagt, wie viel in der Datei steht („18 Personen, 4 Spalten“). Gäbe es keine Zeile, ist **Exportieren** ausgeblendet. Personen und Zeilen merkt sich Classbinder für das nächste Mal, die Spalten nicht. Felder, die wie eine Formel beginnen (`=`, `+`, `-`, `@`), werden mit einem Apostroph geschützt.

  ![Dialog „Als CSV exportieren“ mit Personen, Spalten, Zeilen und der Zusammenfassung](bilder/list-csv.png)

- **Drucken / PDF:** wie die übrigen Ausdrucke. Du wählst, was gedruckt wird: die Liste **mit Haken** (voreingestellt, mit den Summen unter den Spalten), eine **leere** Liste zum Abhaken von Hand oder **nur die offenen** Personen, mit Namen oder nur mit Kürzeln. **Bemerkungen** lassen sich nur drucken, wenn sie in der Liste eingeschaltet sind, und dann nur auf Wunsch. Das Blatt ist A4 und schwarz-weiß; bis zu 30 Personen passen auf eine Seite, bei längeren Listen steht der Kopf auf jeder Seite.

  ![Gedruckte Liste „Mit Haken“ mit den Summen unter den Spalten](bilder/list-print.png)


Die Listen enthalten **nur Kürzel, nie Namen**; ein Bemerkungstext steht so in der Datei, wie du ihn schreibst, schreibe dort also keine Namen hinein. Sie liegen im Ordner `lists` der Datenablage, werden mit gesichert und mit dem Backup zurückgeholt. Ist ein Name ausgeblendet, siehst du auch in der Liste nur das Kürzel.

## Nachschreiben

Die Nachschreibliste gehört zu den Noten: Du findest sie im Druckdialog der Notenansicht (**Drucken / PDF**) unter **Nachschreibliste**. Du pflegst nichts: Die Liste entsteht aus deinen Eingaben. Aufgeführt ist, wer bei einer **schriftlichen Leistung oder Teilleistung** als **entschuldigt** eingetragen ist und dafür noch kein Ergebnis hat, in Halbjahren, die nicht abgeschlossen sind, und nur solange die Person noch in der Klasse ist. Die Mitarbeit zählt nicht.

![Druckdialog der Notenansicht mit Nachschreibliste: zwei Personen mit Haken, die Klasse ist gewählt](bilder/makeup-print.png)

- **Für:** die Klasse des geöffneten Fachs (mit allen ihren Fächern, Standard) oder **Alle Klassen**.
- **Wer auf das Blatt kommt:** Im Dialog steht jede offene Person in einer Zeile mit Name, Klasse, Fach, Leistung (so wie in der Spaltenüberschrift, zum Beispiel „SL 1“) und Datum, alle angehakt. Wer nicht auf diesen Ausdruck soll, wählst du ab. Die Auswahl wird **nicht** gespeichert; beim nächsten Öffnen sind wieder alle angehakt.
- **Auf dem Blatt:** wie bei den anderen Ausdrucken mit Namen oder nur mit Kürzeln.
- Ist niemand offen, sagt der Dialog es, und **Drucken** und **Als PDF speichern** sind ausgeblendet.

Eingetragen wird das Nachgeschriebene wie immer in der Notentabelle (Kapitel 5). Sobald für die Leistung ein Ergebnis dasteht, fällt die Person vom Blatt. Auf die Note hat die Liste keinen Einfluss.

---

[← 9 Häufige Fragen](09-fragen-datenschutz-geraete.md) · [Startseite](README.md) · [Weiter: 11 Gruppen bilden →](11-gruppen.md)
