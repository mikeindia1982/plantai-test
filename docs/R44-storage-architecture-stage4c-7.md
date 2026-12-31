# R44.4c–7 – integrierter lokaler Entwicklungskandidat

- Für den expliziten isolierten localhost-Testpfad liest die reguläre App
  die drei fiktiven Anlagen aus IndexedDB, verwendet dieselben Formulare und
  persistiert über einen Revisionsadapter ausschließlich geänderte Datensätze.
  Normalisierung unveränderter importierter Akten löst keine Schreibvorgänge aus.
- Aufgaben, Termine, Besuchsmodus (inkl. eingebettete Fotodaten), Stammdaten,
  Technikformulare, Produktanfragen und Vertrags-/Planungsoperationen verwenden
  asynchrone Semantik mit bestätigtem Transaktionsabschluss.
- Gemeinsamer expliziter lesender View für die eingebundenen Anlagenleser.
  Kein globales localStorage-Monkeypatching und keine dauerhafte Altspiegelung.
  Die App hält im Test weiterhin alle hydratisierten Akten im RAM; eine echte
  lazy-loading-Integration aller globalen Ansichten ist noch nicht nachgewiesen.
- Löschen explizit mit Revision, keine implizite Löschung bei Teilmengen.
- Verifizierte Aktivierung als atomare Repository-Operation ausschließlich über
  die explizite Test-Capability; normale App kann diese nicht auslösen. Keine
  Legacy-Daten gelöscht, keine automatische produktive Migration.
- Isolierter Anlagenarchiv-Roundtrip mit SHA-256, leerem Recovery-Namespace,
  Feld-, Revisions- und Reihenfolgeerhalt. Das Archiv ist ein unverschlüsseltes
  Anlagen-Teilarchiv; PDFs, separate Reports, externe Vertriebs-/Produktdaten
  und andere Stores gehören nicht dazu. Kein produktiver Vollrestore.
- Der Testpfad blockiert Demo-Wechsel und externe Kommunikation; produktive
  Demo-/Personal-Scope-Umschaltung, vollständige externe Schreibpfade, RP-02
  Vollbackup/Restore, Alt-Tab-Koordination sowie Safari/iPhone/Offline-Kaltstart
  sind weiterhin explizite Freigabegates. Kein produktiver Cutover oder Deployment.

## Ergänzung: R43 / R44 integrierter Katalog und Migrationsprüfung
- R43-Katalog und lokale Excel/CSV-Entwurfserzeugung übernommen; im
  kombinierten Kandidaten ist die Übernahme strikt auf storage-test begrenzt.
  Öffentliche Asset-Datei enthält nur drei fiktive Anlagen. Der Katalogabgleich
  speichert ausschließlich die neuen bzw. konfliktfreien Datensätze über den
  Runtime-Adapter; bereits angelegte Akten bleiben unverändert.
- Testmigration: vor Aktivierung nochmals Originalquelle und vollständigen
  Stage vergleichen, beide Marker atomar aktivieren, Altquellen behalten.
  App-Start im localhost-Test wählt explizit den verifizierten Test-Scope;
  auch gleichlautende Anlagen-IDs in Demo/persönlich bleiben getrennt.
  Eine tatsächliche Sperre alter produktiver Tabs über beide Speichertechnologien
  existiert weiterhin nicht. Quieszenz ist eine explizite Testvorbedingung.
- Backup-Validator erkennt reservierte R44-Marker und Anlagen-IDs, kontrolliert
  Scope/Revision/Ordnung/Anzahl und verwendet aktive fachliche IDs statt des
  veralteten Legacy-Arrays für Referenzen. Staging und Testdaten zählen nicht
  als produktive Anlagen. restoreReady bleibt false.
- Vollständige Node-Regressionssuite und gezielte native CDP-Tests in CI.
  Kein iPhone/Safari-Nachweis, keine Freigabe zur Löschung alter Datensätze.
  Die produktive Benutzeroberfläche verwendet bis zu einer gesonderten,
  geprüften Umschaltung weiterhin die Legacy-Quelle.

Erster kombinierter CI-Lauf 53004303423: vollständige Node-Regression
253 bestanden, 13 Browserfälle planmäßig übersprungen; gezielte Chromium-
Suite 55 bestanden, ein Offline-Test fehlgeschlagen (Testnavigation mit
CDP-Service-Worker-Bypass hatte keinen Controller). Katalog, realer
1.427er-Batch, Foto/Besuch/Vertrieb und getrennte Migrations-Scope-Tests
bis zum Offline-Gate erfolgreich; keine Gerätefreigabe. Der folgende
Testlauf muss die normale kontrollierte Navigation und den Offline-Neustart
nachweisen.

Korrekturlauf 53004611587, Commit 50a963d2fe37baedf320bc0c978b92100466b367:
253/253 der ausgeführten Node-Fälle bestanden (13 Browserfälle separat),
gezielte Suite 56/56 einschließlich Service-Worker-kontrolliertem
Offline-Neustart, keine Fehler/Skips innerhalb der gezielten Suite.
Der Test wurde nicht abgeschwächt: nach Aufhebung des CDP-Bypass explizit
registrieren, Aktivierung abwarten, kontrolliert navigieren und erst dann
Offline-Bedingung erzwingen. Nächster Prüfpunkt: vollständige Suite mit CDP.

Vollregression 53004874990: 263 bestanden, zwei fehlgeschlagen, ein
Layoutfall mangels URL-Konfiguration übersprungen. Der Besuchswechsel war bei
sauberem Entwurf unnötig asynchron geworden (bestehende Navigationserwartung).
Korrektur: sauberen Besuch ohne weiteren Datenbankwrite unmittelbar verlassen.
Der PDF-Restore-Test benötigte auf dem Runner Poppler/pdftoppm; dieselbe
Installation wie im bestehenden PWA-Workflow ergänzt. Beide Fälle werden
erneut ausgeführt; bis dahin keine Gesamtfreigabe.
