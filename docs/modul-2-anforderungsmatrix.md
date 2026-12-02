# Modul 2 – Biologische Prozessbewertung

## Abdeckung

| Anforderung | Umsetzung |
| --- | --- |
| Hydraulische Aufenthaltszeit | Beckenvolumen / Tagesvolumenstrom × 24 |
| BSB₅-Raumbelastung | BSB₅-Tagesfracht / Beckenvolumen |
| Trockensubstanzmasse im Belebungsbecken | Beckenvolumen × Trockensubstanzkonzentration cTS |
| Schlammbelastung | BSB₅-Tagesfracht / Trockensubstanzmasse im Belebungsbecken |
| Schlammalter | Trockensubstanzmasse / Feststoffaustrag; AFS im Ablauf optional zusätzlich |
| Schlammvolumenindex (ISV) | Schlammvolumen SV₃₀ / Trockensubstanzkonzentration cTS |
| Nährstoffverhältnis | Ist-Verhältnis und konfigurierbarer Richtwert, voreingestellt auf CSB:N:P = 100:10:1 |
| N-/P-Ergänzung | Defizite, Harnstoff- und Phosphorsäurebedarf, Volumenstrom und Kosten bei vorhandenen Produktdaten |
| Bioverfügbarer CSB | Separate Eingabe; Gesamt-CSB wird nur mit sichtbarem Warnhinweis ersatzweise verwendet |
| Säurekapazität | Optional: Nitrifikation, Denitrifikationsrückgewinnung und explizit eingegebene Chemikalieneffekte |
| Sauerstoff | Optional: 4,57 kg O₂/kg NH₄-N und 2,86 kg O₂-Äquivalent/kg NO₃-N; keine Energieprognose |
| Anlagenakte | Eindeutig zuordenbare Betriebswerte werden sichtbar vorbelegt |
| Speicherung | Getrennt nach Anlage und Arbeitsbereich im lokalen Speicher |
| Offline | Rechenkern und Oberfläche im Service-Worker-Cache |
| Responsiv | Gemeinsames Vollbreitenlayout für Desktop, iPad und iPhone |

## Fachliche Grenzen

Die Ergebnisse sind Stoffbilanzen und Orientierungswerte. Bioverfügbarkeit, Temperatur, Verfahren, Messstelle und Produktdaten müssen anlagenbezogen geprüft werden. Das Modul setzt bewusst keine universellen Freigabegrenzen für Schlammalter, Schlammvolumenindex (ISV) oder Nährstoffdosierung.
