# R44.4b – gemeinsame Schreiboperationen (Aufgaben und Termine)

Feature-Branch only. Keine Aktivierung, keine Migration, kein Deployment.
- Globale und anlagenbezogene manuelle Aufgaben: gemeinsame Anlage, Statuswechsel
  und Löschung (Löschfunktion in Anlagenakte).
- Terminformular: Anlegen/Bearbeiten, Kalender-Abschluss, Löschen; vorhandene
  Konfliktprüfung, Kalender-Rücksprung und Wiedervorlage bleiben erhalten.
- Der synchrone Legacy-Adapter verwendet weiterhin die bisherige autoritative
  localStorage-Speicherung, stellt aber die vorigen Felder bei Fehlern wieder her.
- Dieselben Operationen sind über den revisionsgesicherten IndexedDB-Writer
  nutzbar. Es wird genau die adressierte Anlage geändert; keine Änderung
  bewirkt keine neue Revision. Test ausschließlich in storage-test.
- Noch nicht umgestellt: laufende Besuchsdokumentation (Messwerte, Fotos,
  Befunde), automatische Aufgaben/Wiedervorlagen, übrige Stammdatenformulare,
  Vertrieb und weitere direkte Schreiber. Kein produktiver Cutover.
- Abnahme: Node-Transaktionsmodell plus native Chromium-Tests mit synthetischen
  Daten. Test auf iPhone/Safari und vollständige Backup-/Restore-Abnahme vor
  produktiver Umschaltung bleiben erforderlich.
