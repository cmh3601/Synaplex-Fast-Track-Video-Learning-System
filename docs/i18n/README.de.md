<h1 align="center">Synaplex 知萃</h1>

<p align="center"><strong>Videos lesen. Den richtigen Satz finden. Das Wichtige behalten.</strong></p>

https://github.com/user-attachments/assets/4384968d-5c6c-4681-9ff7-2bde6ae4409a

<p align="center">
  <a href="../../README.md">English</a> |
  <a href="README.zh-TW.md">繁體中文</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <b>Deutsch</b>
</p>

![Arbeitsbereich von Synaplex mit Video, Stimmachse und zweisprachigem Transkript](../images/workbench.png)

Lange Vorträge lassen sich schwer überfliegen und noch schwerer durchsuchen. Synaplex ist ein persönlicher Lernarbeitsplatz, der sie in Text verwandelt, den man lesen, durchsuchen und befragen kann. Jeder Satz ist mit seiner Stelle im Video verknüpft. Es läuft auf dem eigenen Rechner, nutzt den eigenen Gemini-API-Schlüssel und kommt ohne Konten aus. Das Programm selbst verwendet keine Fremdpakete.

> **Vorabversion.** Entwickelt unter macOS, mit Apps für Mac und Windows. Oberfläche, Übersichten und Antworten gibt es auf **Englisch und traditionellem Chinesisch**; umschalten lässt sich jederzeit in der oberen Leiste, in den Einstellungen oder im Menü der App. Transkripte behalten die Originalsprache, Untertitel lassen sich in traditionelles Chinesisch, Englisch, Japanisch oder Koreanisch übersetzen.

## Funktionen

| | |
|---|---|
| **Lesen statt ansehen** | Die Leseansicht fügt das Transkript zu Kapiteln und Absätzen zusammen, mit den eigenen Notizen an der richtigen Stelle. Als PDF speicherbar. |
| **Den Aufbau erkennen** | Zusammenfassung, Kapitel, Kernpunkte und Begriffe, jeweils mit anklickbarer Zeitangabe und auf der Stimmachse markiert. |
| **Alles durchsuchen** | Transkripte, Übersetzungen, Notizen und Kernpunkte zugleich durchsuchen. Mehrere Wörter dürfen in benachbarten Sätzen stehen. |
| **Fragen mit Beleg** | Fragen zu einem Video stellen und Antworten mit Zeitangaben erhalten. Bei Bedarf das aktuelle Bild anhängen. |
| **Satz für Satz lernen** | Einen Satz wiederholen, den Bereich erweitern, zeilenweise springen und das Tempo ändern, alles per Tastatur. |
| **Text korrigieren** | Beim Hören korrigieren, Namen überall ersetzen, Zeilen verbinden oder löschen und rückgängig machen. |
| **Eigenes Material nutzen** | Lokale Dateien, öffentliche YouTube-Videos, geteilte Google-Drive-Dateien, direkte Links sowie SRT- und VTT-Untertitel. |

## Bildschirmfotos

Die gezeigten Videos, Transkripte und Antworten sind Beispiele, die für dieses Projekt erstellt wurden. Die Bilder zeigen die englische Oberfläche.

| Bibliothek | Leseansicht |
|---|---|
| ![Bibliothek](../images/library.png) | ![Leseansicht](../images/read.png) |
| **Antworten mit Zeitangaben** | **Video hinzufügen** |
| ![Antworten mit Zeitangaben](../images/ask.png) | ![Video hinzufügen](../images/add.png) |

![Alles durchsuchen](../images/search.png)

## Schnellstart

Synaplex lässt sich auf drei Arten nutzen. Der Funktionsumfang ist gleich, und alles läuft auf dem eigenen Rechner.

| Variante | Öffnet sich in | Voraussetzungen |
|---|---|---|
| **Windows-App** | Eigenes Fenster | Windows 10 oder 11 (64 Bit). Alles andere ist enthalten. |
| **Mac-App** | Eigenes Fenster | macOS 13.5 oder neuer mit Apple-Chip. Alles andere ist enthalten. |
| **Web-Version** | Browser, unter macOS, Windows oder Linux | [Node.js](https://nodejs.org) ab Version 24 und [ffmpeg](https://ffmpeg.org) |

### Windows-App

`Synaplex-Setup-<Version>-x64.exe` aus der [neuesten Version](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest) herunterladen und öffnen. Administratorrechte sind nicht nötig, Node.js und ffmpeg sind enthalten. Die Bibliothek liegt in `%LOCALAPPDATA%\Synaplex\data` und bleibt bei Updates und beim Deinstallieren erhalten.

> Das Installationsprogramm ist nicht signiert, daher kann Windows SmartScreen warnen. Dann **Weitere Informationen → Trotzdem ausführen** wählen. Jede Änderung wird automatisch auf einem Windows-Testrechner installiert und geöffnet, auf eigenen PCs haben es aber erst wenige benutzt. Bei Problemen bitte [ein Issue eröffnen](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/issues).

### Mac-App

`Synaplex-Mac-<Version>-arm64.dmg` aus der [neuesten Version](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest) herunterladen, öffnen und **知萃** auf Applications ziehen. Node.js und ffmpeg sind enthalten. Die Bibliothek liegt in `~/Library/Application Support/Synaplex/data` und bleibt erhalten, wenn die App aktualisiert oder gelöscht wird.

> Die App ist nicht von Apple notarisiert, daher blockiert macOS sie beim ersten Öffnen. Die Meldung schließen, ohne die App in den Papierkorb zu legen, **Systemeinstellungen → Datenschutz & Sicherheit** öffnen, ganz nach unten scrollen und **Dennoch öffnen** wählen. Das ist nur einmal nötig. Auf einem Intel-Mac bitte die Web-Version unten verwenden.

Wer bereits eine selbst erstellte Mac-App nutzt, beendet sie zuerst, kopiert den gesamten Inhalt des Projektordners `data/` in den oben genannten Ordner und ersetzt dann die App. Wer einen KI-Assistenten verbunden hat, kopiert dessen Befehl danach neu aus den Einstellungen.

### Web-Version

Synaplex in einem Terminal starten und http://localhost:4711 im Browser öffnen. Das Terminal währenddessen geöffnet lassen; beim Schließen wird Synaplex beendet. Docker wird nicht verwendet.

macOS:

```bash
brew install node ffmpeg
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
npm start
```

Windows: PowerShell öffnen und die Werkzeuge installieren.

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
winget install Git.Git
```

PowerShell schließen, erneut öffnen, dann Synaplex herunterladen und starten.

```powershell
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
node server/index.mjs
```

Linux: Node.js, ffmpeg und Git mit der Paketverwaltung installieren, dann dieselben letzten drei Befehle ausführen.

### Erster Start

1. Die App öffnen, bei der Web-Version http://localhost:4711.
2. Unter **Settings (Einstellungen)** einen [Gemini-API-Schlüssel](https://aistudio.google.com/apikey) einfügen. Er wird bei Google geprüft und dann im macOS-Schlüsselbund gespeichert, unter Windows verschlüsselt für das eigene Benutzerkonto. Unter Linux wird er unverschlüsselt in einer Datei im Benutzerordner (`.config/synaplex`) gespeichert.
3. **Add video (Video hinzufügen)** wählen, dann einen Link einfügen oder eine Datei ablegen.

Ohne Schlüssel lassen sich Videos abspielen, Notizen schreiben und Untertitel laden.

## Aktualisieren

Synaplex sucht einmal pro Woche nach einer neuen Version. Unter **Settings → Updates (Einstellungen → Updates)** lässt sich das jederzeit von Hand anstoßen. Installiert wird erst nach einem Klick. Dabei wird die Datenbank gesichert, die neue Version an einer Kopie ausprobiert und bei einem Fehlstart die alte wiederhergestellt. Die Bibliothek bleibt erhalten. Eigene Änderungen am Code werden nicht überschrieben.

Die heruntergeladenen Apps für Mac und Windows holen die neue Version von GitHub und prüfen, ob sie unbeschädigt ist. Die Mac-App probiert sie aus und ersetzt sich selbst. Die Windows-App schließt sich und öffnet das Installationsprogramm.

Versionen vor 1.2.0 haben diese Funktion noch nicht. Einmal im Synaplex-Ordner ausführen und danach neu starten:

```bash
git pull
```

## KI-Assistenten verbinden

Synaplex enthält einen MCP-Server mit reinem Lesezugriff. Claude Code, Codex und Gemini (Antigravity CLI) können die Bibliothek durchsuchen und auf die genaue Stelle verlinken. Die passenden Befehle stehen in den Einstellungen. Assistenten können nichts ändern oder löschen.

## Tastatur

| Taste | Aktion |
|---|---|
| `Space` | Abspielen oder anhalten |
| `←` `→` | 5 Sekunden zurück oder vor; mit `Shift` voriges oder nächstes Kapitel |
| `↑` `↓` | Voriger oder nächster Satz |
| `R` | Diesen Satz wiederholen; `+` und `-` ändern den Bereich |
| `,` `.` | Langsamer oder schneller |
| `V` | Zweisprachig, Original oder Übersetzung |
| `N` | Anhalten und Notiz schreiben |
| `E` | Leseansicht |
| `/` | Bibliothek durchsuchen |
| `?` | Alle Tastenkürzel anzeigen |

## Datenschutz und Kosten

- Die Bibliothek liegt auf dem eigenen Rechner: bei der Web-Version im Ordner `data/`, bei der Mac-App in `~/Library/Application Support/Synaplex/data` und bei der Windows-App in `%LOCALAPPDATA%\Synaplex\data`. Eine Sicherung dieses Ordners enthält alles außer dem API-Schlüssel.
- Bei der Analyse erhält Google den Ton und eine komprimierte Kopie des Videos, bei YouTube nur den Link. Übersetzungen und Fragen senden Titel und Transkript, Fragen zusätzlich das letzte Gespräch. Notizen und Schlagwörter gehen nie an Google.
- Bei einem kostenlosen Gemini-Schlüssel kann Google die gesendeten Inhalte zur Verbesserung seiner Produkte nutzen. Siehe [Nutzungsbedingungen der Gemini API](https://ai.google.dev/gemini-api/terms).
- Die wöchentliche Suche nach Updates kontaktiert nur GitHub und sendet nichts aus der Bibliothek. Sie lässt sich in den Einstellungen abschalten.
- Die Nutzung wird über den eigenen Schlüssel abgerechnet. In einem Test brauchte eine 50-minütige Vorlesung mit Gemini Helium etwa 90 Sekunden und 350.000 Tokens.
- **Synaplex nicht auf einem öffentlichen Server betreiben.** Es gibt keine Anmeldung, und nur Verbindungen vom eigenen Rechner werden angenommen.

KI kann sich irren. Vor dem Zitieren die Zeitangabe anklicken und die Quelle prüfen. Nur Videos verwenden, für die man die nötigen Rechte hat.

## Entwicklung

```bash
npm test
```

Die Tests nutzen einen simulierten Gemini-Server und brauchen weder Schlüssel noch Geld. Der Server ist reines Node.js, die Oberfläche reines JavaScript, ein Build-Schritt entfällt. Entwurfsnotizen stehen in [docs/DESIGN.md](../DESIGN.md) (traditionelles Chinesisch).

Wie das Windows-Installationsprogramm erstellt wird, steht in [windows/README.md](../../windows/README.md) (traditionelles Chinesisch).

Die Mac-App lässt sich mit `app/build.sh` (nutzt weiter diesen Ordner) oder `app/package.sh` (die Version zum Herunterladen) aus dem Quellcode erstellen.

## Mitwirken

**Pull Requests sind willkommen. Hilf mir, das Video-Lernsystem, das ich entwickle, weiter zu verbessern.**

Besonders hilfreich sind Übersetzungen der Oberfläche, Tests unter Windows und Linux sowie bessere Transkripte. Am besten mit [CONTRIBUTING.md](../../CONTRIBUTING.md) beginnen.

Die Windows-App stammt von [ottolan0728](https://github.com/ottolan0728). Vielen Dank!

## Lizenz

[MIT](../../LICENSE). Synaplex ist ein unabhängiges Projekt und steht in keiner Verbindung zu Google, YouTube, Anthropic oder OpenAI.
