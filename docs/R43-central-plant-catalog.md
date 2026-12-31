# R43 – Zentraler Anlagenkatalog (Testkandidat)
Stand: 31.12.2026 · Basis: 43083e1cb7b692bf9af85e0a629d5b03685578cc.
Kein Firebase, kein neuer Dienst, keine Datenmigration und kein Deployment.

## Nutzung
Anlagen → Importieren → Zentraler Anlagenkatalog. Der Katalog ist ein versioniertes,
gleichursprüngliches JSON-Asset (`assets/data/plant-catalog.json`). Die PWA enthält
drei fiktive Anlagen; deren Übernahme ist nur im bestehenden Demo-Arbeitsbereich möglich.
Die Vorschau übernimmt standardmäßig den aktiven Bundeslandfilter. Neue oder konfliktfrei
aktualisierbare Anlagen werden erst nach ausdrücklicher Bestätigung übernommen. Der
Statusfilter ist nur eine Anzeige; die Bestätigung bezieht sich auf den Bundeslandfilter.

Excel/CSV → Spaltenzuordnung → Import prüfen → Zentralen Katalog vorbereiten: erzeugt
einen **lokalen Entwurf** ohne Upload. Die Katalogprüfung erfolgt unabhängig von lokal
bestehenden Anlagen, aber mit denselben Zeilen-/Bundeslandregeln. Ungültige Zeilen,
ungeklärte Bundesländer und Dubletten blockieren die Katalogerzeugung. Es werden nur
Name, Typ, EW, Standortadresse, Bundesland, GPS und Betreibername übernommen.
Keine Kontakte, Kundennummern, Kundenstatus, Bestellinformationen, Notizen,
Mitarbeiterzuordnungen oder Namen der Quelldateien. Der Entwurf ist nicht automatisch
publizierbar; die öffentliche Test-PWA akzeptiert ausschließlich synthetische Kataloge.
Die reale Excel-Datei bleibt unangetastet.

## Datenvertrag und Konflikte
- Stabile Katalog-ID aus eindeutigem Quell-ID-Feld (bevorzugt), ansonsten aus normalisierter
  Anlagenidentität und Standort. Die SHA-256-Ableitung dient der ID-Bildung, nicht
  der Anonymisierung. Ohne Quell-ID können Adress-/Namensänderungen eine neue ID
  ergeben; potenzielle Dubletten werden blockiert und benötigen später eine überprüfte
  Zuordnung. Kein automatisches Verknüpfen alter lokaler Akten.
- Lokale Akten behalten ihre ID. Katalogbezug, Version und zuletzt übernommene
  gemeinsame Felder werden als `catalogMeta` gespeichert. Geänderte Felder werden
  nur bei neueren Versionen und unveränderter lokaler Basis (oder bereits gleichem
  Zielwert) übernommen. Leere zentrale Werte löschen keine lokalen Werte. Konflikt
  blockiert die ganze betroffene Anlage. Fehlende Einträge löschen nie lokale Akten.
- Originale Schreib-/Backup-/Revisionsprüfung bleibt maßgeblich; der bestehende
  Zeichen-Grenzwert 1,8 Mio. und Quota-Fehler gelten weiterhin. Regionale Auswahl
  dient der Begrenzung des Bestands, nicht der Aufhebung des kumulativen Limits.
- Der Service Worker enthält eine Offline-Basis. Nur vollständig validierte
  synthetische Kataloge werden separat gecacht; keine persönlichen Daten.
  Online ist der Abruf gleichursprünglich, offline gilt die letzte verfügbare Version.
  Es gibt keine automatische Synchronisierung individueller Daten.

## Freigabegrenzen
Nur synthetische Daten auf dem öffentlichen Feature-Branch. Für echte
Stammdaten braucht es eine gesondert zugriffsgeschützte Quelle und Datenfreigabe;
ein öffentliches GitHub-Pages-Asset ist dafür nicht geeignet.
Keine gemeinsame Produkt- oder Wissensdatenbank in diesem Paket.
Die Browserabnahme (einschließlich Demo-/Real-Wechsel, Offline-Neustart und iPhone)
steht aus, da der lokale Chromium-Binary fehlt. Kein Merge/Deployment bis
vollständige Regression und Geräteprüfung nachgewiesen sind.
