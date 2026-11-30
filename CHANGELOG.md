# Changelog

## 0.12.1 – Anlagenübersicht Minimal Enterprise UI

- Anlagenzahl und „Neue Anlage“ stehen im Kopfbereich; Suche, Kundenstatusfilter mit Zurücksetzen und beschriftete Listen-/Kartenumschaltung sind kompakt zusammengefasst. Die vorhandenen Kundenstatus und die bestehende Datenquelle bleiben erhalten.
- Die Anlagenliste zeigt kompakte Zeilen mit Betreiber, Ausbaugröße, letztem Besuch und Kundenstatus. Zeilen sind per Maus und Tastatur zu öffnen; Öffnen, Bearbeiten und Löschen stehen im Kontextmenü, einschließlich bestehender Löschabfrage und Schutz der Testanlage.
- Clientseitige Sortierung für Anlage, Betreiber, Ausbaugröße und letzten Besuch; auf Smartphones über eine Sortierauswahl. Die Kartenansicht und ihre vorhandenen Provider bleiben erhalten. PWA-Cache und native Asset-Referenzen wurden aktualisiert.
- Qualitätssicherung: 57 Regressionstests bestanden, einschließlich Offline-Neustart und erweiterter Browserprüfungen für Suche, Filter, Sortierung, Kartenumschaltung, Kontextaktionen und synthetische Listen mit 1, 100, 500 und 1.000 Anlagen. Desktop, Tablet und Smartphone in Chromium ohne horizontalen Dokumentüberlauf oder Konsolenfehler geprüft; iOS-Webbundle-Build erfolgreich. Physische Geräte und Kartendaten eines externen Anbieters wurden nicht geprüft.
- Ein vollständig leerer Bestand ist im regulären Start nicht erreichbar, da die vorhandene VTA-Testanlage automatisch angelegt wird; stattdessen wurde eine leere Trefferliste geprüft. Bei einem Versuch mit großen, vollständig geklonten Testdatensätzen wurde die Browser-`localStorage`-Quote überschritten; die erfolgreichen Mengentests verwenden kompakte synthetische Daten. Große produktive Bestände können daher weiterhin an Speichergrenzen stoßen.
- **Weiterhin offen für 0.12.2:** Das lokale PDF.js-Modul `js/vendor/pdfjs/pdf.min.mjs` fehlt; die Offline-PDF-Anzeige hängt von der Unterstützung des Browsers ab.

## 0.12.1 – Hauptnavigation Minimal Enterprise UI

- Die Desktop-Seitenleiste zeigt die vorhandenen Hauptbereiche und Werkzeuge kompakt; bei Aufgaben erscheint nur die Anzahl offener Aufgaben, ohne Nullwerte oder Aufgabenvorschau. Die einklappbare Navigation mit Tooltips bleibt erhalten.
- Anlagenauswahl und Suche befinden sich zentral im Kopfbereich. Datensicherung, Import, Export, Systeminformationen und Favoriten sind über die Einstellungen erreichbar. Arbeitsbereich und Profil verwenden den bestehenden Dialog, einschließlich Demo-Organisation im Demo-Modus.
- Die mobile Navigation bietet Übersicht, Anlagen, Besuche, Aufgaben und Mehr; weitere vorhandene Funktionen bleiben über das Menü erreichbar. Funktionale Navigationssymbole verwenden einheitliche Linienicons.
- „Termine heute“ und die Terminliste schließen erledigte und stornierte Termine einheitlich aus. In der globalen Aufgabenansicht unterscheidet „Aufgaben der Anlage“ den Zugriff auf die Anlagenaufgaben von „Anlage öffnen“.
- Der Änderungsschutz wird auch vor dem Öffnen des Arbeitsbereichsdialogs und beim Anlagenwechsel ausgeführt. PWA-Cache und native Asset-Referenzen wurden aktualisiert; offene Seiten werden nicht automatisch neu geladen.
- Qualitätssicherung: 57 automatisierte Tests bestanden, einschließlich Navigation, Aufgabenzähler, Terminstatus, Anlagenwechsel, Änderungsschutz und Offline-Neustart. iOS-Webbundle-Build erfolgreich. Neun Ansichten wurden in Chromium auf Desktop, Tablet und Smartphone ohne horizontalen Dokumentüberlauf oder JavaScript-Konsolenfehler geprüft; Import/Export und Demo-Organisation wurden zusätzlich isoliert geprüft. Physische Geräte wurden nicht getestet.
- **Weiterhin offen für 0.12.2:** Das lokale PDF.js-Modul `js/vendor/pdfjs/pdf.min.mjs` fehlt; die Offline-PDF-Anzeige hängt von der Unterstützung des Browsers ab.

## 0.12.1 – Dashboard Minimal Enterprise UI

- Die Übersicht zeigt vier kompakte Kennzahlen, eine nach Überfälligkeit, Priorität und Fälligkeit sortierte Aufgabenliste sowie chronologische heutige und anstehende Termine. Aufgaben öffnen die vorhandene Bearbeitung direkt; aktive Anlage und vollständige Übersichten bleiben erreichbar.
- Liefermengen und offene Angebote stehen gemeinsam im Vertrieb, bleiben aber fachlich getrennt. Bestehende Gebinde-, Wert- und Mengenangaben, Zeitraumwahl, Vertriebsaktivitäten, Versorgungswarnungen und Wiederbestell-Reminder bleiben verfügbar. Der Demo-Modus zeigt keine produktiven Angebotsdaten.
- Die Dashboard-Gestaltung verwendet weiße Flächen, horizontale Trennlinien und ein responsives Spaltenlayout. Die geänderten Assets sind im PWA-Cache und im nativen Webbundle versioniert; offene Seiten werden nicht automatisch neu geladen.
- Qualitätssicherung: 57 Tests bestanden, ergänzt um Prüfungen für leere und umfangreich befüllte Dashboards, eindeutige Aufgaben, Sortierung, Direktzugriff, getrennte Angebots- und Liefermengen und Offline-Dashboard. iOS-Webbundle-Build erfolgreich. Browserprüfung auf Desktop, Tablet und Smartphone ohne horizontalen Dokumentüberlauf oder JavaScript-Konsolenfehler; Import/Export und Demo-Datentrennung zusätzlich im isolierten Browser geprüft. Physische Geräte wurden nicht getestet.

## 0.12.1 – Minimal Enterprise UI

- Das bestehende VTA-Designsystem verwendet kompaktere Überschriften, ein gemeinsames Abstandsraster und mehr weiße, durch Linien gegliederte Informationsbereiche. Dashboard-Kennzahlen und Vertriebsdaten benötigen keine einzelnen Kartenrahmen mehr; Anlagenakten zeigen ihre Daten als kompakte Schlüssel-Wert-Zeilen.
- Die eingeklappte Desktop-Navigation bleibt als tastaturbedienbare Symbolleiste mit Beschriftungen und Tooltips erreichbar. Weitere Seitenleistenaktionen sind nach dem Ausklappen verfügbar; die mobile Navigation bleibt erhalten.
- Rechner, Produkte, Dokumente, Besuchsmodus, Einstellungen und Vertriebsflächen verwenden die angepassten gemeinsamen Gestaltungsregeln. Fachliche Daten, Berechnungen und Funktionen wurden nicht geändert.
- PWA-Cache und native Asset-Referenzen aktualisiert, ohne automatische Neuladung laufender Eingaben. Regressionen prüfen die eingeklappte Navigation, Tastaturfokus, Gerätewechsel und Änderungsschutz.
- Qualitätssicherung: 57 automatisierte Tests bestanden, einschließlich isoliertem Chromium-Offline-Neustart und Formularregressionen; iOS-Webbundle-Build erfolgreich. Neun Ansichten wurden bei 390 × 844, 768 × 1024, 1024 × 768 und 1365 × 800 geprüft, ohne horizontalen Dokumentüberlauf oder JavaScript-Konsolenfehler. Physische Geräte und eine vollständige Kontrastprüfung wurden nicht getestet.
- **Weiterhin offen für 0.12.2:** Das lokale PDF.js-Modul `js/vendor/pdfjs/pdf.min.mjs` fehlt; die Offline-PDF-Anzeige hängt von der Unterstützung des Browsers ab.

## 0.12.1 – Clean Refinement

- Anlagenkopf zeigt Betreiber, Ausbaugröße und direkte Kontaktlinks; weitere Aktionen stehen im Kontextmenü. Die Desktop-Navigation ist einklappbar.
- Die Anlagenakte bietet aufklappbare Leseabschnitte für Stammdaten, Standort, Zugang, Betreiber und Ermittlung, alle Kontakte, technische Komponenten und Betriebsparameter. Abschnitte führen zu den vorhandenen Bearbeitungsmasken; beim abschnittsweisen Speichern bleiben andere Bereiche unverändert.
- Ungesicherte Änderungen in der Anlagen- und den drei technischen Masken werden beim Abbrechen, bei Navigation, Browserverlauf und Verlassen der Seite geschützt. Bestehende Zusatzfelder bleiben beim Bearbeiten von Kontakten und Technik erhalten.
- Dashboard, Rechnerkatalog, Produktliste, Dokumente, Besuchsmodus und Historie verwenden kompaktere gemeinsame Gestaltung. Produktlisten sind per Tastatur bedienbar; die Zeitleiste zeigt vorhandene Kommunikation chronologisch und ohne bisherige Begrenzung auf zwölf Einträge.
- PWA-Cache und native CSS-Referenz aktualisiert; das neue Lesemodul ist offline verfügbar. Der Service Worker lädt offene Seiten nicht automatisch neu.
- Regressionstests decken Lesemodus, abschnittsweises Speichern, Änderungsschutz und Offline-Neustart ab. Die Prüfung umfasst außerdem Import/Export, Demo-Trennung und den iOS-Webbundle-Build.
- Qualitätssicherung: 57 automatisierte Tests bestanden (einschließlich isoliertem Chromium-Offline- und Formularregressionstest); iOS-Webbundle-Build erfolgreich. Sieben Ansichten wurden in Chromium bei 390 × 844, 768 × 1024, 1024 × 768 und 1365 × 800 geprüft, ohne Dokument-Überlauf oder JavaScript-Ausnahmen. Physische Geräte und eine vollständige Kontrastprüfung wurden nicht getestet.
- **Offen für 0.12.2:** Das lokale PDF.js-Modul `js/vendor/pdfjs/pdf.min.mjs` fehlt; offline ist die PDF-Anzeige abhängig von der nativen Unterstützung des Browsers.

## 0.12.0 – Clean Edition

- Neues, zentrales Designsystem mit den aus der bereitgestellten Originalgrafik ermittelten VTA-Farben und integriertem VTA-Logo.
- Gruppierte Navigation, vereinfachte Kopfzeile und kompakte, durchsuchbare Anlagenliste mit mobiler Darstellung. Bestehende Anlagenaktionen und Kartenansicht bleiben erreichbar.
- Bestehende Formulare und Ansichten verwenden die gemeinsame reduzierte Gestaltung. Nicht implementierte globale Projekt- und Berichtsplatzhalter wurden aus der Navigation entfernt; anlagenbezogene Vertriebs- und Optimierungsfunktionen bleiben erhalten.
- Grafische Anlagenschemata und deren Vorschau werden nicht mehr angezeigt oder im normalen Betrieb geladen. Der bisherige Grafikcode und vorhandene Schemadaten bleiben erhalten.
- Dekorative Seitenübergänge und die alte Demo-Carbon-Gestaltung sind deaktiviert; Funktionen und Datenräume des Demo-Modus bleiben bestehen.
- PWA-Cache auf 0.12.0 aktualisiert, neue Assets und Schema-Datenfunktionen offline verfügbar; nicht benötigte Schemagrafiken und Animationsmodule aus dem Precache entfernt.
- Service-Worker-Aktivierung lädt offene Seiten nicht mehr ungefragt neu; eine neue Version wird beim nächsten regulären Laden wirksam.
- Dokumentenaktionen erhalten wieder gültige Audit-IDs; das vorhandene IndexedDB-Schema bleibt unverändert.
- Keine Änderung der Datenbankschlüssel, der Berechnungslogik oder der bestehenden Import- und Exportformate.
