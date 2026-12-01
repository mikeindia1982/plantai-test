# Plausibilitätsprüfung der 17 Verfahrensrechner

## Methode und Einheiten

Die Referenzen unten wurden aus den angegebenen Größen und Einheiten unabhängig nachgerechnet und mit den angezeigten Rechnerergebnissen verglichen. Die automatisierten Vergleiche stehen in [process-engineering-foundation.test.mjs](../tests/process-engineering-foundation.test.mjs); sie verwenden feste Referenzwerte und absolute Toleranzen entsprechend der jeweiligen Anzeigerundung. Die Prüfung ist keine Freigabe für einen konkreten Anlagenbetrieb.

Grün bedeutet: Im geprüften Modell rechnerisch und dimensional plausibel. Gelb bedeutet: Der Referenzfall stimmt, aber eine Eingabebasis oder fachliche Annahme muss für den Einsatz geklärt werden. Rot bedeutet: Ein eindeutiger Formel- oder Umrechnungsfehler wurde nachgewiesen.

- 1 mg/l = 1 g/m³; 1 g/l = 1 kg/m³; 1 kg/m³ = 1.000 mg/l.
- 1 m³/d = 1/24 m³/h **als Tagesmittelwert**; bei intermittierendem Betrieb ist der tatsächliche Betriebsstrom separat zu berücksichtigen.
- 1 t = 1.000 kg; 1 €/t = 0,001 €/kg; 1 kg/(kg/l) = 1 l.
- TS in Massenprozent und TS in g/l sind nicht ohne Dichte identisch: `TS [kg/m³] = TS [% m/m] / 100 × Schlammρ [kg/m³]`. Bei angenommener Dichte 1.000 kg/m³ entsprechen 2,8 % näherungsweise 28 g/l.
- 1 kmol eines Stoffes hat numerisch die Masse seiner molaren Masse in kg. Die Referenzen verwenden P 30,973762, Fe 55,845, Al 26,9815385, Cl 35,45, S 32,065, O 15,999 und Na 22,989769 kg/kmol. Die Werte sind mit der Größenordnung der [NIST-Atommassen](https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ver=html) vereinbar; die hinterlegten Salzmassen sind gerundet.

## Übersicht und unabhängige Referenzen

Die Spalten „Handrechnung“ und „Anwendung“ nennen denselben geprüften Wert; weitere Teilergebnisse stehen in den automatisierten Tests. `η`, `x` und `a` sind dimensionslose Massenanteile, also Prozentangaben geteilt durch 100.

| Rechner | Eingaben und Formel | Dimensionsprüfung | Handrechnung → Anwendung | Status |
|---|---|---|---|---|
| Tagesfracht | Q = 1.000 m³/d, c = 50 mg/l; B = Q × c / 1.000 | m³/d × g/m³ = g/d; /1.000 = kg/d | 50 → 50 kg/d | Grün |
| Konzentration | B = 50 kg/d, Q = 1.000 m³/d; c = B × 1.000 / Q | kg/m³ × 1.000 = mg/l | 50 → 50 mg/l | Grün |
| Schlammbelastung | BSB₅ = 100 kg/d, V = 1.000 m³, TS = 4 kg/m³; B/(V × TS) | kg BSB₅/d / kg TS | 0,025 → 0,025 kg BSB₅/(kg TS·d) | Grün |
| Schlammalter | TS-Inventar = 10.000 kg, Abzug = 500 kg/d; Inventar/Abzug | kg / (kg/d) = d | 20 → 20 d | Gelb: Abzug muss den relevanten gesamten TS-Austrag abdecken. |
| SVI | SV₃₀ = 300 ml/l, TS = 3 g/l; SV₃₀/TS | (ml/l)/(g/l) = ml/g | 100 → 100 ml/g | Grün: repräsentative, zusammengehörige Messungen vorausgesetzt. |
| Aufenthaltszeit | V = 500 m³, Q = 1.000 m³/d; 24 × V/Q | d × 24 h/d = h | 12 → 12 h | Grün: hydraulische theoretische Aufenthaltszeit. |
| Dosierstrom | Q = 100 m³/h, D = 15 ml/m³; Q × D / 1.000 | ml/h / 1.000 = l/h | 1,5 → 1,5 l/h | Grün |
| Tankreichweite | Bestand = 10.000 l, Verbrauch = 500 l/d; Bestand/Verbrauch | l / (l/d) = d | 20 → 20 d | Grün: konstanter Verbrauch. |
| Chemikalienkosten | 100 kg/d, 0,4 €/kg; Verbrauch × Preis × Zeitraum | (kg/d) × (€/kg) × d = € | 40 €/d, 1.200 €/30 d, 14.600 €/365 d → jeweils gleich | Grün: Zeiträume sind explizit 30 bzw. 365 Tage. |
| Erweiterter Fällmittelrechner | Q = 1.000 m³/d, P = 4 → 1 mg/l, β = 2 mol Fe/mol P, Zuschlag 0 %, Metall 10 %, ρ = 1,2 kg/l, Preis = 0,4 €/kg | ΔP × Q → kg P/d; kg P/(kg/kmol) → kmol P; Verhältnis → kmol Fe; × kg/kmol → kg Fe; /Metallanteil → kg Produkt; /ρ → l | 3 kg P/d; 0,193712 kmol Fe/d; 10,8179 kg Fe/d; 108,1787 kg Produkt/d; 90,1489 l/d → 90,15 l/d | Gelb: Pges-Differenz als fällbare P-Fracht, β, Fällungsort und Produktdaten müssen anlagenbezogen validiert werden. |
| Dosierung nach Zulaufmenge | Q = 1.000 m³/d, 10 ppm Wirkstoff, Produkt 20 % Wirkstoff, ρ = 1,25 kg/l, Dosierzeit = 10 h/d; Wirkstoff = Q × ppm / 1.000; Produkt = Wirkstoff/a; Volumen = Produkt/ρ | m³/d × g/m³ / 1.000 = kg/d; kg/(kg/l) = l | 10 kg Wirkstoff/d, 50 kg Produkt/d, 40 l/d, 4 l/h → jeweils gleich | Gelb: ppm ≈ mg/l für Wasser; je nach gewähltem Dosierbezug gilt dies für Wirkstoff oder Handelsprodukt. Die gewählte Basis und konstante Tageslast müssen zutreffen. |
| TS-Durchsatz | Q = 10 m³/h, TS = 20 kg/m³, 8 h/d, 250 d/a; Q × TS; × Stunden; × Tage / 1.000 | kg/h → kg/d → t/a | 200 kg/h, 1.600 kg/d, 400 t/a → jeweils gleich | Gelb: TS muss eine Massenkonzentration sein; Demo-Daten unten klären. |
| Schlammkuchenmenge | Zulauf-TS = 1.000 kg/d, η = 90 %, Kuchen-TS = 30 %, 300 d/a; Kuchen = Zulauf-TS × η/x | kg TS/d / (kg TS/kg Kuchen) = kg Kuchen/d | 900 kg abgefangene TS/d; 3 t Kuchen/d; 900 t/a → jeweils gleich | Grün: konstante Anteile und Betriebsdauer. |
| Feststoffrückhalt | Zulauf = 10 m³/h × 20 kg/m³, Flüssigphase = 9 m³/h × 1 kg/m³; η = (200 − 9)/200 | (kg/h − kg/h)/(kg/h) = dimensionslos | 95,5 %; 191 kg TS/h abgefangen → jeweils gleich | Gelb: Ströme und Proben müssen zeitlich und bilanziell zusammenpassen; Demo-Daten unten klären. |
| Polymerbedarf | TS = 1.000 kg/h, Dosis = 5 kg WS/t TS, Wirkstoff = 50 %, ρ = 1,25 kg/l, 8 h/d, 250 d/a, Preis = 2 €/kg | kg TS/h / 1.000 × kg WS/t TS → kg WS/h; /a → kg Produkt/h; /ρ → l/h | 5 kg WS/h; 10 kg Produkt/h; 8 l/h; 20 t/a; 40.000 €/a → jeweils gleich | Gelb: Dosis muss ausdrücklich auf Wirkstoff, nicht Handelsprodukt, bezogen sein. |
| Entsorgungskosten | 2 t/d, 250 d/a, 100 €/t Entsorgung, 20 €/t Transport, 1.000 €/a fix; K = 2 × 250 × (100 + 20) + 1.000 | t/d × d/a × €/t + €/a = €/a | 500 t/a; 61.000 €/a; 122 €/t → jeweils gleich | Gelb: Tagesmenge und Entsorgungstage müssen dieselbe zeitliche Basis haben. |
| Vorher-Nachher-Vergleich | 1.000 t TS/a, η = 90 %, Kuchen-TS 30 → 40 %, Polymer 5 → 3 kg WS/t TS, Wirkstoff 50 %, Polymer 2 €/kg, Entsorgung 100 €/t | t TS/a / (kg TS/kg Kuchen) → t Kuchen/a; Polymerdosis → kg Produkt/a; beides × Preis → €/a | Kuchen 3.000 → 2.250 t/a; Gesamtkosten 320.000 → 237.000 €/a; Einsparung 83.000 €/a → jeweils gleich | Gelb: TS-Jahresfracht und Rückhalt konstant; weitere Kosten und Änderungen der Bilanzgrenzen sind nicht enthalten. |

## Fällmittel: Stoffmengen, Ionen und Kosten

Für den Tabellenfall gilt: 1.000 m³/d × 3 mg P/l / 1.000 = 3 kg P/d; 3/30,973762 = 0,09685617 kmol P/d; bei β = 2 sind das 0,19371234 kmol Fe oder Al pro Tag.

- **FeCl₃:** 0,19371234 kmol Salz/d × 162,204 kg/kmol = 31,4209 kg Salz/d. Chlorid: 3 × 0,19371234 × 35,45 = 20,6013 kg Cl/d. Anwendung: 31,421 kg Salz/d in den Details und 20,601 kg Cl/d. Bei 50 % Zuschlag: 16,2268 kg Fe/d.
- **Al₂(SO₄)₃:** 0,19371234/2 = 0,09685617 kmol Salz/d; × 342,151 = 33,1394 kg/d. Sulfat: 3 × 0,09685617 × (32,065 + 4 × 15,999) = 27,9123 kg/d. Anwendung: 33,139 bzw. 27,912 kg/d.
- **NaAlO₂:** 0,19371234 × 81,970 = 15,8786 kg Salz/d; Natrium = 0,19371234 × 22,989769 = 4,4534 kg/d. Anwendung: 15,879 bzw. 4,453 kg/d.
- **Kosten Fe-Handelsprodukt:** 108,1787 kg/d × 0,4 €/kg = 43,2715 €/d; × 30 = 1.298,1439 €; × 365 = 15.794,0840 €. Anwendung: 43,27 €, 1.298,14 €, 15.794,08 €. Die getrennt geprüfte Übernahme 380 €/t ergibt 0,38 €/kg.
- Der Ioneneintrag ist eine **theoretische** stöchiometrische Abschätzung für das angenommene reine Salz. Reale Handelsprodukte können Hydrate, freie Säure, weitere Bestandteile und andere Metallgehalte aufweisen. Gemischprodukte ohne eindeutige Summenformel werden deshalb nicht als eindeutig berechnet.

## Grenzfälle und Befunde

- Tests prüfen negative Eingaben, Null in relevanten Nennern, 0 % und 100 % an repräsentativen Stellen, fehlende optionale Preise sowie 100 % Wirkstoff. Eine Nullfracht ist zulässig; Nullen in Nennern werden zurückgewiesen.
- Der Fällmittelrechner berechnet bei Zielwert gleich Istwert eine P-Differenz, P-Fracht, Produktmenge und Kosten von null. Ein Zielwert über dem Istwert wird weiterhin zurückgewiesen. Die übrigen Eingaben, insbesondere positive Nenner, bleiben auch bei Nullbedarf erforderlich.
- **Demo-Daten, potenziell hoher Einfluss:** Beide Felder bezeichnen den Zulauf der Entwässerung. Für fünf Demo-Vorgaben wurden daher bei angenommener Dichte von 1.000 kg/m³ die Werte in g/l angepasst: Lindenstadt 28, Seeblick 31, Bergtal 35, Industriekläranlage West 42 und Sonnenfeld 24. Die Prozentwerte bleiben unverändert. Die Korrektur gilt auch für die entsprechenden Preview-Vorgaben. Andere Demoanlagen besitzen kein befülltes Wertepaar; die eingebaute Testanlage hat keinen g/l-Wert. Bestehende gespeicherte Demo-Snapshots und Benutzerdaten wurden nicht migriert; gespeicherte Altdaten können daher weiterhin abweichen. Bei realen Messdaten sind Probe, Prozentbasis und tatsächliche Dichte zu prüfen.
- Die Formel des TS-Durchsatzes verwendet den stündlichen Betriebsstrom und die angegebenen Betriebsstunden. Bei Tagesmittelwerten ist die Umrechnung auf tatsächliche Betriebszeit gesondert sicherzustellen.
- Es wurde in den Referenzfällen **kein eindeutiger Formel- oder Einheitenfehler** nachgewiesen. Die Bewertung ist auf die geprüften Eingaben und die beschriebenen Modellannahmen begrenzt.

## Zusätzliche Quellen

- [NIST: Atomgewichte und Isotopenzusammensetzungen](https://www.nist.gov/pml/atomic-weights-and-isotopic-compositions-relative-atomic-masses).
- [TS-Massenanteil, Dichte und Umrechnung in Trockenmasse](https://www.odenviroequipment.com/resources/calculate-dry-solids-sludge/).
- [SVI: Absetzvolumen und MLSS-Basis](https://atlasofengineering.com/environmental-engineering/sludge-volume-index/).

## Modul 1: Frachtbilanz und Fällmitteloptimierung

- Zulauf- und Ablauffrachten verwenden die jeweils zugehörige Menge und Konzentration; ohne getrennte Mengen wird der gemeinsame Volumenstrom verwendet. Jahreswerte benötigen ausdrücklich eingegebene Betriebstage und setzen die Tagesfracht an diesen Tagen als konstant voraus.
- Die chemisch zu eliminierende P-Fracht stammt entweder unmittelbar aus der Eingabe oder aus Ablaufmenge × (P-Ablauf − P-Ziel). Der Zielwert darf den Ablaufwert nicht überschreiten; bei Gleichheit ist der Bedarf null. Zulauf-/Ablauf-Frachtbilanz und dieser zusätzliche Sollbedarf sind unterschiedliche Bezugsgrößen.
- FeCl₃ mit 30 Gew.-% wasserfreiem Salz entspricht näherungsweise 10,33 Gew.-% Fe; Beta 1 und 0 % Zuschlag sind editierbare Annahmen, keine Produktanalyse. Bei vorhandenem Produktnamen wird diese FeCl₃-Vorgabe nicht als dessen Zusammensetzung unterstellt.
- Für Mischprodukte sind beide elementaren Metallgehalte erforderlich. Das gemeinsame Verhältnis `(mol Fe + mol Al)/mol P` wird mit dem angenommenen Beta-Faktor bewertet. Es handelt sich nicht um eine Aussage gleicher Wirksamkeit der beiden Metalle in jeder Anlage.
- Umrechnungen des Istverbrauchs benötigen je nach Einheit Produktdichte, Dosierzeit, Volumenstrom oder Betriebstage. Bei ml/m³ und unterschiedlichen Zu-/Ablaufmengen muss der zur Dosierstelle passende Bezugsvolumenstrom gewählt werden. Ohne ausreichende Angaben bleiben davon abhängige Ergebnisse unberechnet.
- Die angegebene Feststoffkennzahl in kg/kg Produkt und die Säurekapazitätskennzahl in mol/kg Produkt müssen produktspezifisch validiert sein. Ein positiver Säurekapazitätswert bezeichnet Verbrauch, ein negativer Zunahme. Ohne Kennzahlen erfolgt keine Abschätzung; eine pH-Prognose wird nicht erstellt.
- Die ausgewiesene Nettoeinsparung ist ausschließlich eine Chemikalienkosten-Differenz und somit ein Teilergebnis. Energie-, Entsorgungs-, Investitions- und sonstige Kosten sind nicht enthalten. Die regelbasierten Hinweise sind Prüfoptionen, keine zugesicherte Wirkung.
- Modulstände werden explizit und getrennt je Anlage und Arbeitsbereich im lokalen Speicher abgelegt. Das Laden und Zurücksetzen erfordert einen bewussten Klick; bestehende Anlagenwerte werden dadurch nicht verändert.
- Funktionsumfang, Empfehlungsregeln, Ergebnisvertrag und verbleibende Einzelrechner stehen in der [Anforderungsmatrix für Modul 1](modul-1-anforderungsmatrix.md).
