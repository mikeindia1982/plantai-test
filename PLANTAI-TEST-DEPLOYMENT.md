# R29 – Freigabe der bestehenden reinen Pilotumgebung

Stand: 30.12.2026. **Gültiger aktueller Freigabeweg.** Der Eigentümer hat erklärt, dass die bisherige Anwendung nicht im Alltag verwendet wird und ihr Datenbestand leer ist. Die bisherige Pages-Adresse soll als reine Pilotumgebung weiterverwendet werden. Es werden keine Browserdaten gelöscht, keine Produktivdaten migriert und keine Firebase-Schreibmodule aktiviert. Die historische Dokumentation unten beschreibt den früheren separaten Testaufbau.

## Test-only-Freigabe

Vorgesehenes Ziel: https://mikeindia1982.github.io/plantai-test/

- Die Freigabe gilt nur für synthetische Testdaten. Die Website und das Repository sind nicht als geschützter Produktivbetrieb freigegeben.
- Vor der manuellen Bestätigung prüfen, dass **keine produktiv genutzte Anwendung oder produktiven Browserdaten auf derselben Origin** (https://mikeindia1982.github.io) liegen. Eine andere Repository-Unterseite allein isoliert Browserdaten nicht.
- GitHub Pages muss auf GitHub Actions eingestellt sein. Der Workflow ist manuell und auf das Repository `mikeindia1982/plantai-test`, Branch `test-deploy`, beschränkt.
- Im Workflow *PlantAI test PWA* die Eingaben `deploy` und `confirm_test_only` bewusst aktivieren. Beide sind standardmäßig aus. Der vollständige Regressionstest und PWA-Build müssen vor der Veröffentlichung erfolgreich sein.
- Der Release-Job prüft die tatsächlich von GitHub Pages konfigurierte HTTPS-Zieladresse einschließlich Pfad. Ein gleich-originiger Eintrag in `PLANTAI_PRODUCTION_ORIGIN` sperrt auch im Test-only-Modus die Veröffentlichung. Einen veralteten Eintrag erst nach Bestätigung der Stilllegung in den Repository-Variablen korrigieren oder entfernen; keine anderen Produktivkonfigurationen ändern. Ein widersprechender `PLANTAI_TEST_ORIGIN` sperrt ebenfalls.
- Für späteren parallelen Produktivbetrieb bleibt der bisherige separate-Origin-Modus mit `PLANTAI_ISOLATION_CONFIRMED=true` und unterschiedlichen Test-/Produktiv-Origins erhalten. In diesem Modus bleibt `confirm_test_only` aus.

Nach erfolgreichem Deployment: veröffentlichten Commit, tatsächliche URL, PWA-Start und Offline-Neustart überprüfen. Reale Geräteabnahme anhand von [R28_FIELD_ACCEPTANCE.md](docs/R28_FIELD_ACCEPTANCE.md). Keine echte Kundeninformation oder vertrauliche Dokumente in der öffentlichen Pilotumgebung verwenden.

Die CI-Ergebnisse des neuen Release-Gates und die Live-Veröffentlichung werden erst nach dem tatsächlichen Workflow-Lauf bestätigt.

---

# PlantAI by VTA – Test-Deployment-Vorbereitung

Stand: 1. Dezember 2026

## Status

**Noch nicht veröffentlicht.** Der vorbereitete lokale Branch heißt `test-deploy`; seine Basis ist `334d579` (einschließlich der zuvor gesicherten Anlagenübersicht `a7f326f` und Navigation `cde5520`). Der genaue Stand ist der Commit, der diesen Bericht enthält. Dashboard, Navigation und Anlagenübersicht bleiben enthalten. Das Zielrepository `mikeindia1982/plantai-test` wurde noch nicht erstellt oder beschrieben.

Die hier verfügbare GitHub-Anbindung bietet keine Funktion zum Erstellen eines Repositories; die GitHub-CLI und für die lokale API-Nutzung bereitgestellte Token sind nicht vorhanden. Der Zugriff auf ein vorhandenes Zielrepository konnte nicht bestätigt werden. Keine Credentials wurden ausgelesen. Weder Produktivrepository noch Firebase wurden verändert.

## Testversion und Isolation

- Das Webmanifest führt `PlantAI by VTA – Test` mit eigenem relativen `id`, `scope` und `start_url`. Die Kopfzeile und der Browsertitel kennzeichnen den Test; das bestehende VTA-Logo und die vorhandenen Icons bleiben erhalten. Ein eigenständiges neues PlantAI-Logo war im Ausgangsstand nicht vorhanden.
- Der Service Worker nutzt `plantai-test-` als Cache-Präfix und sucht nur in seinem eigenen Cache. Die Installation benötigt eine **andere HTTPS-Origin** als die Produktivversion: Unterschiedliche Pfade auf demselben `github.io`-Host trennen weder `localStorage` noch IndexedDB. Manifest und Worker-Scope alleine genügen nicht.
- Firebase ist im Testbranch deaktiviert und seine Projektkonfiguration leer. Die Firebase-Anlagenmigration und Aufgaben-Sync-Module werden nicht geladen und sind im PWA-Artefakt ausgeschlossen. Der native Auth-Pfad respektiert den deaktivierten Schalter. Es gibt keinen Firebase-Login und keine Cloud-Synchronisation; das ist ein lokaler Testbetrieb, kein serverseitiger Zugriffsschutz.
- **Keine echten Kundendaten in diese Testversion eingeben oder importieren:** Der lokale Testzugang hat keine Benutzerauthentifizierung, Browserdaten verbleiben geräte-/originlokal, und die bekannten Kapazitäts- und Backup-Lücken bestehen. Ein privates Repository bedeutet nicht automatisch eine private Pages-Website. Die Demo-/Produktivtrennung innerhalb derselben Origin ist für IndexedDB-Dokumente nicht vollständig nachgewiesen.

## Build und Tests

- Lokaler PWA-Build `node scripts/build-test-pwa.mjs` erfolgreich; das Artefakt wurde in einem isolierten Session-Verzeichnis erstellt. Ausgeschlossene Firebase-Schreibmodule wurden im Artefakt überprüft.
- iOS-Webbundle `npm run native:build` erfolgreich; kein nativer iOS-Geräte- oder Xcode-Test. Das native Bundle wurde nicht veröffentlicht.
- 59 automatisierte Tests bestanden, keiner fehlgeschlagen oder übersprungen; Browserregression gegen das gebaute Artefakt einschließlich Offline-Neustart, Anlagenliste, Navigation und Formularschutz. In diesem Testlauf wurden keine Firebase-/Firestore-/Firebase-SDK-Netzwerkanfragen beobachtet. Dies ist kein Nachweis für alle möglichen Nutzerpfade.
- GitHub Actions, GitHub Pages, ein öffentliches HTTPS-Ziel, echte Anmeldekonten sowie physische Mobilgeräte wurden nicht getestet. Externe Karten und PDF.js sind weiterhin von vorhandenen Einschränkungen betroffen.

## Workflow und Voraussetzungen vor Deployment

Der Workflow [.github/workflows/pwa-pages.yml](.github/workflows/pwa-pages.yml) läuft nur manuell und nur für `mikeindia1982/plantai-test` auf `test-deploy`. Er testet und baut vor einem Deployment. Das Deployment ist standardmäßig aus und erfordert sowohl den manuellen Eingabewert `deploy` als auch die Repository-Variable `PLANTAI_ISOLATION_CONFIRMED=true`. Vor `deploy-pages` vergleicht er die tatsächlich für Pages konfigurierte HTTPS-Origin mit `PLANTAI_TEST_ORIGIN` und `PLANTAI_PRODUCTION_ORIGIN`; sie müssen explizit gesetzt und verschieden sein. Das Environment `plantai-test` sollte zusätzlich mit erforderlicher Freigabe und Branchschutz konfiguriert werden.

Vor einem tatsächlichen Push und Deployment:

1. Privates Zielrepository und Zugriff gesondert bereitstellen; GitHub-Pages-Verfügbarkeit für dessen Tarif und Sichtbarkeit prüfen. Der Workflow ist per `workflow_dispatch` nur nutzbar, wenn GitHub ihn auf dem Default-Branch kennt; für dieses separate Repository kann `test-deploy` als Default-Branch dienen. Kein Push zum Produktivrepository.
2. Separaten HTTPS-Host festlegen, der sich tatsächlich in Schema, Host oder Port von der Produktiv-Origin unterscheidet. Pages-Domain konfigurieren; DNS, Zertifikat, tatsächliche Origin und Service-Worker-Scope unabhängig prüfen. Eine bloße andere Repository-URL unter derselben Pages-Origin ist nicht ausreichend.
3. Zugriffsschutz des veröffentlichten Hosts klären; GitHub Pages kann öffentlich erreichbar sein. Keine produktiven Daten oder echten Zugangsdaten ohne geeignetes Schutz- und Sicherungskonzept.
4. Repository-Variablen und geschütztes Environment setzen, ausschließlich nach dokumentierter Prüfung der Isolation. Workflow zunächst **ohne Deployment** starten und Ergebnis sowie bereitgestelltes Artefakt kontrollieren. GitHub-Hosting- und Berechtigungsfehler beheben, ohne Produktivkonfiguration zu ändern.
5. Erst nach ausdrücklicher Bestätigung der Isolation den manuellen Deployment-Schritt aktivieren. Danach tatsächliche URL, Firebase-Netzwerkzugriffe, PWA-Scope, Offline-Neustart und Browserdatenisolation über beide Origins getrennt prüfen; keine bestehenden Daten migrieren oder überschreiben.

Weitere Speicher- und Wiederherstellungsrisiken: [STORAGE-AUDIT-0.12.1.md](./STORAGE-AUDIT-0.12.1.md).
