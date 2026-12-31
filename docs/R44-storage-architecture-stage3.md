# R44.3 – IndexedDB-Anlagenübersicht (schreibgeschützter Testkandidat)
Stand: 31.12.2026 · Aufbau auf R44.1/2, Commit d909c428d631a01d5e63839ec6268d0d064c06fa.
R44.1/2: 17/17 Tests inklusive Chromium-IndexedDB in GitHub Actions bestanden,
Run 52999355323. Kein produktiver Cutover.

## Umsetzung
In der vorhandenen Anlagenübersicht erscheint ausschließlich bei deaktivierter Cloud
im Demo-Arbeitsbereich der Button "Datenbankvorschau". Er öffnet eine bewusst
schreibgeschützte Testansicht. Die normale Anlagenliste und ihre Datenquelle
bleiben unverändert. Ohne vorbereiteten IndexedDB-Bestand zeigt die Vorschau
einen klaren Hinweis; sie startet keine Migration und legt keine Anlagen an.

Der Repository-Adapter scannt Anlagen mit einem auf den Arbeitsbereich
beschränkten IndexedDB-Cursor in einer read-only Transaktion. Er sammelt nur
die für die Übersicht benötigten Projektionen, keine vollständigen Akten,
Fotos, Notizen oder Dokumente. Die Suche übernimmt die Suchfelder der
bisherigen Listensemantik. Die Anzeige filtert nach Bundesland, Anlagentyp,
Kundenstatus und Suchbegriffen, sortiert nach Name, Betreiber, Ausbaugröße
oder letztem Besuch. Maximal 50 Zeilen werden gleichzeitig gerendert.
Fehlende/ungültige Werte werden nicht zu Null umgedeutet; geplante zukünftige
und abgesagte Besuche zählen nicht zum letzten Besuch.
Die Projektionen werden während des Lesens gebildet; dies ist noch kein
dauerhafter sekundärer Suchindex und keine DB-seitige Volltextsuche.

## Grenzen
- Demo-Scope, keine Anzeige persönlicher Staging-Daten.
- Keine automatische Staging-Erzeugung, Aktivierung, Datenmigration, Änderung,
  Löschung oder Bearbeitungsnavigation.
- Kundenstatus aus dem Anlagenobjekt (importMeta); separate CRM-Daten sind
  ausdrücklich noch nicht angebunden. Kartenansicht und Anlage öffnen aus der
  Vorschau folgen bei der regulären Repository-Integration, nicht über die
  alten Writer. Keine parallele autoritative Datenquelle.
- Die alte Liste bleibt maßgeblich; die akute Speicherbeschwerde ist erst
  nach R44.4–7 einschließlich Migration, Sicherung und Geräteabnahme behoben.
- Service-Worker-Revision und Precache der neuen Module sind synchronisiert;
  keine Veröffentlichung durch diesen Branch. Der Browser-Test verwendet
  eine frische lokale Origin, synthetische Daten und kein Live-Hosting.

## Prüfumfang
Node: Projektion, unbekannte/fehlende Werte, kombinierte Filter, numerische
Sortierung, Seitenbegrenzung und 10.000 Projektionen. Chromium-CI:
echter IndexedDB-Lesepfad mit 10.000 Demo-Anlagen, zusätzlicher persönlicher
Datensatz in anderem Namespace, regionale Filterung, Suchtreffer, Paging
und Rückkehr zur bestehenden Liste, unveränderte Legacy-Daten und mobile
Viewport-Kontrolle. iPhone-Prüfung bleibt offen.
