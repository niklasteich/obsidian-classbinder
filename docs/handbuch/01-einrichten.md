# 1 Einrichten

[← Startseite](README.md)

Auf dieser Seite installierst du Classbinder in Obsidian, legst den Ordner für deine Noten an und erfährst, wo die Namen deiner Schülerinnen und Schüler stehen. Das machst du einmal, am besten am Computer. Rechne mit etwa zehn Minuten.

Du brauchst:

- [Obsidian](https://obsidian.md/download) (kostenlos herunterladen) auf deinem Computer (Windows, Mac oder Linux) und einen Vault, also einen Ordner, den Obsidian geöffnet hat.
- Nur für die Installation von Hand: die drei Dateien des Plugins aus dem [neuesten Release](https://github.com/niklasteich/obsidian-classbinder/releases/latest): `main.js`, `manifest.json` und `styles.css`.

## Plugin installieren

**Über den Katalog (empfohlen):**

1. Öffne in Obsidian die **Einstellungen** (Zahnrad unten links) und dort **Externe Erweiterungen**.
2. Ist der **Eingeschränkte Modus** eingeschaltet, schalte ihn aus. Sonst lädt Obsidian keine Erweiterungen, die nicht von Obsidian selbst stammen.
3. Klicke auf **Durchsuchen** und suche nach **Classbinder**.
4. Klicke auf **Installieren** und danach auf **Aktivieren**.

**Alternativ von Hand:**

1. Lade die drei Dateien aus dem Release herunter (unter „Assets“ jeweils anklicken).
2. Öffne in den **Einstellungen** den Bereich **Externe Erweiterungen** und schalte den **Eingeschränkten Modus** aus, falls er an ist.
3. Klicke neben **Installierte Erweiterungen** auf das Ordner-Symbol. Es öffnet den Ordner, in dem Obsidian die Erweiterungen sucht.
4. Lege dort einen Ordner mit dem Namen `classbinder` an und kopiere die drei Dateien hinein.
5. Klicke in Obsidian neben **Installierte Erweiterungen** auf das Symbol zum Neuladen. In der Liste erscheint **Classbinder**.
6. Schalte **Classbinder** mit dem Schalter rechts ein.

## Classbinder öffnen

Zeigt Obsidian links eine schmale Leiste, findest du dort ein Symbol mit Doktorhut: **Classbinder öffnen**. In neuen Vaults und am Handy ist diese Leiste oft ausgeblendet. Dann gibt es zwei Wege, die immer gehen:

- **Einstellungen:** Öffne in Obsidian die **Einstellungen** und dort ganz unten **Classbinder**. Oben steht **Classbinder öffnen**.
- **Befehlspalette:** Öffne sie mit Strg+P (Mac: Cmd+P), am Handy, indem du auf der Seite nach unten ziehst, und wähle **Classbinder: Öffnen**.

![Einstellungen von Obsidian, Seite „Classbinder“ mit dem Knopf „Classbinder öffnen“](bilder/open-settings.png)

## Datenablage anlegen

Die Datenablage ist ein Ordner in deinem Vault, in dem Classbinder alle Noten speichert. Er heißt zunächst `Classbinder/Daten`: ein Ordner „Classbinder“ im Vault, darin „Daten“. Daneben legt Classbinder später den Ordner „Ausdrucke“ für deine PDFs an, ebenfalls in „Classbinder“. Die Schlüsseldatei mit den Namen liegt bewusst nicht in der Datenablage, sondern daneben (siehe unten).

1. Öffne Classbinder (siehe oben). Der Reiter **Noten** öffnet sich und meldet „Noch keine Datenablage“.
2. Klicke auf **Datenablage anlegen**.

![Reiter „Noten“ beim ersten Start mit den Knöpfen „Datenablage anlegen“ und „Anderen Ordner wählen“](bilder/setup.png)

Danach öffnet sich die **Verwaltung** bei **Fächern**, weil zuerst Fächer fehlen. Notenschlüssel und Gewichtungen sind schon eingestellt und unter **Noten** änderbar. Classbinder führt dich ab hier weiter: Nach dem ersten Fach (Seite 3) bietet es an, die erste Klasse anzulegen (nächstes Kapitel), danach ihre Schülerinnen und Schüler, und zum Schluss führt ein Knopf zu den Noten. Wer zuerst eine Klasse anlegen möchte, darf das.

![Verwaltung direkt nach dem Anlegen: noch keine Fächer und Klassen, unten die Meldung zur angelegten Datenablage](bilder/created.png)

Möchtest du einen anderen Ordner, klicke statt auf „Datenablage anlegen“ auf **Anderen Ordner wählen**. Das öffnet die Verwaltung unter **Datenablage**; trage dort bei **Ordner der Datenablage** den Ordner ein oder wähle ihn mit **Auswählen …**.

## Wo die Namen stehen: die Schlüsseldatei

In den Noten stehen keine Namen, sondern nur Kürzel wie `KX482`. Die Namen stehen in einer eigenen Datei, der **Schlüsseldatei**. So kannst du die Noten zeigen oder sichern, ohne dass Namen daran hängen. Classbinder legt sie zusammen mit der Datenablage von selbst an, unter `Classbinder/Schluessel/Namen.csv`. Du musst dafür nichts tun.

**So legst du die Schlüsseldatei an einen anderen Ort:**

1. Verschiebe die Datei `Namen.csv` selbst an den neuen Ort, im Explorer (Windows) oder Finder (Mac). Classbinder verschiebt sie nicht.
2. Öffne in Classbinder oben rechts die **Verwaltung** und links **Datenablage**.
3. Klicke bei **Schlüsseldatei** auf **Auswählen …** und wähle die Datei am neuen Ort. Du kannst den Ort auch in das Feld schreiben; beim Tippen schlägt Classbinder Ordner und Dateien deines Vaults vor.

Danach stehen die Namen wieder da, und neue Personen landen in dieser Datei. Hast du schon eine Schlüsseldatei aus einem anderen Vault, reichen die Schritte 2 und 3.

**Zurück zum üblichen Ort:** Verschiebe die Datei wieder nach `Classbinder/Schluessel/Namen.csv` und leere das Feld mit dem × daneben. Liegt dort eine Schlüsseldatei, nimmt Classbinder sie von selbst.

![Verwaltung › Datenablage: Ordner der Datenablage, Schlüsseldatei und Ordner für Notizen mit dem Knopf „Auswählen …“](bilder/settings.png)

Unter dem Feld meldet Classbinder, wie viele Namen es in der Datei gefunden hat. Die Eingabe wird gespeichert, sobald du das Feld verlässt oder die Eingabetaste drückst.

**Hinweis zum Datenschutz:** Wird dein Vault synchronisiert, wandern die Namen mit. Möchtest du das nicht, lege die Schlüsseldatei am Computer außerhalb des Vaults ab, etwa in einem verschlüsselten Ordner. Dann siehst du die Namen aber nur am Computer; auf Tablet und Smartphone stehen dort Kürzel.

## Was du danach siehst

Die Datenablage und die Schlüsseldatei sind angelegt. Als Nächstes legst du deine Fächer an, danach die erste Klasse.

## Stolperstellen

- **„Classbinder“ fehlt in der Liste der Erweiterungen.** Prüfe, ob der Ordner genau `classbinder` heißt und die drei Dateien direkt darin liegen, nicht in einem weiteren Unterordner. Danach erneut neu laden.
- **Geändert, aber es steht noch das Alte da.** Hast du Dateien der Datenablage außerhalb von Classbinder geändert, lies sie unter **Verwaltung › Datenablage › Aktualisieren** mit **Neu laden** ein.
- **Der Ordner `.obsidian` ist nicht zu sehen.** Er ist versteckt. Öffne ihn über das Ordner-Symbol in den Einstellungen (Schritt 4), dann musst du ihn nicht suchen.
- **Nach einer Aktualisierung des Plugins.** Ersetze die drei Dateien im Ordner `classbinder` und starte Obsidian neu. Deine Noten liegen in der Datenablage und bleiben erhalten.
- **Die Schlüsseldatei ist nicht in den Sicherungen.** Classbinder sichert jeden Tag die Noten, aber nie die Namen. Sichere die Schlüsseldatei selbst, zum Beispiel mit der Sicherung deines Computers.
- **„Die Schlüsseldatei … ist auf diesem Gerät nicht zu finden.“** Warte, bis dein Vault abgeglichen ist, oder prüfe den Ort. Solange die Datei fehlt, legt Classbinder keine neue an, damit keine Namen verloren gehen.
- **„Nur 3 von 24 Kürzeln haben hier einen Namen.“** Die gewählte Schlüsseldatei gehört vermutlich zu einer anderen Datenablage. Wähle die richtige Datei.

---

[← Startseite](README.md) · [Weiter: 2 Klassen und Schülerinnen und Schüler anlegen →](02-klassen-und-schueler.md)
