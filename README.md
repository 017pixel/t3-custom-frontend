# T3 Custom Frontend

Meine persönliche Oberfläche für [T3 Code Desktop](https://t3.codes/download). Sie bringt Serververlauf mit optionalem Raumklima, GitHub-Projekte, Whiteboards, ein Startbild-Atelier und ein Capybara im Chat mit. Die Oberfläche ist auf einen einzelnen Nutzer mit privatem Tailscale-Netz zugeschnitten.

**Ein Frontend für alle Server.** T3 Code bleibt für Agenten und Backend zuständig. Für CPU, RAM, Speicher und Dienste läuft auf jedem überwachten Host nur die [Wrapt-Daten-API](https://github.com/017pixel/Wrapt/blob/master/docs/server-data.md). Die Wrapt-Workbench ist optional.

## Auftrag für deinen Coding-Agenten

```text
Richte https://github.com/017pixel/t3-custom-frontend nach README.md ein.
Kläre Frontend-Host, überwachte Hosts, GitHub-Login und T3-Version mit mir.
Nutze je Host nur scripts/install-api-only.sh aus https://github.com/017pixel/Wrapt.
Erhalte vorhandene Dienste. Frage vor Installationen und Tailscale-Freigaben.
Halte Tokens aus Chat, Logs und Git heraus. Prüfe jede Datenquelle und den
Desktop-Fingerprint mit mir. Melde getrennt, was tatsächlich funktioniert.
```

## Einrichten

1. Verwende Linux, Git, Vite+ mit Node 26.14.0, Tailscale Serve und T3 Desktop passend zu [v0.1.17-nightly.20261216.6303](https://github.com/pingdotgg/t3code/tree/05f5f232e6c08c39f74124dfcb7d13fe9847d31f). Andere Versionen können bei Signatur und Protokoll abweichen. Für GitHub zusätzlich gh mit deinem eigenen Konto anmelden.
2. Richte auf jedem Datenhost [Wrapt im API-Modus](https://github.com/017pixel/Wrapt/blob/master/SETUP.md) ein. Erlaube Zugriff nur vom Frontend-Host. Beschränke auch Port 5733 per Tailnet-Regel auf deine eigenen Geräte. Der Entwicklungsserver kann auf lokale Dateien und Konten zugreifen. Niemals öffentlich freigeben.
3. Im geklonten Frontend-Repo auf einem einzigen Host ausführen. Ersetze beide Argumente durch deinen Tailscale-DNS-Namen und GitHub-Login.

```bash
./install.sh frontend.example.ts.net mein-login
install -m 600 servers.example servers.env
```

4. Bearbeite servers.env lokal. Übernimm den Wert aus Wrapts config/server-data.env sicher in WRAPT_SERVER_DATA_TOKEN_MAIN. Für weitere Hosts alle drei Zeilen kopieren und MAIN durch eine eindeutige Kennung aus Großbuchstaben und Ziffern ersetzen. Remote immer HTTPS verwenden, etwa https://worker.example.ts.net:8445/api/v1/status. Kein Token in eine URL einsetzen. Optional lassen sich pro Host Raumklimawerte ergänzen: Setze dafür zusätzlich WRAPT_SENSOR_API_<ID>_URL, etwa http://127.0.0.1:4021/api/v1/sensors auf dem Frontend-Host oder eine HTTPS-Adresse im Tailnet. Die Sensor-API braucht kein Token; der Endpunkt muss wie die Datenquelle HTTPS oder Loopback sein. Ohne diese Zeile bleibt die Serveransicht unverändert.
5. Starte mit `./start.sh` im Vordergrund. Öffne in T3 Desktop **View → Use Custom Frontend…**, trage die ausgegebene HTTPS-Adresse mit Port 5733 ein, vergleiche den Fingerprint mit dem Terminal und bestätige erst dann **Trust and Use**. Unter **Server** für jeden Host aktuelle Werte prüfen. Bei Raumklimadaten stehen Vergleichssätze für Raumtemperatur und Luftdruck bereit; ein Klick auf einen Messwert öffnet den passenden Verlauf. Bei Fehlern zuerst Dienststatus, HTTPS-Erreichbarkeit und Token-Zuordnung prüfen.
6. Zum Beenden im Desktop zur Standardoberfläche wechseln und den Prozess mit Ctrl+C stoppen. Bei Updates neue Kopie neben der alten installieren, die geschützte Konfiguration übernehmen und den Fingerprint erneut prüfen.

## Quellcode

Das Skript holt den festgelegten MIT-lizenzierten T3-Stand nach runtime und ersetzt die geänderten Dateien aus [overlay](overlay). Ein vorhandenes runtime bleibt unberührt. Anpassungen gehören in overlay. Hinweise zu [Whiteboards](overlay/docs/whiteboards.md) und [GitHub](overlay/docs/github-workspace.md). Eigenständiges Community-Projekt.
