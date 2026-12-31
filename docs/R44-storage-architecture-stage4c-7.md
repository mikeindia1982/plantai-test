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
