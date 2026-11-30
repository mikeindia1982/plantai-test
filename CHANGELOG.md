# Changelog

## 0.12.0 – Clean Edition

- Neues, zentrales Designsystem mit den aus der bereitgestellten Originalgrafik ermittelten VTA-Farben und integriertem VTA-Logo.
- Gruppierte Navigation, vereinfachte Kopfzeile und kompakte, durchsuchbare Anlagenliste mit mobiler Darstellung. Bestehende Anlagenaktionen und Kartenansicht bleiben erreichbar.
- Bestehende Formulare und Ansichten verwenden die gemeinsame reduzierte Gestaltung. Nicht implementierte globale Projekt- und Berichtsplatzhalter wurden aus der Navigation entfernt; anlagenbezogene Vertriebs- und Optimierungsfunktionen bleiben erhalten.
- Grafische Anlagenschemata und deren Vorschau werden nicht mehr angezeigt oder im normalen Betrieb geladen. Der bisherige Grafikcode und vorhandene Schemadaten bleiben erhalten.
- Dekorative Seitenübergänge und die alte Demo-Carbon-Gestaltung sind deaktiviert; Funktionen und Datenräume des Demo-Modus bleiben bestehen.
- PWA-Cache auf 0.12.0 aktualisiert, neue Assets und Schema-Datenfunktionen offline verfügbar; nicht benötigte Schemagrafiken und Animationsmodule aus dem Precache entfernt.
- Service-Worker-Aktivierung lädt offene Seiten nicht mehr ungefragt neu; eine neue Version wird beim nächsten regulären Laden wirksam.
- Dokumentenaktionen erhalten wieder gültige Audit-IDs; das vorhandene IndexedDB-Schema bleibt unverändert.
- Keine Änderung der Datenbankschlüssel, der Berechnungslogik oder der bestehenden Import- und Exportformate.
