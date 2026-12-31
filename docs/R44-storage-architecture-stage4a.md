# R44.4a – Einzelakten-Writer und isolierte Bearbeitungsmaske
Stand 31.12.2026 · Aufbau auf R44.3, Commit 500531e51ca81eaccddc34aad03cc9b6b4256a85.
R44.3 Chromium-CI 29/29, Run 53000340306. Kein produktiver Cutover.

## Transaktionsvertrag
- readOne(scope, plantId) liest genau eine fachliche Akte samt Revision
  und Arbeitsbereichszustand. Kein Array-Mirror.
- saveChanges(scope, changes) nimmt ausschließlich ausdrücklich geänderte
  bzw. neue Anlagenobjekte samt erwarteter Revision (null nur für Neuanlage).
  Vor dem ersten Write werden alle betroffenen IDs geprüft: vorhandener
  aktiver Marker, gültige Datensätze, eindeutige IDs, Revisionen, Ordinalzahlen.
- Anfragen und Writes werden innerhalb einer nativen IndexedDB-Transaktion
  abgewickelt. Ein Fehler oder Versionskonflikt rollt den gesamten Änderungssatz
  zurück. Erfolgsstatus erst nach tx.oncomplete.
- Bei identischem Anlagen-JSON kein Put und kein Hochzählen der Revision.
  Bei einer Einzeländerung genau ein Put auf der betroffenen Anlage;
  kein Write auf andere Datensätze oder den Workspace-Marker. Neue Anlagen
  werden mit add hinzugefügt; nur dabei wird die nächste Ordinalzahl aktualisiert.
  Begrenzung auf 1.000 explizite Änderungen je Änderungssatz. Keine Löschfunktion
  und kein vollständiges Array als Rückfall.
- save bleibt als kompatibler Einzeldatensatz-Wrapper erhalten.
  Staging für production/demo bleibt schreibgeschützt. Aktivierung nicht implementiert.
- Der Stammdateneditor öffnet eine unveränderliche Basis und hält die erwartete
  Revision; er ändert nur ausdrücklich bearbeitete Felder (Name, Anlagentyp,
  Ausbaugröße, Betreibername), bewahrt alle übrigen Daten inkl. unbekannter
  Legacy-Felder, Aufgaben, Besuche, Kontakte und Dokumentreferenzen.

## Sichtbarer Funktionsnachweis
Demo-Modus → Anlagen → Datenbankvorschau → Schreibtest mit fiktiven Anlagen.
Erst nach expliziter Betätigung wird der zusätzliche, vollständig getrennte
Namespace storage-test mit exakt drei synthetischen Anlagen initialisiert
(aktiver Testmarker mit festem Testdiscriminator, keine reale Quelldatei).
Er ist kein migrierter Arbeitsbereich, nimmt keine Legacy-Quelldaten auf
und wird nicht automatisch zurückgesetzt/überschrieben. Wiederöffnen
ist ohne Schreibzugriff möglich. Kein persönlicher oder bestehender Demo-Bestand
wird verändert oder kopiert. Kein Firebase und kein Server.
Der Editor zeigt die tatsächliche Revision, blockiert Doppelabsenden,
zeigt Erfolg erst nach Commit und erhält den Entwurf bei Fehler/Konflikt.
Bei manueller Rückkehr oder Wechsel werden ungespeicherte Test-Eingaben
abgefragt; globaler Navigationsschutz ist für die spätere App-Integration
noch nötig. Testbereich bleibt von den normalen Anlagenlisten getrennt;
Testdaten und Marker müssen bei R44.5 explizit in Backup-Policy und
Rückbau berücksichtigt werden. Keine automatische Löschung.

## QA
Node-Transaktionsmodell: Einzel-Write, No-op, stale Revision, doppelte
IDs, simulierter Abbruch, atomarer Mehrfachvorgang, unveränderte Fachfelder.
Chromium-CI: eine von 10.000 synthetischen Anlagen ändern, 9.999 weitere
Zeilen byte-/strukturgleich, No-op und abgelehnter Mehrfachkonflikt.
Außerdem echte UI-Bearbeitungsmaske im separaten Testbereich mit
unveränderter Legacy-Quelle sowie production/demo, Stale-Draft-Konflikt
und mobilem Viewport. Diese Prüfungen sind keine reale iPhone-Abnahme.

## Noch offen (R44.4b ff.)
Die bisherige Haupt-App nutzt weiterhin savePlants und lokale Arrays.
Der neue Writer ist zunächst in der isolierten Testmaske angebunden, nicht
an operative Stammdaten, Fachformulare, Besuchs-/Aufgaben-/Anfrageprozesse.
Vor einer Umschaltung:
1. Kernformulare und Besuchs-/Aufgaben-/Vertriebsaktionen auf explizite
   async Commit-Operationen mit Revision, Fehlerbehandlung und UI-Draft
   umstellen. Navigation bleibt ein rein lesender Zugriff.
2. Direktzugriffe sämtlicher übriger Leser/Writer (siehe R44.1/2-Inventar)
   auf gemeinsame Adapter/View-Queries migrieren; keine parallele Wahrheit.
3. Bestehende automatische Folgeaufgaben und Lookup-Ergebnisse als
   explizite fachliche Schreiboperationen behandeln, nicht als Rendering.
4. Löschungen erst mit Referenz-/Tombstone-Vertrag; große Imports mit
   separatem idempotentem Importverfahren. Kein stiller Fallback auf
   Legacy-Speicher nach Aktivierung.
5. Backup-/Restore-Vertrag, Demo-Isolation, Quota/Abbruch, Offline-Restart,
   vollständige Regression sowie reale iPhone-Abnahme und separate Freigaben.
Kein Merge, Deployment, Entfernen oder Aktivieren realer Legacy-Daten.
