# R68 – gespeicherte Besuchsberichte schützen

Basis: R67, Workflow #91, Versuch 2, 330/330 Tests und isoliertes Testdeployment erfolgreich. PC-A04/06 (VE/EE, RP-03/07/15).

- Gespeicherte Berichtsfassung ist auch beim erneuten Besuchsabschluss die Grundlage. Neuaufbau aus aktuellen Besuchsdaten nur nach ausdrücklicher Bestätigung; die bisherige Fassung bleibt bis zur erfolgreichen Speicherung unverändert.
- Abbruch und Escape bei bearbeiteten Eingaben verlangen Verwerfungsbestätigung; Speicherfehler lassen den Entwurf geöffnet.
- Vor Speicherung werden aktueller persönlicher/Demo-Arbeitsbereich, Anlagen-ID, Besuchs-ID und geladener Bericht geprüft. Wiederholung nach einer zwischenzeitlichen Änderung erfordert erneutes Öffnen. Keine Schreibfreigabe für Organisation/R44. Fehlerhafte lokale Berichtsmap oder widersprüchliche Zuordnung nicht überschreiben.
- Bei Abschluss wird geprüft, ob der betreffende Besuch weiterhin geöffnet ist und die lokale Besuchszwischenspeicherung nicht gerade fehlschlägt. Bericht und Besuch bleiben bereits bestehende separate Speicherpfade; keine neue Transaktions- oder Mehrgerätegarantie.
- Tests: drei Unit-Tests für Revision/Speicher/Scope und ein synthetischer Browsertest inklusive Abschluss, Reload und Fremdanlage. Benutzer startet Tests/Deployment. Keine Migration und keine PDF-Erweiterung.


## Korrektur nach Workflow #92

331/334 bestanden; alle vier R68-Fälle bestanden. App-Einstiegsrevision und Precache-Revision waren nicht synchron, zwei bestehende Versionsprüfungen schlugen deshalb fehl. Der Academy-Browsertest griff nach dem Offline-Reload zu früh auf Navigation zu. App-Einstieg und Cache auf dieselbe neue R68-Fix-Revision gesetzt; Academy-Test wartet auf passenden Precache, neuen Dokument-Boot, initialisierte Navigation und prüft tatsächliche Rückkehr zum Startbildschirm. Keine Abschwächung oder Skip von Tests. Neuer Workflow durch Benutzer auszulösen.
