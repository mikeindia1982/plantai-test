# R28 – Feldabnahme PlantAI (Testsystem)

Stand: 30.12.2026. Nur synthetische Anlagendaten. Kein produktiver Import, keine produktive Wiederherstellung und kein automatischer E-Mail-Versand.

## Ziel

Ein technisch erfahrener Außendienstmitarbeiter ohne CRM-Vorkenntnisse kann den durchgängigen Arbeitsablauf ohne zusätzliche Tabelle bedienen. Browser-Automation und reale Geräteabnahme werden getrennt dokumentiert.

## Automatisierte Regression

- Bestehende R20–R27-Tests unverändert weiterführen.
- Kommerzielle Formulare: Ablehnen des Verwerfens erhält Eingaben; ausdrückliches Verwerfen erzeugt keinen Datensatz.
- Mobiler Schnellzugriff: Bestellung, interne Anfrage, Kundenangebot, Bestand, Freitagsauswertung.
- Relevante Felder der Versorgungsdaten ein-/ausblenden.
- Testbreiten 320 und 390 CSS-Pixel; mindestens 44 CSS-Pixel hohe Schnellzugriffstasten.
- Offline-Browserablauf im isolierten Chromium; keine Aussage über Safari/WebKit oder echte iPhone-Geräte.

## Manuelle Abnahme nach freigegebenem, isoliertem Test-Deployment

Testperson, Datum, Build-SHA, Gerät, iOS-Version, Browser/Standalone-PWA, Netzwerkzustand und Ergebnis pro Prüfschritt dokumentieren.

| Nr. | Prüfschritt | Abnahmekriterium |
|---|---|---|
| 1 | Startseite in Safari öffnen, gegebenenfalls zum Home-Bildschirm hinzufügen | Startseite und Navigation erreichbar, isolierter Test-Ursprung bestätigt |
| 2 | Synthetische Anlage anlegen, GPS optional erlauben oder manuell eingeben | Nur notwendige Pflichtfelder; Abbruch der Standortfreigabe erlaubt |
| 3 | Anlage öffnen, Besuch starten, Problem und Laborversuch dokumentieren | Anlagenbezug korrekt, Wiederaufnahme ohne Verlust |
| 4 | Betriebsversuch und Fällmittelvergleich berechnen | Nachvollziehbare Werte; unbekannte Daten nicht erfunden |
| 5 | Anfrageentwurf speichern, schließen, erneut öffnen | Produktpositionen und Bemerkung erhalten; kein Versandstatus |
| 6 | Bestätigte Direktbestellung dokumentieren | Tatsächliche Menge, Nachweis und Bestelldatum; keine doppelte Angebotsanlage |
| 7 | Bestand erfassen und dokumentierte Lieferung zuordnen | Bestellpunkt und Reichweite; keine Doppelzählung |
| 8 | Freitagsauswertung öffnen und Zeitraum wählen | Bestätigte Bestellmenge einmal gezählt, Forecast separat |
| 9 | Ungespeicherte Eingabe in Anfrage, Angebot, Bestellung, Vertrag oder Versorgung ändern; Start, Anlagenwechsel und Browser-Zurück testen | Ablehnen erhält Eingabe; ausdrückliches Verwerfen entfernt nur ungespeicherte Änderungen |
| 10 | Netz trennen, Anwendung neu öffnen, gespeicherte Anlage erneut aufrufen | Offline gespeicherte Daten verfügbar; keine Behauptung über Online-Dienste |
| 11 | Hochformat, Querformat, Bildschirmtastatur und Scrollen prüfen | Bedienbare Eingaben, keine verdeckten Aktionen, Start jederzeit erreichbar |
| 12 | PDF über Browser-Druckdialog prüfen, Mailvorlage nur mit Testadresse prüfen | Kein unbeabsichtigter Versand; PDF-Ausgabe manuell bestätigt |

## Grenzen

Die neue Schutzlogik schützt die eingebundenen kommerziellen Formulare bei den vorgesehenen Navigationsaktionen. Sie ersetzt weder eine automatische dauerhafte Entwurfsablage für alle Formulare noch eine Garantie gegen Betriebssystem-Abbruch, Browser-Speicherbereinigung oder Mehrgeräte-Konflikte. Reale Geräteabnahme, Zugriffsrechte, produktive Sicherung/Wiederherstellung und zentrale Synchronisierung bleiben separate Arbeitspakete. Testergebnisse erst nach tatsächlichem Lauf eintragen.
