# GitHub im Custom Frontend

Über das GitHub-Symbol in der Seitenleiste oder die Befehlssuche öffnet sich die Übersicht. **Zurück** führt zum letzten Arbeitsbereich. Links zu bestehenden Issues und Pull Requests funktionieren weiterhin.

## Aktivität

Über dem Kalender kannst du zwischen den letzten zwölf Monaten und einem Beitragsjahr wählen. Ein Klick auf einen Tag zeigt dessen Werte. Ein zweiter Klick hebt die Auswahl auf. Die Pfeiltasten wechseln nach oben und unten um einen Tag, nach links und rechts um eine Woche. Mit der Eingabetaste wählst du den Tag aus.

GitHub zählt auch Beiträge, zu denen das Konto keine weiteren Details abrufen darf. Diese erscheinen separat. Die Rangliste summiert zuordenbare Beiträge aus Commits, neuen Repositorys, Issues, Pull Requests und Reviews. Der Kalender verwendet die Tagesgrenzen von GitHub.

Der Verlauf zeigt die letzten über die GitHub-Ereignisschnittstelle verfügbaren Ereignisse in UTC. Die Suche und der Typfilter gelten für die angezeigte Seite. Bis zu drei Seiten mit je 100 Ereignissen sind erreichbar. Ältere Commits sind über das jeweilige Repository verfügbar.

## Repositorys

Suche nach Name, Beschreibung oder Sprache. Die Filter berücksichtigen unter anderem Sichtbarkeit, Sterne, Forks und offene Vorgänge. Ein Klick auf einen Branch zeigt seine Commits. Die Liste lässt sich in Schritten von 50 Commit-Einträgen durchblättern. Öffne einen Commit für die Nachricht und die erste Dateiliste. Der Link zum Diff führt zum vollständigen Vergleich auf GitHub.

Die Detailansicht zeigt die letzten 40 Pull Requests und Issues, 50 Workflow-Läufe, 50 Branches und 20 Releases. Der Posteingang zeigt bis zu 100 ungelesene Benachrichtigungen. Das Lesen der Liste markiert keine Nachricht als gelesen.

Ist ein passendes T3-Projekt verbunden, öffnen sich verknüpfte Issues und Pull Requests direkt in T3. Die bisherigen Aktionen und Berechtigungen bleiben erhalten. Externe Links führen zu den Originalansichten, neuen Repositorys, Verwaltungsfunktionen und vollständigen Verläufen.

## Projekte

Unter **GitHub → Projekte** stehen drei Quellen zur Verfügung.

- **Repository-Boards** lesen Issues und Pull Requests direkt von GitHub. Offene Issues mit Zuständigen und Pull-Request-Entwürfe stehen unter „In Arbeit“. Reguläre Pull Requests stehen je nach Review unter „In Prüfung“ oder „Freigegeben“. Geschlossene und zusammengeführte Vorgänge stehen unter „Erledigt“.
- **T3 · Server** speichert deine Planung auf dem Frontend-Host. Mit „In T3 planen“ übernimmst du den aktuellen Bestand eines Repositorys. Titel, Links, Status und Zuständige verknüpfter Vorgänge werden beim Laden erneut von GitHub gelesen. Neue Vorgänge kannst du per GitHub-Link hinzufügen. Die Spalten bleiben deine eigene Planung. Verschieben, Archivieren und Entfernen verändern keine GitHub-Issues.
- **GitHub Projects** liest persönliche Boards und Boards der Organisationen des angemeldeten Kontos, sofern GitHub diesen Zugriff gewährt. Bei reinem Lesezugriff bleiben Änderungen gesperrt. Zum Erstellen und Bearbeiten müssen die GitHub CLI und das einzelne Projekt die jeweilige Aktion erlauben. Im Dialog für neue Projekte zeigt das Inhaberfeld den Speicherort.

### Planung

Lege einen Entwurf an oder füge einen Link zu einem Issue oder Pull Request ein. Ziehe Karten in eine andere Spalte oder nutze das Auswahlmenü an der Karte. Das Menü „…“ öffnet weitere Aktionen und die eigenen Felder. Du kannst nach Text, Nummer, Label, Repository oder Zuständigen filtern. Neben der Boardansicht gibt es eine Liste und bei Datumsfeldern eine Sortierung nach dem ersten Datumsfeld.

Über die Projektdetails gelangst du zu verknüpften Repositorys und den gespeicherten Ansichten auf GitHub. Die eigene Darstellung nutzt die Projektfelder und übernimmt keine beliebigen GitHub-Ansichtsfilter oder Automatisierungen. Unter „Archiviert“ kannst du Einträge wiederherstellen. Das Löschen eines Projekts verlangt den Projektnamen.

### Speicherung und Berechtigungen

Die SQLite-Datei für T3-Projekte liegt unter `~/.local/share/t3-custom-frontend/projects/projects.sqlite` im Benutzerkonto des Frontend-Dienstes. Für Sicherungen die SQLite-Backup-Funktion verwenden. Die Datenbank enthält auch eigene Entwürfe und Beschreibungen. Verknüpfte GitHub-Vorgänge werden als IDs gespeichert. Tests nutzen einen isolierten Pfad über `T3_PROJECTS_DIR`.

Für GitHub Projects prüft der Dienst den angemeldeten Benutzer und die OAuth-Berechtigung `read:project` oder `project`. Ohne diese Rechte bleiben Repository-Boards und T3-Planung verfügbar. Das Frontend fordert selbst keine zusätzlichen Kontorechte an. Eine spätere Freigabe über GitHub macht T3-Boards nicht automatisch öffentlich und kopiert sie auch nicht nach GitHub.

## Einstellungen und Betrieb

Unter **Einstellungen → Allgemein → GitHub** legst du pro Gerät fest, ob die Übersicht mit dem Kalenderjahr startet, ob archivierte Repositorys erscheinen und ob T3 die sichtbare Seite alle fünf Minuten aktualisiert. Die Navigationseinstellungen regeln die Sichtbarkeit des GitHub-Symbols. Hattest du beide früheren Einträge ausgeblendet, bleibt auch GitHub ausgeblendet.

Die Daten der Übersicht kommen vom GitHub-Konto example-github-user des Custom-Frontend-Dienstes auf dem Frontend-Host. Der Dienst benötigt die angemeldete GitHub CLI und eine laufende Tailscale-Instanz. Der Zugriff auf den freigegebenen Host ist auf die Identität des Besitzers über Tailscale Serve beschränkt. Der Dienst muss an Loopback gebunden bleiben. Der lokale Entwicklungszugang vertraut lokalen Prozessen.

Die Endpunkte verwenden feste Abfragen. GitHub-Schreibaktionen stehen ausschließlich über die freigegebene Adresse mit bestätigter Tailscale-Identität zur Verfügung. Leseabfragen werden für eine Minute zwischengespeichert. Eine manuelle Aktualisierung kann diesen Zeitraum auf fünf Sekunden verkürzen. Keine Zugangsdaten im Browser speichern. Die integrierten T3-Listen für Issues und Pull Requests verwenden weiterhin die mit ihren jeweiligen Umgebungen verbundenen Projekte und Tracker.
