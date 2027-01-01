# R65 – Kommunikationsaktionen im Präsentationsbereich

Basis: R64 (13cebcd75f9faa44fd0f13146f739f465df87bb6), Workflow 87: 319/319 bestanden, Deployment übersprungen. Scope: PC-A08 / RP-09, ergänzend zur R63-Telefonbuchsicherung.

- Persönlicher Arbeitsbereich: Telefonnummern, E-Mail-Adressen und bestehende manuell bestätigte Kommunikation bleiben verfügbar. Keine automatische Versand- oder Gesprächsbestätigung.
- Demo/Organisation, isolierter Speichertest oder unbekannter/unlesbarer Workspace: Telefon- und Mailaktionen werden lokal nicht freigegeben. Stammdaten bleiben als Text, Aufgaben und Termine bleiben bearbeitbar. Die Prüfung erfolgt bei der Darstellung und erneut beim Auslösen. Blockierte Anrufe/Mailaufrufe erzeugen keinen Kommunikationsversuch.
- Gemeinsame Policy für Telefonbuch, Anlagenkopf, Stammdaten/Profile, Aufgaben-/Terminaktionen und bestehenden Mail-Client-Handoff. Keine Änderung der Datenmodelle, des Kommunikationsverlaufs, einer externen Integration oder produktiver Daten. Keine Änderung an Kalenderdateien, Outlook-Entwürfen oder Kartenaktionen in diesem Paket.
- Die UI-Schranke ist keine serverseitige Autorisierung. Historische App-Tabs, Gerätefreigabe und breitere Workspace-/Restore-Abnahme bleiben separate Gates.

## Abnahme
- Policy-Test für Personal-/Demo-/Org-/Test- und unbekannte Modi sowie unlesbaren Speicher.
- Darstellungstest für Kontakttext ohne externe Links in der Akte.
- Browserfixture mit fiktiver Anlage, Betreiber, Ansprechpartner, Termin und Aufgabe: persönliche Links und Aktionen erhalten; Demo-Links und Aktionen gesperrt; Versuch mit veraltetem UI erzeugt keine Aktivität; manuelle Übersicht und interne Bearbeitung bleiben zugänglich.
- Der Benutzer startet CI und Deployment separat. Kein externer Anruf, keine echte E-Mail, kein automatisches Deployment.
