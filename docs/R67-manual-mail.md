# R67 – manuelle E-Mail-Dokumentation

Basis: R66, Workflow #90 (326 bestandene Tests, isolierte Test-PWA).

- Bestehenden Erfassungsdialog um Kanal Telefon/E-Mail erweitert; Zugang über Telefonbuch, Kommunikation und Anlagenzeitleiste.
- Eingehende E-Mail: explizite Bestätigung „E-Mail erhalten“. Ausgehend: „Versand bestätigt“ oder „Nicht versendet“. Kein automatisches Tracking, kein Postfachzugriff, kein Versand.
- Anlage, Ansprechpartner, tatsächlicher Tag, optionale Uhrzeit, optionaler Betreff (240 Zeichen), Notiz und optional eine verknüpfte Wiedervorlage. Kanal-/Richtungswechsel verlangen eine erneute Ergebnisbestätigung.
- Bestehende persönliche/Demo-Speichergrenzen, Guard, atomare Speicherung und Rückabwicklung bleiben erhalten. Keine Freigabe für Organisationsvorschau oder R44-Speicherharness, keine Migration.
- Aktivitäten nach tatsächlichem Datum und Mitarbeiter; getrennte Kennzahlen für bestätigten Versand und erhaltene E-Mails. Bestehende Telefon- und Versandbestätigung bleibt unverändert.
- Tests: drei Unit-Tests (Validierung, Wiedervorlage, Kennzahlen), ein Browser-Test mit synthetischen Daten und Reload. Tests/Deployment werden durch Mirco ausgelöst.

