# 9 Häufige Fragen, Datenschutz, mehrere Geräte

## Datenschutz in Kürze

- **Alles bleibt bei dir.** Classbinder speichert nur in deinem Vault. Es hat keinen Server, schickt keine Daten weg und zählt nichts mit.
- **Noten ohne Namen.** In den Notendaten steht je Person nur ein zufälliges Kürzel wie „GV390“. Die Namen stehen allein in der Schlüsseldatei.
- **Namen ausblenden.** Vor dem Beamer blendet das durchgestrichene Auge in der Notentabelle alle Namen aus.
- **Freitexte.** Bemerkungen, Gespräche und Notizen enthalten nur dann Namen, wenn du sie hineinschreibst. Schreibe dort keine Namen anderer Personen und keine Gesundheitsangaben.
- **Gruppen.** Konstellationsregeln („Nicht zusammen“) sind sensible Angaben. Gespeichert werden nur Kürzel, nie ein Grund, und die Klasse bekommt sie nie zu sehen ([Seite 11](11-gruppen.md#konstellationsregeln)).
- **Gespräche.** Sie stehen unter dem Kürzel in der Datenablage und kommen in keinen Ausdruck oder Export ([Seite 7](07-gespraech-auswertung-pdf.md#gespräche-festhalten)).
- **Löschen.** Eine Person lässt sich mit allen Daten endgültig löschen; was dabei bestehen bleibt, steht auf [Seite 2](02-klassen-und-schueler.md#eine-person-löschen).
- **Import.** Aus einer Untis-Liste übernimmt Classbinder nur Name, Klasse, Eintritt, Austritt und E-Mail. Die Datei selbst wird nicht gespeichert.

Bevor du echte Noten einträgst, kläre mit deiner Schule, ob und wo du Notendaten mit eigener Software führen darfst. Mehr dazu steht in [Datenschutz](../datenschutz.md).

## Mehrere Geräte

Classbinder läuft am Computer, auf dem Tablet und auf dem Handy. Was überall geht und was nur am Computer:

| Funktion | Computer | Tablet und Handy |
|---|---|---|
| Notentabelle, Stunde benoten, Leistungen, Auswertung, Verwaltung, Notenansicht, Gespräche | ✓ | ✓ |
| Gruppen bilden, Glücksrad, Gruppen anzeigen | ✓ | ✓ |
| Notenansicht in eigenem Fenster | ✓ | – |
| Import aus CSV | ✓ | ✓ |
| Namen aus einer Schlüsseldatei **im** Vault | ✓ | ✓ |
| Schlüsseldatei **außerhalb** des Vaults | ✓ | – (nur Kürzel) |
| Drucken und PDF (Benotung, Mitarbeitsliste, Listen, Gruppen) | ✓ | – |
| Notenschlüssel als Datei importieren und exportieren | ✓ | – |

So klappt es mit mehreren Geräten:

- **Schlüsseldatei im Vault lassen,** wenn du auf Tablet oder Handy Namen sehen willst. Dann werden die Namen mit dem Vault abgeglichen. Liegt sie außerhalb, zeigt das mobile Gerät nur Kürzel.
- **Nicht gleichzeitig dasselbe Fach bearbeiten.** Die Daten werden so abgeglichen, wie dein Vault abgeglichen wird, z. B. über Obsidian Sync oder einen Cloud-Ordner. Trägst du auf zwei Geräten gleichzeitig Noten im selben Fach ein, kann eine Konfliktkopie entstehen, die nicht von selbst zusammengeführt wird.
- **Erst abgleichen lassen, dann weiterarbeiten,** wenn du das Gerät wechselst. Hat ein anderes Gerät eine Datei inzwischen geändert, speichert Classbinder nicht darüber, sondern meldet „Nichts gespeichert …“, lädt neu und du gibst die letzte Eingabe noch einmal ein.
- **Abwesenheiten beim Gruppenbilden** merkt sich nur das Gerät, auf dem du sie einträgst.
- **Abgeschlossene Halbjahre** gelten je Gerät, wenn die Plugin-Einstellungen nicht mit abgeglichen werden (Seite 8).

## Häufige Fragen

**Wo öffne ich Classbinder am Handy?**
In Obsidians **Einstellungen** unter **Classbinder** mit **Classbinder öffnen** oder über die Befehlspalette (Seite 1).

**Wie lege ich die Schlüsseldatei an einen anderen Ort?**
Verschiebe zuerst die Datei selbst und wähle sie danach unter **Verwaltung › Datenablage** aus ([Seite 1](01-einrichten.md#wo-die-namen-stehen-die-schlüsseldatei)).

**Kann ich Classbinder ohne Namen nutzen?**
Ja. Ohne Schlüsseldatei stehen überall nur die Kürzel.

**Ich habe aus Versehen eine Note geändert. Wie hole ich sie zurück?**
Nach jeder Änderung steht unten eine Meldung mit **Rückgängig**. In der Stundenansicht geht auch Strg+Z (Mac: Cmd+Z). Für größere Rückgriffe gibt es die [Sicherungen](08-halbjahr-vornoten-sicherungen.md#sicherungen).

**Warum zählt eine fehlende Arbeit nicht als 6?**
Leere Felder und „entschuldigt“ bleiben bewusst außen vor. Eine 6 trägst du ausdrücklich ein.

**Warum weicht meine Handrechnung in der zweiten Nachkommastelle ab?**
Classbinder rechnet mit exakten Brüchen und rundet erst bei der Anzeige. Wer mit gerundeten Zwischenwerten rechnet, kommt manchmal knapp daneben. Den genauen Weg zeigt [Seite 6](06-so-entsteht-die-note.md).

**Muss ich der berechneten Note folgen?**
Nein. Die Endnote ist ein Vorschlag. Du kannst sie jederzeit selbst festlegen; der Vorschlag bleibt sichtbar.

**Kann ich die Bereiche anders nennen, z. B. „Präsentation“ statt „Teilleistung 1“?**
Ja, unter **Verwaltung › Noten › Gewichtung** für alle Fächer oder in der Klasse für ein einzelnes Fach (Seite 3). Die Noten bleiben erhalten.

**Wo liegen meine Daten?**
Im Ordner der Datenablage in deinem Vault, standardmäßig „Classbinder/Daten“. Es sind einfache Textdateien; du brauchst sie nicht zu öffnen.

**Ich habe einen Fehler gefunden oder eine Idee.**
Melde beides gern als [Issue auf GitHub](https://github.com/niklasteich/obsidian-classbinder/issues/new/choose). Bitte nie echte Namen oder Noten in Meldungen oder Bildschirmfotos.

---

[← 8 Halbjahr abschließen](08-halbjahr-vornoten-sicherungen.md) · [Startseite](README.md) · [Weiter: 10 Ergebnisse, Listen, Nachschreiben →](10-ergebnisse-listen-nachschreiben.md)
