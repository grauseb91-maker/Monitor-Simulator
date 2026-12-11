# Patientenmonitor-Simulator

Simulation eines Patientenmonitors (Bettmonitor und Transportmonitor) für Schulungen.
Ein Gerät zeigt den Monitor, ein zweites Gerät steuert ihn („Steuerung“) über einen 4-stelligen Code.

## Nutzung

1. Seite auf dem Monitor-Gerät öffnen, „Monitor“ wählen. Der 4-stellige Code erscheint oben.
2. Seite auf dem zweiten Gerät öffnen, „Steuerung“ wählen, Code eingeben.
3. Szenario wählen, „Laden und starten“.

Die Verbindung läuft direkt zwischen den Geräten (WebRTC über PeerJS). Der Vermittlungsserver von PeerJS wird nur
für den Verbindungsaufbau benötigt. Beide Geräte brauchen Internet. In Netzen, die direkte Verbindungen blockieren,
nutzt PeerJS einen Relay-Server.

## Szenarien

- Die Szenarien liegen in `scenarios.json` (für alle Geräte gleich).
- Änderungen und neue Szenarien, die in der Steuerung gespeichert werden, liegen nur im Browser dieses Geräts.
- Unter „Szenario speichern / verwalten“ gibt es „Szenarien exportieren (Datei)“ und „importieren (Datei)“.
  Die exportierte Datei kann als neue `scenarios.json` ins Repo gelegt werden, dann sehen alle Geräte die Änderung.

## Dateien

- `index.html` – die App
- `standalone.js` – ersetzt die Claude-Funktionen (Raum, Szenario-Speicher, Downloads), wenn die Seite nicht in Claude läuft
- `peerjs.min.js` – PeerJS 1.5.5 (MIT-Lizenz, siehe `PEERJS-LICENSE.txt`)
- `scenarios.json` – Szenarien

Optional kann ein eigener PeerJS-Server genutzt werden: `?sig=host.example.org` (weitere Parameter `port`, `path`, `ssl=0`).
