# Modul 1 – Anforderungsmatrix

Stand: lokaler Arbeitsstand. Die Anforderungen von Modul 1 sind erfüllt. Die
spätere Verwendung des Ergebnisvertrags durch Modul 2 ist nicht implementiert
oder geprüft und gehört nicht zu diesem Arbeitsumfang.

| Anforderung | Status | Nachweis oder Begründung |
|---|---|---|
| Gemeinsamer Arbeitsablauf mit sechs Bereichen, Fokusmodus, Speichern und Drucken | erfüllt | Gemeinsame Oberfläche mit Abschnittsnavigation und Live-Ergebnissen. |
| Responsive Darstellung und keine innere vertikale Rechnerscrollspalte | erfüllt | Zweispaltig bei ausreichender Inhaltsbreite, sonst untereinander; Chromium-Layouttest für Desktop, iPad- und iPhone-Viewportgrößen. |
| Erweiterte Angaben zunächst eingeklappt | erfüllt | Datengrundlage, Produktangaben und Prozessbedingungen als geschlossene `details`. |
| Aktive Anlage, Volumenstrom, P-Ablauf, Zielwert und Preis übernehmen | erfüllt | Vorbelegung mit Herkunftskennzeichnung; Preis aus €/t wird über die gemeinsame Anlagenzuordnung nach €/kg umgerechnet. |
| Vorhandene Produkt- und Dosierdaten übernehmen, manuelle Eingaben schützen | erfüllt | Eindeutig zugeordnete Produktdaten und explizit mit Einheit angegebener Verbrauch werden übernommen; Auswahl mehrerer Dosierungen ersetzt Werte nur nach Bestätigung. |
| Messpunkt, Betrachtungszeitraum und getrennte Zu-/Ablaufmengen | erfüllt | Eingaben werden gespeichert; Jahreswerte benötigen separat angegebene Betriebstage. Aus Datumsangaben werden keine Betriebstage erfunden. |
| Geforderte Stoffliste, frei definierbare Parameter und analytische Bezugsgröße | erfüllt | Parameter können hinzugefügt und entfernt werden; Konzentrationen in mg/l, Bezugsgröße und optionaler Zielwert werden erfasst. |
| Tages- und Jahresfrachten sowie Eliminationswirkungsgrad | erfüllt | Getrennte Mengen und unvollständige Eingaben werden berücksichtigt; Jahresfrachten nur mit Betriebstagen. |
| Geforderte Fällmittelchemien einschließlich Fe-, Al-, Misch- und Eigenprodukt | erfüllt | Salz- oder Metallbasis mit editierbaren, als Annahme gekennzeichneten Vorgaben; Mischprodukt mit beiden Metallgehalten. |
| Vollständige Integration des bisherigen erweiterten Fällmittelrechners | erfüllt | Gemeinsamer Chemiekern für sämtliche bisherigen Produkte, molare Einzelschritte, Reinsalzmengen und Ioneneinträge; bei unbestimmter Summenformel ein entsprechender Hinweis. |
| P-Fracht beziehungsweise Ablauf- und Zielwert, Nullbedarf und ungültiger Zielwert | erfüllt | P-Fracht direkt oder aus Ablauf und Ziel; Gleichheit ergibt Nullbedarf, höherer Zielwert eine Meldung. |
| Beta, Zuschlag und optionale Dichte, Preis, Dosierzeit, Tank und Prozessbedingungen | erfüllt | Fehlende optionale Daten verhindern nur davon abhängige Ergebnisse. |
| Istverbrauch in kg/d, l/d, l/h, ml/m³ und t/a | erfüllt | Umrechnung nur mit den jeweils erforderlichen Bezugsgrößen; bei unterschiedlichen Zu-/Ablaufmengen muss für ml/m³ die Dosierstelle gewählt werden. |
| Soll-Ist-Abweichung, Metall/P-Verhältnis, Jahresmengen und Kosten | erfüllt | Ausgabe nur bei ausreichenden Angaben; rechnerische Abweichung und Potenzial sind anlagenbezogen zu validieren. |
| Offline-Regelbewertung mit Begründung, fehlenden Daten und Versuchen | erfüllt | Regeln und Einschränkungen siehe unten; keine garantierte Wirkung oder exakte pH-Prognose. |
| Vergleich von aktuellem und alternativem Produkt | erfüllt | Mengen und Kosten vorher/nachher, Änderungen und Jahreswerte bei ausreichenden Angaben. |
| Theoretische Feststoffbildung und Säurekapazitätseinfluss | erfüllt | Nur mit ausdrücklich eingegebenen validierten produktspezifischen Kennzahlen; keine automatischen Schätzwerte. |
| Nettoeinsparung als Teilergebnis | erfüllt | Nur verfügbare Chemikalienkosten werden verglichen; fehlende weitere Kosten werden kenntlich gemacht. |
| Ergebnisdaten für spätere Gesamtwirtschaftlichkeit bereitstellen | erfüllt | Der unten beschriebene DOM-unabhängige Ergebnisvertrag wird unverändert lokal gespeichert und kann später wiederverwendet werden. Die Verwendung durch Modul 2 ist nicht Gegenstand dieses Moduls. |
| Lokale anlagen- und arbeitsbereichsbezogene Speicherung | erfüllt | Eingaben, Annahmen, Produkte, Ergebnisse, Zeitstempel und Schema-Version; keine Migration bestehender Anlagen. |
| DOM-unabhängiger Kern und Wiederverwendung bestehender Berechnungen | erfüllt | Gemeinsame Bausteine für Tagesfracht, Dosierung, Kosten, Metallbedarf, Produktvolumen und Tankreichweite; Einzelrechner bleiben technisch erhalten. |
| Offline-Assets, deutscher Zahlenstil und verständliche Leerzustände | erfüllt | Service-Worker-Cache aktualisiert; fehlende Ergebnisvoraussetzungen werden benannt. |
| Referenz-, Grenzfall-, Speicher- und Browserprüfungen | erfüllt | Datengetriebene Kern-/UI-Tests sowie optionaler Chromium-Test mit isolierter Test-URL; Testergebnis steht im jeweiligen Abschlussbericht. |

## Regelbasierte Prüfoptionen

- Bei positiver P-Fracht kann zu einem Eisen- ein Aluminiumprodukt und
  umgekehrt als Vergleichsoption vorgeschlagen werden; eine gewählte
  Alternative wird ausdrücklich verglichen.
- Bei pH unter 7 wird Natriumaluminat als alkalische Prüfoption genannt,
  nicht als Dosier- oder pH-Prognose. Die Pufferung und Produktdaten sind
  zusätzlich zu prüfen.
- Bei ausgewähltem Fe(II) und exakt als „reduzierend“, „anaerob“ oder
  „sauerstoffarm“ angegebenen Bedingungen wird ein Fe(III)-Vergleich
  vorgeschlagen. Andere freie Texte werden nicht automatisch klassifiziert.
- Bei exakt als „schlechte Flocken“, „schlechte Flockenbildung“, „schlechte
  Feststoffabscheidung“ oder „unzureichend“ beschriebenem Zustand wird PAC
  als Vergleichsoption genannt. Eine Verbesserung wird nicht vorausgesagt.
- Reinigungsziel, gemessener pH, Säurekapazität, Oxidationsbedingungen,
  Abscheidung und Basizität werden als Vergleichs- oder Prüfgrößen benannt.
  Sind Ist- und theoretische Alternativkosten vorhanden, wird ihre Richtung
  einschließlich der unvollständigen Kostenbasis angezeigt.
- Fehlende Entscheidungsdaten werden aufgelistet. Jede Prüfoption verlangt
  Labor- und Betriebsversuch; Produktdaten und Wirkung bleiben
  anlagenbezogen zu validieren.

## Ergebnisvertrag für spätere Wirtschaftlichkeitsberechnungen

`evaluateModule(input)` aus [frachtbilanz-core.js](../js/frachtbilanz-core.js)
liefert die auch in der Oberfläche verwendeten numerischen Ergebnisse. Der
anlagenbezogene Modulstand speichert dieses Objekt unter `results` zusammen
mit `inputs`, `plantId`, `savedAt` und `schemaVersion: 1`. Fehlende oder
nicht berechenbare Einzelwerte sind `null`; ungültige Eingaben stehen in
`errors`.

| Ergebnisfeld | Bedeutung und Einheit |
|---|---|
| `actual`, `currentDemand.productKg`, `alternativeDemand.productKg` | Istverbrauch, aktueller und alternativer Sollbedarf in kg/d |
| `annualBefore`, `annualAfter`, `annualDifference` | Jahresmengen beziehungsweise Soll-Ist-Mengendifferenz in kg/a |
| `beforeCost`, `currentSollCost`, `afterCost`, `costDifference` | Chemikalienkosten beziehungsweise Differenz in €/d |
| `annualBeforeCost`, `annualSollCost`, `annualAfterCost`, `annualSavings` | Chemikalienkosten beziehungsweise Differenz in €/a |
| `beforeSolids`, `afterSolids`, `beforeAcid`, `afterAcid` | Theoretische Feststoffbildung in kg/d beziehungsweise Säurekapazitätseinfluss in mol/d, nur bei eingegebenen Kennzahlen |

Die aktuelle und alternative Produktdefinition stehen in `inputs.current`
und `inputs.alternative`. Kostenunterschiede sind Teilergebnisse, keine
vollständige Netto-Wirtschaftlichkeitsrechnung. Modul 2 ist noch nicht
implementiert; dessen tatsächliche Nutzung des Vertrags bleibt künftig zu
prüfen.

## Abdeckung der sechs bisherigen Einzelrechner

| Einzelrechner | Status | Abdeckung / verbleibende Lücke |
|---|---|---|
| Tagesfracht | erfüllt | Volumenstrom und Konzentration ergeben im Modul dieselbe Tagesfracht mit bis zu vier Nachkommastellen; aus Karten, Suche und Zähler ausgeblendet. |
| Konzentration | erfüllt | Eingeklappte Rechenhilfe für Fracht, Konzentration oder Volumenstrom; Eingaben und Ergebnis sind eindeutig getrennt. |
| Erweiterter Fällmittelrechner | erfüllt | Alle bisherigen Produktchemien und molaren Details einschließlich der berechenbaren Ioneneinträge; gemeinsame Chemiedaten und Funktionen. |
| Dosierstrom | erfüllt | Unabhängige Rechenhilfe für m³/d oder m³/h und ml/m³ mit Ergebnis in l/h. |
| Tankreichweite | erfüllt | Unabhängige Rechenhilfe für frei eingebbaren Bestand und Tagesverbrauch. |
| Chemikalienkosten | erfüllt | Unabhängige Rechenhilfe für Verbrauch und Preis mit Kosten pro Tag, 30 Tagen, 365 Tagen und optionalen Betriebstagen. |

Alle sechs ersetzten Rechner sind aus Kartenübersicht, Suche und Zähler
ausgeblendet. Ihre Berechnungskerne und direkten Aufrufwege bleiben erhalten.
Die Rechenhilfen übernehmen vorhandene Werte nur auf ausdrücklichen Klick und
nur in freie Felder; ihre Eingaben werden im Modulstand gespeichert.
