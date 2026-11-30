# Storage Capacity & Data Integrity Audit

Stand: 30. November 2026 · Branch `redesign` · Arbeitsstand einschließlich nicht committeter Anlagenübersicht.

## Zusammenfassung

**Bewertung: Handlungsbedarf vor dem Einsatz mit großen Beständen.** Anlagen einschließlich Besuchen und Fotos liegen als ein einziges JSON-Array in `localStorage`. Bei nahezu jedem Speichern werden der gesamte Bestand serialisiert und die vorherige Fassung zusätzlich unter einem Backup-Schlüssel abgelegt. Dadurch ist die verfügbare Kapazität deutlich kleiner als die für IndexedDB angezeigte Origin-Quota; Fotos verschärfen das Problem erheblich.

Der Fehler eines einzelnen `localStorage.setItem` lässt im getesteten Chromium den bisherigen Wert unverändert. **Der gesamte Anwendungsvorgang ist dennoch nicht atomar:** Änderungen im Speicher, Backup, Anlagen, Profil, Produkte, Dokumentdateien und Cloud-Operationen werden separat geschrieben. Nicht überall wird ein Fehlschlag vor Navigation oder Folgeschritten ausgewertet. Noch nicht gespeicherte Änderungen können nach einem Neustart verloren gehen; eine vollständige Wiederherstellung allein aus der aktuellen „Gesamtsicherung“ ist nicht möglich.

IndexedDB ist als lokale Datengrundlage für einzelne Anlagen, Berichte und Binärdateien sinnvoll. Dies erfordert jedoch eine separat freizugebende Architektur, belastbare Sicherung, Wiederherstellung und schrittweise Migration. **Dieser Audit führt keine Migration und keinen Architekturumbau aus.**

## Umfang und Methode

- Statische Prüfung des aktuellen Arbeitsbaums; insbesondere [app.js](./js/app.js), [database.js](./js/db/database.js), [document-repository.js](./js/repositories/document-repository.js), [demo-workspace.js](./js/demo-workspace.js), [firebase-plant-migration.js](./js/firebase-plant-migration.js), [firebase-task-sync.js](./js/firebase-task-sync.js), [firebase-task-global-view.js](./js/firebase-task-global-view.js) und [firestore.rules](./firestore.rules).
- Synthetische Messungen in einem separaten, neu angelegten Chrome-Profil auf `127.0.0.1:5501`; keine produktiven Browserdaten, Kundenkonten oder Firebase-Projekte wurden ausgelesen oder verändert. Testschlüssel wurden nach der Messung entfernt.
- Headless Chrome 158 auf macOS. Ausgangswert ist die vom Programm normalisierte, integrierte **fiktive VTA-Testanlage** mit Kontakten, Technik, Aufgaben und zwei Terminen. Kopien erhielten synthetische IDs. Dies ist ein reproduzierbares Beispielszenario, **kein gemessener Durchschnitt realer Kundenanlagen**.
- JSON-Größen sind Nutzdaten, keine gemessenen physischen Festplattengrößen. UTF-8 dient dem Exportvergleich; UTF-16 ist eine rechnerische Größe aus JavaScript-Codeeinheiten, nicht die tatsächliche, browserübergreifend garantierte Quota-Abrechnung. 1 MiB = 1.048.576 Byte.
- Kein Test auf physischen iOS-Geräten, keine Firebase-Live- oder Wiederherstellungsprüfung mit echten Daten. Ergebnisse zu Abstürzen, mehreren Tabs und Netzwerkunterbrechungen beruhen auf Codeanalyse, sofern nicht ausdrücklich als Messung bezeichnet.

## 1. Bestehende Speicherorte

### localStorage und sessionStorage

| Datenbereich | Wesentliche Schlüssel / Inhalt | Befund |
|---|---|---|
| Anlagen | `abwasser-plants-v07`: gesamtes Anlagenarray inklusive Stammdaten, Technik, Kontakten, Aufgaben, Besuchen, Fotos und Kommunikationshistorie | Bei Änderungen komplettes JSON lesen/schreiben; [app.js](./js/app.js#L828). |
| Lokale Vorversion | `abwasser-plants-backup-v087` | Vor einem Anlagenschreibvorgang wird der vorherige Wert kopiert; nur eine Vorversion, im selben Origin und nicht als unabhängige Sicherung. |
| Profil / Produkte | `abwasser-employee-profile-v087`, `abwasser-products-v092` | Separate Schreibvorgänge; Produktmetadaten können Dokumentverweise enthalten. |
| Besuchsberichte / Begleitung | `vta-visit-reports-v01`, `vta-visit-guide-v01` | Berichtstexte und Foto-IDs liegen separat; Fotos selbst im Anlagenarray. |
| Vertrieb und Einwilligungen | `vta-sales-offers-v01`, `vta-sales-offers-backup-v01`, `abwasser-commercial-intelligence-v01`, `abwasser-marketing-consent-registry-v1`, `vta-newsletter-consent-config-v1` und weitere vertriebliche Schlüssel | Nicht Teil des aktuell exportierten Gesamtsicherungsobjekts. |
| Arbeitsbereich / Demo | `vta-workspace-mode-v01`, `vta-production-workspace-snapshot-v01`, `vta-demo-workspace-snapshot-v01` und Organisationszustand | Snapshots enthalten JSON-serialisierte Werte mehrerer Schlüssel, einschließlich Anlagen und Anlagenbackup; zusätzliche Kopien und Escaping erhöhen den Bedarf. |
| Cloud / Navigation / Konfiguration | Migrationsbackup und -status, Cloud-Aufgabenfilter, aktive Anlage und Seite, Favoriten, zuletzt verwendete Rechner, Maps-Konfiguration und weitere UI-Einstellungen | Belasten dieselbe lokale Origin-Quota. Authentifizierungs-/Sitzungscaches gesondert behandeln und nicht unbedacht exportieren. |
| Sitzung | `sessionStorage` für aktuelle Besuchs-, Navigations- und Demo-Zwischenzustände | Tab-/Sitzungsgebunden, keine dauerhafte Datensicherung. |

Dies sind zusammengefasste Datenklassen, keine Zusicherung, dass die Tabelle jeden UI- oder Drittanbieter-SDK-Schlüssel benennt. Das Sicherungskonzept muss alle tatsächlich verwendeten Schlüssel versioniert inventarisieren, nicht nur diese Auswahl.

### IndexedDB / Cache

Die zentrale IndexedDB `abwasser-rechner-v011`, Version 4, definiert Stores für `documents`, `files`, `products`, `plants`, `customers`, `projects`, `relations`, `auditLog`, `settings`, Ausschreibungs- und Wissensdaten. **Die Existenz von `plants` oder `products` bedeutet nicht, dass die operative Anlagen- oder Produktliste dort bereits gespeichert wird.** Verwendet werden insbesondere Dokumentmetadaten und Originaldateien, Audit-Einträge, Betreiber-Lookups, Wissen und Ausschreibungsdaten. Produkt-PDFs können zusätzlich in `abwasser-product-documents-v1` / `files` liegen; Altdateien werden bei Bedarf gelesen bzw. kopiert. Siehe [database.js](./js/db/database.js), [document-repository.js](./js/repositories/document-repository.js) und [app.js](./js/app.js#L795).

Der Service Worker speichert Anwendungsmittel in Cache Storage. Das ist für den Offline-Start relevant, aber **kein Backup für Nutzdaten**. IndexedDB und Cache unterliegen Browser- und Gerätepolitik einschließlich möglicher Bereinigung. Im gemessenen isolierten Profil war `navigator.storage.persisted()` `false`; im untersuchten Anwendungscode wurde kein Aufruf von `navigator.storage.persist()` gefunden. Ein Persistenzantrag wäre nur eine browserabhängige Risikoreduktion, keine Garantie.

### Firebase

- Firebase Authentication / `users`: Anmeldung und Benutzer-/Rollenprofile. Diese sind von der lokalen Mitarbeiterprofil-Sicherung zu unterscheiden.
- `plants`: eine **manuell angestoßene**, online administrierte Übernahme neuer Anlagenstammdaten; `cloudCore` entfernt `visits`, `actions` und `communications`. Es ist kein allgemeiner bidirektionaler Anlagenabgleich. Die lokalen Regeln erlauben bei Anlagen `create` unter Bedingungen, aber kein `update` oder `delete`. Import in Chargen bis 300: jede Charge separat; nach Fehler können frühere Chargen bereits in der Cloud sein. [firebase-plant-migration.js](./js/firebase-plant-migration.js#L67), [firestore.rules](./firestore.rules).
- `tasks`: bestimmte Aufgaben werden bei angemeldeter Online-Sitzung und außerhalb des Demo-Modus synchronisiert; Cloud-Änderungen werden in die lokal gespeicherten Anlagenaktionen zurückgeschrieben. Lokale Altaufgaben benötigen eine gesonderte Übernahme. Keine belastbare persistente Outbox ist im geprüften Ablauf erkennbar. Einzelne fehlgeschlagene Übertragungen werden protokolliert; `remember()` aktualisiert dennoch Fingerprints, weshalb ein zuverlässiger Wiederholungsnachweis fehlt. [firebase-task-sync.js](./js/firebase-task-sync.js#L224).
- Für Dokument-PDFs, Produktdateien, Besuchsberichte und Besuchsfotos wurde kein entsprechender Firebase-Storage-Upload oder vollständiger Sync-Pfad gefunden. Firebase ist daher **keine vollständige Datensicherung**. Keine live verifizierte Aussage über eventuell außerhalb dieses Codes vorhandene Cloud-Daten.
- Die Oberfläche „Info & System“ behauptet aktuell pauschal, es gebe keine Cloud-Synchronisation; angesichts der vorhandenen Firebase-Pfade ist dies irreführend. [app.js](./js/app.js#L1599).

## 2. Messwerte und Hochrechnung

Die normierte fiktive Testanlage beanspruchte **12.535 Byte UTF-8** bzw. **25.030 Byte rechnerisches UTF-16** als JSON-Objekt. Der folgende Array-Test verwendet weitgehend identische Kopien; Array-Trennzeichen und veränderte IDs sind eingerechnet.

| Anzahl | JSON, UTF-8 | Zwei JSON-Kopien, UTF-8 | JSON, UTF-16 rechnerisch | Schreiben im isolierten Chrome |
|---:|---:|---:|---:|---|
| 100 | 1,20 MiB | 2,39 MiB | 2,39 MiB | aktueller Wert und zweite Kopie erfolgreich |
| 500 | 5,98 MiB | 11,95 MiB | 11,93 MiB | erster Wert: `QuotaExceededError` |
| 1.000 | 11,95 MiB | 23,91 MiB | 23,87 MiB | erster Wert: `QuotaExceededError` |
| 5.000 | 59,77 MiB | 119,53 MiB | 119,35 MiB | erster Wert: `QuotaExceededError` |

Der Test schrieb zwei separate **synthetische** Schlüssel in derselben Origin mit den übrigen Daten des frischen Testprofils; das ist ein Quota-Modell, keine Ausführung der produktiven `savePlants`-Funktion. Die Messergebnisse sind keine universellen Geräte-Grenzwerte. Andere Schlüssel, vorige Versionen, Demo-Snapshots und vorhandene Fotos verringern den Spielraum; vor allem variiert die reale Anlagengröße. Zuvor konnten 1.000 minimal befüllte synthetische Datensätze für einen UI-Test geladen werden: Das widerspricht dem Ergebnis nicht, da diese Eingabedatensätze kleiner waren und Lade-/Schreib- sowie Backup-Kosten unterschiedlich sind.

Die reine `JSON.stringify`-Zeit betrug bei dieser Messung ungefähr 11, 47, 100 und 464 ms für 100, 500, 1.000 und 5.000 Einträge. Gerät, Daten und Lauf beeinflussen die Werte; DOM-Rendering, `setItem`, Synchronisierung und weitere Arbeiten sind nicht enthalten. Die O(n)-Vollserialisierung auf dem Hauptthread bleibt ein Skalierungsrisiko.

`navigator.storage.estimate()` meldete im isolierten Profil ca. 10,74 Milliarden Byte Origin-Quota und ca. 5,0 Millionen Byte Nutzung (Cache/IndexedDB/Service-Worker-Registrierung). Diese Schätzung darf **nicht als freie localStorage-Kapazität** interpretiert werden: Die 500er-Schreibprobe scheiterte trotzdem. Physische Plattenbelegung und tatsächliche localStorage-Obergrenze wurden nicht bestimmt.

### Dokumente, Bilder und Berichte

- Dokument-PDFs werden als `Blob` in IndexedDB abgelegt; Dateibytes beanspruchen mindestens die jeweilige Dateigröße zuzüglich Datenbank-/Index-Overhead. Beispielrechnung: 1.000 PDF-Dateien à 2 MiB benötigen mindestens 2.000 MiB, ohne Metadaten, Kopien und Overhead. Dies ist keine gemessene reale Dokumentgröße.
- Besuchsfotos werden als Data-URL im Anlagen-JSON gespeichert: höchstens sechs pro Besuch, UI-Grenze 1.500.000 Byte pro Datei. Synthetisches 1.500.000-Byte-Foto: **2.000.113 zusätzliche UTF-8-JSON-Byte**, rechnerisch **4.000.226 UTF-16-Byte** einschließlich Fotometadaten. Sechs Fotos dieser Größe ergeben näherungsweise 12 MB JSON bzw. 24 MB für zwei UTF-8-Kopien, noch ohne übrige Daten; dies übersteigt im getesteten Szenario die praktische localStorage-Kapazität. [app.js](./js/app.js#L3491).
- Besuchsnotizen und Messwerte liegen im Anlagenarray; freigegebene Berichte zusätzlich als separate Text-/Strukturdaten in `vta-visit-reports-v01`. Berichte referenzieren Foto-IDs. Beim Kopieren der Anlagen entstehen auch die Foto-Data-URLs erneut; Berichte und Fotos müssen für eine vollständige Wiederherstellung gemeinsam berücksichtigt werden. [visit-report-enhancements.js](./js/visit-report-enhancements.js#L193).

## 3. Integrität und Fehlerfälle

| Priorität | Befund | Auswirkung / Nachweis |
|---|---|---|
| Hoch | „Gesamtsicherung“ exportiert nur Schema, Version, Profil, Anlagen, Produkte und aktive Anlage. | IndexedDB-Dokumente und Original-PDFs, separate Berichte, Angebote, Vertriebs-/Einwilligungsdaten, Wissen und Ausschreibungen fehlen. Die Bezeichnung ist für eine vollständige Wiederherstellung irreführend. [app.js](./js/app.js#L1597). |
| Hoch | Ein `setItem` ist nicht gleich ein atomarer Geschäftsprozess. | `savePlants` schreibt Backup, Anlagen und aktive ID nacheinander. Mehrere Aufrufer ignorieren `false` und navigieren trotzdem; manipulierte Objekte bleiben im RAM, obwohl sie nicht dauerhaft geschrieben wurden. Nach Neustart gehen die betreffenden nicht gespeicherten Änderungen verloren. [app.js](./js/app.js#L1815), [app.js](./js/app.js#L4380). |
| Hoch | Import ersetzt Produkte, Anlagen und Profil in separaten Schritten. | Bei Quota-/Abbruchfehlern können alte und neue Daten gemischt vorliegen; `saveProducts()` wird dort nicht ausgewertet. Keine transaktionale Wiederherstellung oder automatischer Rollback über alle Schlüssel. [app.js](./js/app.js#L1598). |
| Hoch | Beim Lesen ungültiger Anlagen-JSON liefert `loadPlants` still `[]`; anschließend legt `ensureBuiltInDemoPlant` die Testanlage an und speichert. | Bei beschädigtem oder unerwartetem Inhalt kann damit der aktive Anlagenwert durch die Testanlage ersetzt werden. Die Vorversion wird beim Speichern zwar zu kopieren versucht, ist aber keine unabhängig geprüfte Wiederherstellung und kann selbst an Quota scheitern. Codeanalyse; nicht mit Nutzerdaten getestet. [app.js](./js/app.js#L820), [app.js](./js/app.js#L452). |
| Hoch | Demo-Wechsel schreibt Snapshot und mehrere Schlüssel nacheinander. | Quota oder Unterbrechung kann einen teilweise wiederhergestellten Arbeitsbereich hinterlassen; Snapshot vervielfacht Daten. IndexedDB ist nicht Teil der `MANAGED_KEYS`; vollständige Demo-/Produktivtrennung für alle Dokumente und andere nicht aufgeführte Daten ist daher nicht belegt. [demo-workspace.js](./js/demo-workspace.js#L14), [demo-workspace.js](./js/demo-workspace.js#L283). |
| Hoch | Cloud-Aufgaben schreiben das gesamte Anlagenarray auch außerhalb von `savePlants`. | Keine gemeinsame Transaktion mit lokalem Zustand oder Cloud; konkurrierende Tabs/Handler können ältere Komplettstände überschreiben. Ein Cloud-Erfolg garantiert kein erfolgreiches lokales Cache-Schreiben. [firebase-task-sync.js](./js/firebase-task-sync.js#L41), [firebase-task-global-view.js](./js/firebase-task-global-view.js#L51). |
| Mittel | Dokumentimport schreibt Metadaten, Blob und Audit in getrennten Operationen; `saveDocuments()` meldet sofort `true`, obwohl die Warteschlange später fehlschlagen kann. | Abbruch kann fehlende Dateien, verwaiste Dateien oder inkonsistente Status hinterlassen. Das Löschen von Dokument und Datei im Repository nutzt dagegen eine gemeinsame IndexedDB-Transaktion. [document-repository.js](./js/repositories/document-repository.js#L10), [app.js](./js/app.js#L1536). |
| Mittel | Cloud-Migrationsbackup wird nur versucht; ein Fehler wird geloggt, Migration läuft weiter. | Kein verifizierter unabhängiger Sicherungspunkt vor Cloud-Übernahme; erfolgreiche frühere Batches bleiben bei späterem Fehler bestehen. [firebase-plant-migration.js](./js/firebase-plant-migration.js#L60). |

**Gezielt gemessen:** Ein 1.800.000 Zeichen langer synthetischer Ist-Wert und eine gleich große Backup-Kopie wurden geschrieben; das Ersetzen des Ist-Werts durch 4.000.000 Zeichen scheiterte mit `QuotaExceededError`. Der alte Ist-Wert und die Backup-Kopie blieben im getesteten Chrome unverändert. Dies belegt weder transaktionale Sicherheit mehrerer Schlüssel noch Verhalten aller Browser oder Stromausfallszenarien.

## 4. Empfohlene Strategie

### Sofort: ohne Datenmigration

1. Vor weiteren großen Importen oder Bildmengen extern sichern und eine Wiederherstellung **in einer isolierten Testumgebung** prüfen. Aktuellen JSON-Export ausdrücklich als Teilbackup behandeln; Original-PDFs und weitere nicht enthaltene Daten müssen über einen geprüften ergänzenden Export gesichert werden. Die gegenwärtige Anwendung bietet nach Codeprüfung keinen vollständigen integrierten Export aller genannten Stores: vorhandene PDF- und andere Quellen zusätzlich außerhalb der App aufbewahren. Nicht davon ausgehen, dass der Anlagenbackup-Schlüssel oder Firebase genügt.
2. Separat priorisieren: Lesefehler dürfen keinen leeren erfolgreichen Datenzustand erzeugen oder automatisch überschreiben; fehlgeschlagene Speicherungen müssen den Benutzer sichtbar im Entwurf halten, Wiederholungs-/Exportmöglichkeit bieten und alle Aufrufer müssen das Ergebnis respektieren. Mehrschritt-Import und Arbeitsbereichswechsel gegen Teilabbruch absichern. Diese Änderungen sind nicht Bestandteil dieses Audits.
3. Diagnose für Größen je Schlüssel, Dokumentdateien, Fehlerstatus und Speicherpersistenz ohne Inhaltsoffenlegung; `storage.estimate()` als Origin-Schätzung kennzeichnen, nicht als localStorage-Restkapazität. Für Aktionen mit möglicherweise sensiblen Daten keine Rohdaten in Logs.
4. Firebase-Anzeigen und Dokumentation hinsichtlich tatsächlich synchronisierter Inhalte korrigieren; fehlgeschlagene Sync-Vorgänge dauerhaft sichtbar und wiederholbar machen.

### Zielbild Offline und Cloud

- IndexedDB als lokale fachliche Quelle mit einzelnen, stabil identifizierten Anlagen, Besuchen, Aufgaben, Kontakten, Berichten und separaten Foto-/PDF-Blobs; Indizes und seitenweise Listenabfragen statt Gesamtarray und Voll-`getAll` für große Bestände. Bestehende IDs und fachliche Inhalte erhalten; neue physische Aufteilung erst nach expliziter Schema- und Kompatibilitätsprüfung.
- Zusammengehörige Metadaten, Referenzen, Versionen und lokale Änderungs-/Outbox-Einträge in **einer IndexedDB-Transaktion** speichern; UI-Erfolg erst nach `oncomplete`. Datei und Metadaten möglichst transaktional im selben Datenbankbereich verknüpfen, anschließend Integritätsprüfung. `QuotaExceededError`, fehlende Daten, blockierte Upgrades und Abbruch explizit behandeln.
- Persistenz anfragen und Ergebnis anzeigen; Quota/Browserbereinigung, privates Browsen, WebKit und Capacitor separat prüfen. Offlinefähigkeit aus installiertem Code, lokalen Daten und nachweisbar wiederholbarer Sync-Warteschlange zusammensetzen; keine automatische Seitenneuladung bei Entwürfen.
- Firebase-Synchronisierung nach separat freizugebender Produkt-/Berechtigungsentscheidung: durable Outbox, eindeutige Operations-IDs, idempotente Wiederholungen, Versions-/Konflikterkennung, Lösch-Tombstones, dokumentierte Zuständigkeiten und manueller Konfliktablauf. Firestore-Regeln sowie Dokument-/Batchgrößen und Kosten explizit prüfen; bestehende schreibgeschützte Anlagenregeln nicht als vorhandenen Sync ausgeben. Binärdateien benötigen einen gesondert autorisierten, versionierten und wiederherstellbaren Speicherpfad; Offline-Blobs und Uploadbestätigungen voneinander trennen.
- Demo- und Produktivdaten in **allen** lokalen Stores und Cloud-Pfaden durch expliziten Namespace trennen, auch Dateien, Berichte und Referenzen. Bestehende Rollen- und Zugriffsprüfungen erhalten; keine Demo-Daten in produktive Synchronisierung.

## 5. Verbindliches Backup- und Wiederherstellungskonzept vor einer Migration

1. **Inventar und Umfang:** versioniertes Manifest aller fachlichen localStorage-Schlüssel und aller genutzten IndexedDB-Datenbanken/Stores einschließlich Legacy-PDFs, Fotos, Berichte, Produkte, Angebote, Einwilligungen, Wissens-/Ausschreibungsdaten und Demo-/Produktivzuordnung. Fehlende Dateien und Referenzen als Fehler ausweisen. Cache-Assets sind reproduzierbar und getrennt; Auth-Tokens/SDK-Sessiondaten und API-Schlüssel nicht ungeprüft exportieren. Für nicht exportierte erforderliche Konfiguration getrennten sicheren Wiederherstellungsweg festlegen.
2. **Konsistenter Export:** Schreibzugriffe und Sync über alle Tabs kontrolliert pausieren; da localStorage und mehrere IndexedDB-Datenbanken keine gemeinsame Transaktion bieten, konsistenten Snapshot mit Versions-/Änderungsprüfung und Wiederholung bei Konkurrenz herstellen. Nicht während laufender Eingaben oder Uploads beginnen. Keine Speicherbereinigung.
3. **Unabhängige Sicherung:** versioniertes Archiv mit Manifest, Anzahl, IDs, Referenzen, Dateigrößen und kryptografischen Prüfsummen je Eintrag; Binärdateien originalgetreu. Verschlüsselung, Zugriffskontrolle, Schlüsselverwahrung und Aufbewahrung fachlich festlegen; externe Kopie und zusätzliche unabhängige Kopie erzeugen. Kein Upload ohne ausdrückliche Freigabe.
4. **Prüfung vor Freigabe:** Archiv nach dem Schreiben vollständig erneut lesen, Prüfsummen, Zählwerte und Referenzen prüfen. In einer **isolierten Origin / einem getrennten Browserprofil** wiederherstellen und Anlagen, Kontakte, Besuche, Fotos, Berichte, Dokumente, Produkte und weitere Bereiche fachlich vergleichen; Offline-Neustart und Export erneut prüfen. Ein Scheitern blockiert die Migration.
5. **Migration nur nach expliziter Freigabe:** Quota- und Geräteprüfung, migrationsfähiger versionierter Zustand, in IndexedDB zunächst separater Zielbereich; Quelldaten unangetastet lassen. Wiederaufnehmbare Schritte mit Prüfpunkten, Referenz-/Blob-/Summenvergleich, Tests für Quota, Tab-Konflikte, Absturz, Teilimport, Offline und Wiederholung. Erst nach vollständiger Verifikation atomar einen kleinen aktiven Versionsmarker umschalten; alte Version unverändert für einen definierten Rückfallzeitraum erhalten.
6. **Rollback und Wiederherstellung:** Vorab dokumentieren, wie bei Fehler vor und nach Umschaltung auf den unveränderten Ursprung bzw. die unabhängig verifizierte Sicherung zurückgekehrt wird, ohne inzwischen neu geschriebene Daten zu verlieren. Nach Umschaltung keine unkontrollierten Legacy-Schreiber; ggf. Schreibsperre statt riskanter Dual-Writes. Wiederherstellung in Staging validieren, Konflikte sichtbar machen und erst dann ausdrücklich bestätigen.
7. **Abnahme:** 0/1/100/500/1.000/5.000 synthetische Anlagen, typische und worst-case Besuche/Fotos/PDFs, Quota-Fehlerinjektion je Schreibschritt, Offline-Neustart, mehrere Tabs, Demo-Trennung, Firebase-Ausfall und iOS-WebView auf realen Geräten. Akzeptanzkriterien und Verantwortliche vor Umsetzung festlegen.

## 6. Grenzen und offene Entscheidungen

Ein realer Durchschnitt oder Perzentile der Anlagen-/Dokumentgrößen sind ohne datenschutzkonforme, ausdrücklich freigegebene Messung nicht bestimmbar. Empfohlen wird eine lokale Aggregation **nur von Größen, Anzahl und Verteilungen**, ohne Namen, Inhalte oder IDs; Ausleitung nur nach Freigabe. Die Testdaten zeigen eine Ursache und Größenordnung, nicht die Kapazität jedes Endgeräts. Die Produktanforderungen zu Cloud-Umfang, Dateispeicher, Datenhoheit, Aufbewahrung und Konfliktbehandlung müssen vor einem Umbau entschieden werden.
