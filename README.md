# VTA Copilot – Abwasser-Rechner 0.12.0 Clean Edition

Offline-first Vertriebs- und Anlagenanwendung für Kläranlagen mit PWA- und Capacitor-iOS-Ausgabe.

Die Web-Oberfläche bleibt der gemeinsame fachliche Kern. Mobile Navigation und Anlagenansicht werden responsiv geteilt; native iOS-spezifische Integrationen liegen zusätzlich in der Capacitor-Schicht.

## Entwicklung

Die Clean Edition wird im Branch `redesign` entwickelt.

Lokale PWA-Vorschau:

```bash
python3 -m http.server 5501 --bind 127.0.0.1
```

Anschließend `http://127.0.0.1:5501/` öffnen. Nach dem ersten vollständigen
Laden steht die Anwendung auf localhost auch offline zur Verfügung. Für die
Installation auf anderen Geräten ist HTTPS erforderlich.

Das zentrale Designsystem verwendet das bereitgestellte VTA-Logo. Die
Anlagenschemata werden derzeit nicht geladen oder angezeigt; Schemadaten und
Grafikcode bleiben erhalten. Weitere Änderungen stehen im [Changelog](CHANGELOG.md).

Native iOS-Synchronisation:

```bash
npm ci
npm run ios:sync
npm run native:doctor
npm run ios:open
```

## Mobile Navigation

Auf Smartphones verwendet die PWA und die iOS-App dieselbe Navigation V2:

- Start
- Anlagen
- Besuch / Fortsetzen
- Vorgänge
- Mehr

Desktop und größere Browseransichten behalten die Sidebar-Navigation.

## Daten

Lokale Anlagen-, Besuchs- und Arbeitsdaten bleiben offline-first verfügbar. Firebase ergänzt Synchronisation und Mitarbeiterfunktionen, darf den nativen App-Start aber nicht blockieren.
