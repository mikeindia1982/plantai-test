# R44 – Storage Architecture · Adapter und Migrations-Staging
Stand 31.12.2026 · Basis test-deploy 43083e1cb7b692bf9af85e0a629d5b03685578cc.
Status: isolierter Entwicklungskandidat, keine App-Integration, keine Migration,
keine Aktivierung, kein Deployment.

## Ist / Ziel
Die Anlage wird aktuell als vollständiges localStorage-Array gespeichert, oft
mit einer zweiten vollständigen Kopie als Backup. Die bestehende IndexedDB
abwasser-rechner-v011 v4 besitzt bereits die Stores plants und settings.
R44.1 verwendet diese bestehenden Stores ohne Schema-Upgrade. Die App bleibt
bis zum Cutover ausschließlich auf der bisherigen Quelle.

## Datenvertrag
- Pro Anlage ein JSON-Datensatz in plants. Schlüssel: eindeutiger, reservierter
  Namespace, Arbeitsbereich (production/demo) und unveränderte fachliche ID
  (kodiert); die fachliche ID bleibt auch im Originalobjekt erhalten.
- Ein Marker je Arbeitsbereich in settings, mit Quellprüfsumme, Anzahl,
  nächster Ordinalzahl und Zustand staged/active. Kein aktiver Marker wird
  durch diese Stufe erzeugt. Fremde Datensätze bleiben unverändert.
- Aktive Einzeländerung mit erwarteter Revision, atomarem Vergleich und
  Schreiben in einer IndexedDB-Transaktion. Neuer Datensatz erfordert
  erwartete Revision null. Keine Löschfunktion oder automatische Reparatur
  von beschädigten Daten. Staging-Daten sind schreibgeschützt.
- Alle IDB-Operationen einer Transaktion werden in Request-Callbacks
  angestoßen; keine externe asynchrone Arbeit innerhalb einer Transaktion.
  Erfolg erst nach tx.oncomplete.
- Das Quellformat ist JSON; unendliche Zahlen, undefined, nicht unterstützte
  Typen oder leere/ungültige IDs werden abgelehnt. Keine Normalisierung
  oder Ersetzung bekannter bzw. unbekannter Fachfelder.

## R44.2 – kontrolliertes Staging (Prototyp)
Explizite Freigabe erforderlich. Aktive Quelle aus legacy localStorage,
inaktive aus dem vorhandenen Workspace-Snapshot (bei aktivem Demo muss
die persönliche Sicherung vorhanden sein). Fehlende Primärdaten bei
vorhandener Sicherung, beschädigte Quellen oder doppelte IDs blockieren.
Die historische Backup-Kopie wird nicht als aktuelle Quelle interpretiert.
Mode, beide Snapshots, Primary und Backup werden vor/nach Staging verglichen.
SHA-256 je Quell-JSON, vollständiger Vergleich aller Felder, Reihenfolge,
IDs, Revision und Anzahl. Stage schreibt beide Arbeitsbereiche atomar und
nur wenn die Zielbereiche leer sind. Bei Abbruch werden keine Teilbestände
aktiviert. Idempotenter Wiederholversuch verifiziert den bestehenden Stage.
Keine Änderung oder Löschung eines Legacy-Schlüssels; keine Aktivierung.
Eine über beide Speichertechnologien atomare Sperre existiert nicht:
vor einem späteren echten Cutover müssen alle Writer stillgelegt und
die Quelle erneut verifiziert werden, einschließlich weiterer Tabs.
Ein bereits abgeglichener Stage ist kein autoritativer Bestand.

## Integrationsinventar / nächste Gates
Der direkte Zugriff auf den Altbestand ist nicht auf app.js begrenzt.
Leser/Writer müssen pro Modul migriert und gegen echte Runtime-Pfade geprüft
werden. Kein globaler localStorage-Monkeypatch und kein vollständiges
Array als dauerhafte Spiegelung, sonst bliebe das Quota-Problem bestehen.

| Gruppe | Beispiele / notwendige Änderung |
|---|---|
| Kern | app.js: async Start/Lesen; einzelne Änderung, sichere Form-Rollbacks; Anlage öffnen ohne Anlagenwrite; Import/Export und Navigation |
| Außendienst | field-sales-dashboard, sales-offers-ui, sales-workspace-ui, customer-supply-intelligence, sidebar-tasks, sales-simplified-ui: Lesen und Schreibpfade auf ein autoritatives Repository umstellen |
| Besuche / Akte | visit-guide-enhancements, visits-ui-enhancements, visit-report-enhancements, document-review-enhancements, newsletter-consent: Zugriff, Historie, Dateien, eindeutige ID-Beziehungen |
| Karte / Wissen | open-map-provider, plant-location-imagery, components/knowledge-base, product-dosing-profiles, navigation-enhancements, startup-dashboard-guard: gemeinsamen lesenden View/Query-Pfad nutzen |
| Demo / Native | demo-workspace, demo-organization, demo-management-dashboard/map, native-ios-integration/native-navigation-recovery: Scope statt Speicher-Array-Wechsel; keine Vermischung |
| Deaktivierte Cloud | firebase-plant-migration, firebase-task-sync, firebase-task-global-view, firebase-task-assignment-ui: deaktiviert lassen; keine implizite Cloudmigration |
| Sicherung | backup-service und backup-validator: Namespaced record IDs samt fachlicher ID, alle Beziehungen, Arbeitsbereiche und Restore unterstützen; alte und neue Quelle nicht unbesehen doppelt als autoritativ bewerten |
| R43 | zentraler Katalog erst nach Abgleich auf Repository umstellen; keine unabhängigen Schreibpfade oder parallele Datenbankautorität |

## QA und Freigabe
Node-Transaktionsmodell: Namespace, Feldtreue, Wiederholbarkeit, simulierte
Quotafehler, Revisionskonflikte, unveränderter Altbestand, große synthetische
Bestände (1427/5000/10000). Ein Modelltest beweist keine Browserquota.
Native IndexedDB-Browsertests mit isoliertem CDP-Kontext liegen vor;
Ausführung ausstehend, lokale Chromium-Binärdatei fehlt.
Vollständige Browser-/iPhone-Regression, Backup/Restore (einschl. Historie,
PDF, Fotos), Quota/Abbruch/Tab-Konflikt, reale offline Neustarts und
zuverlässige Recovery sind Pflicht vor produktivem Cutover.
Kein echter Nutzerbestand in Fixtures oder Repository. Separate
Freigabe für Aktivierung, Entfernung der Legacy-Daten und Deployment.
