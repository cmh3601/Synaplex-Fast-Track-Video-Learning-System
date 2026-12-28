<h1 align="center">Synaplex 知萃</h1>

<p align="center"><strong>Videos lesen. Den richtigen Satz finden. Das Wichtige behalten.</strong></p>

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

Lange Vorträge lassen sich schwer überfliegen und noch schwerer durchsuchen. Synaplex ist ein persönlicher Lernarbeitsplatz, der sie in Text verwandelt, den man lesen, durchsuchen und befragen kann. Jeder Satz ist mit seiner Stelle im Video verknüpft. Es läuft auf dem eigenen Rechner, nutzt den eigenen Gemini-API-Schlüssel und kommt ohne Konten und Fremdpakete aus.

> **Vorabversion.** Entwickelt und getestet unter macOS. Oberfläche, Übersichten und Antworten gibt es auf **Englisch und traditionellem Chinesisch**; umschalten lässt sich jederzeit in der oberen Leiste, in den Einstellungen oder im Menü der Mac-App. Transkripte behalten die Originalsprache, Untertitel lassen sich in traditionelles Chinesisch, Englisch, Japanisch oder Koreanisch übersetzen.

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

Die gezeigten Videos wurden für dieses Projekt erstellt. Die Bilder zeigen die Oberfläche auf traditionellem Chinesisch.

| Bibliothek | Leseansicht |
|---|---|
| ![Bibliothek](../images/library.png) | ![Leseansicht](../images/read.png) |
| **Antworten mit Zeitangaben** | **Video hinzufügen** |
| ![Antworten mit Zeitangaben](../images/ask.png) | ![Video hinzufügen](../images/add.png) |

![Alles durchsuchen](../images/search.png)

## Schnellstart

Benötigt werden [Node.js](https://nodejs.org) ab Version 24 und [ffmpeg](https://ffmpeg.org).

### macOS

```bash
brew install node ffmpeg
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
npm start
```

### Windows

> **Unter Windows noch nicht getestet.** Mac und Windows nutzen denselben Code, aber bisher hat niemand diese Schritte auf einem echten Windows-PC ausgeführt. Bei Problemen bitte [ein Issue eröffnen](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/issues).

PowerShell öffnen und die Werkzeuge installieren:

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
winget install Git.Git
```

PowerShell schließen, erneut öffnen, dann Synaplex herunterladen und starten:

```powershell
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
node server/index.mjs
```

Dieses Fenster während der Nutzung geöffnet lassen; wird es geschlossen, endet Synaplex. Unter Windows öffnet sich Synaplex im Browser.

### Erster Start

1. http://localhost:4711 öffnen.
2. Unter **Settings (Einstellungen)** einen [Gemini-API-Schlüssel](https://aistudio.google.com/apikey) einfügen. Er wird bei Google geprüft und dann im macOS-Schlüsselbund gespeichert. Auf anderen Systemen wird er unverschlüsselt in einer Datei im Benutzerordner (`.config/synaplex`) gespeichert.
3. **Add video (Video hinzufügen)** wählen, dann einen Link einfügen oder eine Datei ablegen.

Ohne Schlüssel lassen sich Videos abspielen, Notizen schreiben und Untertitel laden.

### macOS-App (optional)

Mit installierten Xcode Command Line Tools (`xcode-select --install`) erstellt dieser Befehl **知萃** und legt die App unter „Programme“ ab. Sie öffnet sich in einem eigenen Fenster statt im Browser und startet und beendet das Programm selbst:

```bash
app/build.sh
```

## Aktualisieren

Synaplex sucht einmal pro Woche nach einer neuen Version. Unter **Settings → Updates (Einstellungen → Updates)** lässt sich das jederzeit von Hand anstoßen. Installiert wird erst nach einem Klick. Dabei wird die Datenbank gesichert, die neue Version an einer Kopie ausprobiert und bei einem Fehlstart die alte wiederhergestellt. Die Bibliothek bleibt erhalten. Eigene Änderungen am Code werden nicht überschrieben.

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

- Die Bibliothek liegt im Ordner `data/` auf dem eigenen Rechner. Eine Sicherung dieses Ordners enthält alles außer dem API-Schlüssel.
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

## Mitwirken

**Pull Requests sind willkommen. Hilf mir, das Video-Lernsystem, das ich entwickle, weiter zu verbessern.**

Besonders hilfreich sind Übersetzungen der Oberfläche, Tests unter Windows und Linux sowie bessere Transkripte. Am besten mit [CONTRIBUTING.md](../../CONTRIBUTING.md) beginnen.

## Lizenz

[MIT](../../LICENSE). Synaplex ist ein unabhängiges Projekt und steht in keiner Verbindung zu Google, YouTube, Anthropic oder OpenAI.
