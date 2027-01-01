# R71 – Besuchsbezogene Folgeaufgaben

Ausgangspunkt: R70, Commit 329177001dae61cf50624f521ebe37159a8b9f7c, Workflow #95 (343/343 Tests bestanden).

## Änderung
- Ein abgeschlossener Vor-Ort-Besuch lässt sich in der Anlagenhistorie oder im Besuchsmodus zur Nachbereitung erneut öffnen. Die Historie zeigt offene und erledigte Aufgaben anhand der bestehenden sourceVisitId (nur innerhalb derselben Anlage).
- Aus einem gespeicherten, freigegebenen Bericht kann der vorhandene Aufgaben-Dialog direkt geöffnet werden. Ungespeicherte Berichtsänderungen oder geänderte Berichtsfassungen blockieren den Übergang.
- Vorschläge und freie Aufgaben bleiben am ursprünglichen Besuch und Ansprechpartner nachvollziehbar. Auch Folgeaufgaben einer Aufgabe erben die Besuchszuordnung.
- Ergebnis und Folgeaufgabe werden getrennt im bestehenden Anlagen-Datensatz gespeichert. Bei Speicherfehler wird die jeweilige Änderung im Arbeitsspeicher zurückgesetzt, der Dialog bleibt offen. Identische noch offene manuelle Folgeaufgaben zum selben Vorgang mit gleichem Titel und Fälligkeit werden abgewiesen; unterschiedliche Aufgaben weiterhin möglich. Während des Speicherns sind Bedienelemente gesperrt.
- Kein neues Schema, keine Speicherung im PDF oder in der Berichtsrevision, keine automatische E-Mail/Termin-/Angebotserstellung. Die bestehende Terminplanung bleibt manuell. Neue Einstiegspunkte nur im unveränderten persönlichen/Demo-Arbeitsbereich; bestehender Abschlussdialog auch im isolierten R44-Test.

## Abnahme
Ein neuer isolierter Chromium-Regressionstest prüft Bericht-zu-Aufgabe, Entwurfsschutz, Arbeitsbereichswechsel, fehlerhafte Ergebnisspeicherung und Aufgabenanlage, Wiederholung, Zuordnung bei gleichen Besuchs-IDs in zwei fiktiven Anlagen, Statusübersicht, Wiederaufruf nach Reload und unveränderte Berichtsmappe.
Tests und Pages-Deployment werden ausschließlich vom Anwender angestoßen. Kein Produktiv-Rollout und keine Aussage zur endgültigen Geräte-/Pilotfreigabe.
