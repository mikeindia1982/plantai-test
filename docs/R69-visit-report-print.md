# R69 – A4-Druck-/PDF-Ansicht gespeicherter Besuchsberichte

Basis: R68-Fix, Workflow #93 Versuch 2 (334/334, isoliertes Testdeployment). PC-A06, RP-07/RP-15.

- Bericht in seiner Anlagenakte öffnen; nur freigegebene gespeicherte Revision erhält „PDF / Drucken“. Ungespeicherte Eingaben oder zwischenzeitlich geänderte Fassung zuerst speichern bzw. erneut öffnen.
- Lokaler, eigenständiger A4-Druckentwurf in neuem Tab; Titel, Anlagen-/Besuchsbezug, gespeicherte Metadaten, Revision, Abschnitte und ausschließlich referenzierte lokal vorhandene Rasterfotos. Fehlende/ungeeignete Fotos sichtbar markieren; Texte HTML-escapen. Keine Netzwerkressourcen und keine externe Wirkung. Demo deutlich kennzeichnen; interne Inhalte vor Weitergabe prüfen.
- Browser-Druckdialog erzeugt bei Wahl „Als PDF speichern“ die Datei. Kein automatischer Dateidownload, keine automatische Ablage in Dokumentenzentrale, keine Mail, kein unveränderliches PDF-Archiv; die bereits gespeicherte Berichtsfassung bleibt unverändert wiederöffnbar. PDF-Archiv/Zuordnung und reale Safari/iOS-Druckprüfung bleiben separat offen.
- Tests: drei Unit-Tests (Zuordnung, HTML-Sicherheit, Fotos/Status), isolierter Browserfall mit gespeicherter Demo-Fassung, Sperren bei veralteter/ungespeicherter Fassung, Offline-Blob und PDF-Rendering via Chromium. Keine eigenen Test-/Deployment-Auslösungen; Mirco startet CI.

