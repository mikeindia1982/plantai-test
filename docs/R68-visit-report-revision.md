# R68 – gespeicherte Besuchsberichte schützen

Basis: R67, Workflow #91, Versuch 2, 330/330 Tests und isoliertes Testdeployment erfolgreich. PC-A04/06 (VE/EE, RP-03/07/15).

- Gespeicherte Berichtsfassung ist auch beim erneuten Besuchsabschluss die Grundlage. Neuaufbau aus aktuellen Besuchsdaten nur nach ausdrücklicher Bestätigung; die bisherige Fassung bleibt bis zur erfolgreichen Speicherung unverändert.
- Abbruch und Escape bei bearbeiteten Eingaben verlangen Verwerfungsbestätigung; Speicherfehler lassen den Entwurf geöffnet.
- Vor Speicherung werden aktueller persönlicher/Demo-Arbeitsbereich, Anlagen-ID, Besuchs-ID und geladener Bericht geprüft. Wiederholung nach einer zwischenzeitlichen Änderung erfordert erneutes Öffnen. Keine Schreibfreigabe für Organisation/R44. Fehlerhafte lokale Berichtsmap oder widersprüchliche Zuordnung nicht überschreiben.
- Bei Abschluss wird geprüft, ob der betreffende Besuch weiterhin geöffnet ist und die lokale Besuchszwischenspeicherung nicht gerade fehlschlägt. Bericht und Besuch bleiben bereits bestehende separate Speicherpfade; keine neue Transaktions- oder Mehrgerätegarantie.
- Tests: drei Unit-Tests für Revision/Speicher/Scope und ein synthetischer Browsertest inklusive Abschluss, Reload und Fremdanlage. Benutzer startet Tests/Deployment. Keine Migration und keine PDF-Erweiterung.

