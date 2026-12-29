# Aufbau des Codes

Drei Schichten; Abhängigkeiten zeigen nur nach innen.

| Schicht | Ordner | Aufgabe |
|---|---|---|
| Kern | `src/core` | Reine Funktionen: exaktes Rechnen (`math`), Datenformen (`schemas`), Notenbildung (`grading`), Kurse (`course`), Auswertungen (`report`), Umstellung der Datenform (`migrate`), alle Texte (`messages.ts`, `messages-en.ts`). Kein Obsidian, kein Dateizugriff. |
| CLI | `cli` | Liest und schreibt Dateien, nutzt nur `src/core/index.ts`. Dient der Gegenrechnung mit der Python-Referenz. |
| Plugin | `plugin/src` | Obsidian: Dateizugriff, Ansichten, Dialoge, Einstellungen, Sicherung, Export. Entscheidungen und Rechnungen stehen in einfachen Modulen neben den Ansichten und werden ohne Obsidian getestet. |

Im Kern gilt `report` → `course` → `grading` → `schemas` / `math`, nie umgekehrt. Noten und Prozent teilen sich einen Weg (`grading/calculate-student.ts`); der Unterschied ist eine kleine Strategie (`grading/way.ts`).

## Die Ansichten

Die Ansichtsklassen halten nur den Zustand und schalten zwischen den Modi um. Was zeichnet oder entscheidet, ist eine Funktion in einem eigenen Modul, die die Ansicht als ersten Parameter bekommt.

| Modul | Zeichnet / entscheidet |
|---|---|
| `view.ts` | Gerüst der Notenansicht: Zustand, Laden, Speichern mit Rückgängig, Modi, Tastatur |
| `view-table.ts`, `view-details.ts` | Die Notentabelle und ihre Leistungsspalten |
| `view-panel.ts` | Das Seitenfeld einer Person: Note, Hinweise, Bemerkungen, Herleitung |
| `view-lesson.ts`, `view-assessment.ts` | Die beiden Eingabemodi |
| `view-toolbar.ts`, `view-widgets.ts`, `view-stats.ts` | Werkzeugleiste, gemeinsame Knöpfe und Auswahlen, Auswertung |
| `view-start.ts`, `view-notes.ts`, `view-print.ts` | Erster Start und Einrichtung, Tab Notizen, Drucken |
| `lists-view.ts` und `list*.ts` | Tab Listen |
| `groups-view.ts`, `groups-page.ts`, `groups-cards.ts`, `groups-rules-view.ts`, `groups-wheel-modal.ts` | Tab Gruppen: Übersicht, eine Einteilung, ihre Karten, Regeln je Klasse, Glücksrad |
| `groups.ts`, `jigsaw.ts`, `jigsaw-plan.ts`, `jigsaw-fit.ts`, `group-rules.ts`, `group-rules-check.ts`, `group-mix.ts`, `group-wheel.ts` | Gruppen ohne Obsidian: Änderungen, Experten- und Stammgruppen, ihre Zahl und Größe, Anpassen an die Anwesenden, Regeln und ihre Kosten, doppelte und widersprüchliche Einträge, Verteilen und Mischen, Reihenfolge am Glücksrad |
| `talk-page.ts`, `talk-form.ts`, `talk-history.ts`, `talk-fold.ts`, `talk-actions.ts`, `talk-state.ts`, `notes-talks.ts` | Gespräche: die Seite, das Formular, die Historie, der Knopf zum Aufklappen, Speichern und Verlassen, Entwürfe, Spalte und Symbol im Tab Notizen |
| `talks.ts`, `talk-draft.ts`, `talk-grades.ts`, `talks-store.ts` | Gespräche ohne Obsidian: Schema und Reihenfolge, Entwurf, Notenstand und Bemerkungen dazu, Lesen und Schreiben |
| `text-list.ts`, `text-list-store.ts`, `remark-snippets.ts`, `view-remark.ts` | Pflegbare Textlisten (Textbausteine, Themen, Rollen) und das Bemerkungsfeld mit Bausteinen |
| `admin-view.ts` und `admin-*.ts` | Verwaltung: Bereiche Noten (Schlüssel, Gewichte), Fächer, Klassen, Gruppen, Gespräche, Druck, Datenablage, Sicherung; `admin-areas.ts` kennt Reihenfolge und Startseite |

Regeln: eine Datei bleibt unter etwa 400 Zeilen, eine Funktion unter etwa 40 (Ausnahmen werden vor jedem Release begründet); keine zirkulären Importe; neue Logik beginnt als einfaches Modul mit Test und wird danach an die Ansicht angeschlossen.

## Schreiben

Jede Änderung läuft über `view.write` (Rückgängig, Prüfung, dass sich keine Datei zwischenzeitlich geändert hat, Zurücksetzen bereits geschriebener Dateien, wenn ein Schreibzugriff fehlschlägt). Umstellung, Sicherung und Wiederherstellung haben eigene Tests, auch mit Abbruch an jedem einzelnen Schreibzugriff.
