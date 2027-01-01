# R66 – Manuelle Gesprächserfassung / Wiedervorlage

Basis: R65 (b398d4aebe3b64b2c5ba5bb6c607e3ec62d70076), Workflow 89: 322/322 bestanden, Deployment übersprungen. Scope: PC-A08 / RP-09.

- Kommunikation, Telefonbuch und Zeitleiste der Anlagenakte öffnen den lokalen Gesprächseditor. Keine automatische Anruflistener-, Telefon-, Mail- oder Betriebssystemintegration. Anlage explizit gewählt oder aus angeklicktem Kontakt/Akte übernommen; Ansprechpartner optional, kein neuer Kontaktstamm.
- Eingehend/ausgehend und tatsächliches Ergebnis werden manuell gewählt. Notiz optional, Datum verpflichtend, Uhrzeit optional. Gesprächsdatum ist getrennt von Erfassungszeitpunkt; kein erfundener Uhrzeitwert. Historie und Aktivitätsauswertung verwenden bei manuellen Einträgen das Gesprächsdatum, alte Ereignisse unverändert.
- Optionaler Wiedervorlagetermin ab heute erstellt genau eine offene, per Kommunikations-ID verknüpfte Vertriebsaufgabe im selben Anlagen-Speichervorgang. Keine automatisch zugewiesene Telefonnummer (ein frei erfasster Name darf nicht versehentlich als gespeicherter Kontakt behandelt werden). Bei Fehler Rückfall auf vorherigen Speicherstand in der Ansicht und Erhalt der Eingaben; kein automatischer externer Versand.
- Lokal in persönlichem oder isoliertem Demo-Arbeitsbereich; neue Schreibfunktion nicht im R44-Speicherharness oder in der Organisationsvorschau freigegeben. Bei geändertem Workspace im geöffneten Tab wird Eintrag blockiert; bestehende Speicherrevisionsprüfung bleibt aktiv. R65-Ausgangssperren bleiben erhalten. Keine Migration, Freigabe von Cloud, produktive Nutzung oder tatsächliche Kommunikation.
- Optik: vorhandenes Formsystem, letzte fünf manuelle Notizen nach Erfassungszeit, vollständige Anlagenzeitleiste. Keine zusätzliche Kundendatenbank.

## Testplan

Pure Eingabevalidierung, Datum/Kennzahlen, atomar vorbereitete Folgeaufgabe und manuelle Herkunft. Isolierter Browsertest mit ausschließlich fiktiver Anlage: Kontakt-vorbelegte Eingaben, synthetischer Speicherfehler mit unverändertem Primärbestand und erhaltenem Entwurf, Doppelklickschutz beim Wiederholen, Persistenz und Zeitleiste über Reload, keine Änderung weiterer Akte, geänderter Workspace blockiert. Bestehende Browserregression bleibt unverändert. CI und Deployment startet der Benutzer separat. Geräte-/Produktivfreigabe bleibt eigener Schritt.
