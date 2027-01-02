# R72 – Bestellmengen und Vertriebscontrolling

Ausgangspunkt: R71, Commit 4b6142a442653dad2d5cc51503553a89ca94aeba; Workflow #96, Versuch 2 (344/344 bestanden).

## Fachlicher Umfang
- Startseite (persönlicher Arbeitsbereich): bestätigte Bestellmengen anstelle tatsächlich gelieferter Mengen, getrennt nach bestellt vor Storno, Storno und bestellt nach Storno; Tankwagen, erstellte Kundenangebote und bekannter Bestellwert im Kalenderzeitraum bis heute. Woche (Montag–Sonntag), Monat, Jahr. Alte Bestell-/Lieferpositionen ohne bestätigte Bestellaufnahme werden ausgeschlossen.
- Bericht: Arbeitswoche Montag–Freitag als Freitagsvoreinstellung, vorherige Arbeitswoche, Kalenderwoche, Monat, Jahr und freie Datumsauswahl. Mitarbeiter-, Anlagen-, Produkt- und bestehender Regionsfilter. Mitarbeiterübersicht inklusive Personen mit ausschließlich erstellten Angeboten; Produktübersicht je Mitarbeiter.
- Ein nummeriertes Kundenangebot je Anlage zählt trotz mehrerer Positionen einmal. Widersprüchliche Mitarbeiter-IDs innerhalb derselben Angebotsnummer und Berichtsspanne werden nicht einem einzelnen Mitarbeiter zugerechnet. Die Mitarbeitersummen der Angebotszahlen sind damit additiv (inklusive nicht zugeordneter Gruppe). Kein Zählen von Angebotsanfragen als erstellte Angebote.
- Nur bestätigte Auftrags-Snapshots zählen Bestellungen; das tatsächliche Bestelldatum und das separate Stornodatum sind maßgeblich. Eine spätere Lieferung erzeugt keinen erneuten Auftrag. Vertragliche Prognosen und Kommunikationsaktivität bleiben separat.
- Bestellwert = bestätigte kg × zu dem Zeitpunkt gespeicherter €/kg-Preis, mit separatem Stornoabzug. Fehlende Preise ergeben unbekannten Wert, bekannte Teilwerte werden ausdrücklich gekennzeichnet (auch bei 0 EUR). Kein fakturierter Umsatz, keine Marge und keine automatische Preisbestimmung. Bestellwertkennzahlen sind nicht ERP-abgestimmt.
- Lokale A4-Druckansicht im Querformat, Mitarbeiter- und Produktzusammenfassungen sowie Filter/Zeitraum/Erstellungszeit. Keine Einzelkundenpreise oder Bestellreferenzen in der Druckübersicht; Einzelpositionen im persönlichen Bericht weiterhin zugänglich. Kein automatischer Versand.

## Datenschutz und Grenzen
Keine neue Datenbank, kein Schemawechsel, keine produktive Rollenfreigabe, kein zentraler Teamdatenbestand und keine Synchronisierung. Die realen Berichte sind nur im bekannten persönlichen Arbeitsbereich verfügbar, nicht im Demo- oder R44-Testbereich. Die Auswahl eines Mitarbeiters ist keine Zugriffsberechtigung. Testdaten sind ausschließlich synthetische Fixtures im isolierten Browser. ERP-/Excel-/Mail-Import, zentrale Preislisten mit Mengenstaffeln/Rabatten/Lieferverträgen und zentrale Rechte sind getrennte Zielbausteine, nicht Bestandteil dieser Änderung.

## Geplante Abnahme
Vier zusätzliche Kernregressionen zu Periodengrenzen, Angebots-/Mitarbeiterzuordnung, Mengen/Storno/Preisabdeckung und Scope. Ein isolierter Browser-Regressionstest prüft Dashboard, Berichtsfilter, Druckinhalt, unbekannte Preise, fehlende Legacy-Snapshots und Scope-Wechsel. Syntaxprüfung der geänderten JS-Dateien erfolgt vor Commit; Testausführung und Testdeployment ausschließlich durch den Anwender.
