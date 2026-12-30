# R30 – UX-Gesamtabnahme

Stand 30.12.2026. Nur synthetische Daten auf der öffentlichen Testumgebung. R29 bleibt live, bis ein neuer Build bewusst veröffentlicht wird.

## Implementierter Umfang

- Startseite: Angebote anfordern, tatsächliche Bestellungen erfassen, Termine anlegen, Telefonbuch, Besuch starten/fortsetzen. Explizite Auswahl der Kundenanlage vor dem Vorgang.
- Telefonbuch verwendet vorhandene Ansprechpartner sowie Betreiber-Kontakte; lokale Suche, tel-/mailto-Links. Öffnen wird protokolliert, das Ergebnis wird manuell bestätigt. Optionale Notiz und deduplizierte Wiedervorlage.
- Bestätigte Aktivitäten in Anlagenhistorie und lokaler Freitagsauswertung; keine Gesprächsaufzeichnung, kein Zugriff auf externe Telefon- oder Mailprotokolle.
- Besuchsrhythmus: Median der letzten bis zu sechs Abstände aus mindestens drei abgeschlossenen unterschiedlichen Besuchstagen. Manueller Zielrhythmus optional. Keine erfundene Frequenz bei unzureichender Historie.
- Tourenvorschlag: Priorität aus dokumentiertem Rhythmus, Aufgaben, historischen Befunden, Versuchen, Angebotsstatus und vorhandenen Versorgungshinweisen. Einmaliger optionaler GPS-Start oder gespeicherte Anlage. Luftlinienheuristik, anpassbare Schätzparameter, Zeitfenster und Fixtermine. Keine automatischen Zusagen, keine Hintergrund-Ortung, keine automatische Speicherung ohne ausdrückliche Auswahl und Bestätigung.
- Einheitliche helle Oberfläche mit dunkelblauer Navigation, responsiven Schnellzugriffen, Einsatzcockpit vor administrativen Daten, einklappbarer Kundenstatuspflege. Dokumentierte EW-Belastung und validierte Bestandsprognose grafisch dargestellt.
- PWA-Einstieg, CSS und geänderte Module im Precache versioniert.

## Gemeinsame Abnahme

1. Vollständigen CI-Workflow zunächst ohne Deployment starten. Sechs zusätzliche Planungs-/Aktivitätstests sowie erweiterter Chromium-Browsertest; Ziel 218 Tests ohne Fehler, Skip oder Abbruch.
2. Nach erfolgreicher CI: Veröffentlichung nur über vorhandenen R29-Test-only-Freigabeweg. Browsercache-Update prüfen. Kein produktiver Import.
3. Desktop 1365px, iPhone 320/390px und echtes iPhone Safari/Standalone: Schnellzugriffe erreichbar, keine horizontale Überbreite, sichtbare aktive Navigation, Formularabbruch ohne Datenverlust.
4. Angebot, Direktbestellung, Termin und Besuch für explizit gewählte Testanlage; gespeicherte Daten prüfen. Keine echten Mails versenden.
5. Kontakte verschiedener Anlagen suchen; mit synthetischen Kontakten Anruf-/Mailaufruf dokumentieren, Ergebnis nachtragen, eine Wiedervorlage erzeugen, Historie und Auswertung abgleichen. Abgebrochene/nicht bestätigte Kontakte nicht als erfolgreiche Kommunikation zählen.
6. Besuchsrhythmus mit 0, 1, 2 und mindestens 3 abgeschlossenen Besuchstagen, abweichendem Zielrhythmus, geplantem und abgesagtem Termin prüfen.
7. Tour mit Zeitbudget, GPS/Anlagenstart, fehlenden Koordinaten, Fixterminen und Konflikten prüfen. Vorschlag erst durch Bestätigung speichern; bereits vereinbarte Termine unverändert. Route separat prüfen, keine echten Kunden kontaktieren.
8. Vorherigen R28-Abnahmeplan zusätzlich vollständig durchführen.
9. Auf dem iPhone Offline-Neustart, sichtbare lokale Daten, Touch-Ziele, Tastatur, Querformat und Navigation prüfen. Reale Gerätebefunde von Chromium unterscheiden.

## Grenzen / zurückgestellt

- Keine genaue Straßenfahrzeit, Verkehrslage, Rückfahrt oder Öffnungszeitenmodellierung. Google Maps erst nach explizitem Öffnen; Standortpunkte werden dann an den externen Dienst übergeben.
- Kein serverseitiges Tracking, keine zentralen Rollen oder Team-Synchronisation. Mitarbeitername ist in älteren Kommunikationsdaten keine stabile Identität.
- Designsystem ist eine erste gemeinsame helle Gestaltung; keine vollständige visuelle Abnahme jeder Fachrechnerseite. Weitere technische Diagramme, Produktbildserie und Dark Mode werden nach der visuellen Pilotabnahme separat priorisiert.
- Keine produktive Wiederherstellung, Migration, Löschung oder Änderung von Firebase.
- Tests und Veröffentlichung werden erst nach tatsächlichem Workflow-Lauf als erfolgreich dokumentiert.
