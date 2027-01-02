# R72b – Vertriebs-UX
Basis: R72, Commit 151eb2b308f2d80e46297bf7d56cab57a7921414 (Workflow #98, 349 bestandene Tests).
- Interne Anfrage: Produkte und Mengen → Details → Prüfung. Explizite Produktauswahl, fokuserhaltende Suche, mehrere Positionen, Empfänger und optionale Angaben in aufklappbaren Bereichen, Entwurf jederzeit. Mailvorlage erst auf der Prüfseite; kein automatischer Versand.
- Direktbestellung, Bestellbestätigung und Kundenangebot: klare Gruppierung, Produktsuche, Live-Mengen-/Wertvorschau, Zusatzdaten aufklappbar, Eingabefelder für Smartphone. Bestätigte Bestellungen weiterhin geschützt; weder Preisfindung noch Bestell-/Stornologik geändert.
- Bericht: Zeitraumsteuerung mit sichtbarem aktivem Bereich und manuellem Datum, zusätzliche Filter aufklappbar, vier primäre Kennzahlen und separate Brutto-/Storno-Brücke. Dieselben Daten und Tabellen im Druckbericht, keine neue Synchronisierung.
- Cache-Bump und gemeinsame responsive Styles; R25/R26/R72 Browser-Szenarien um UX-Assertions erweitert.
- Abnahme nach manuellem Workflow: Suche tippen, mehrere Positionen hinzufügen, Details und Entwurf wieder öffnen, Bestellung inkl. Tankwagen und optionalem Preis, Bericht nach Mitarbeiter/Produkt/Zeitraum sowie Druck/PDF. Darstellung insbesondere bei 320/390 px und am Desktop kontrollieren.
- Nur statische Syntax- und Versionsprüfung vor Commit. Browser- und Regressionstests und Deployment durch Anwender; visuelle Geräteabnahme steht aus.
