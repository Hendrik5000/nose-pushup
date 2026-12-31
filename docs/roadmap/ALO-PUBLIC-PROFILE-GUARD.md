# Öffentliche Alo-Profile: begrenzte Freigabe und korrektes Backend

Der bestehende öffentliche Profil-Link bleibt ohne Anmeldung nutzbar, wenn das
Profil ausdrücklich freigegeben wurde. Der Supabase Advisor beanstandet die
öffentlich ausführbare SECURITY-DEFINER-Funktion `public.public_profile`.
Die bisherige Funktion prüft bereits `public_enabled`; es gibt keinen Beleg
dafür, dass ein privates Profil veröffentlicht wurde.

- Die öffentliche Signatur und bestehende acht Profilfelder bleiben bestehen.
  Privilegierter Lesezugriff liegt in einem eigenen privaten Schema, mit festem
  leerem Suchpfad; die öffentliche RPC ist SECURITY INVOKER. Keine neuen
  Leserechte an der Profiltabelle.
- Leere/zu lange Anfragen und mehrdeutige Slugs geben keinen Treffer zurück.
  Groß-/Kleinschreibung und Leerraum am Rand bleiben kompatibel.
- Der öffentliche Server-Handler verwendet dieselbe geprüfte öffentliche
  Projektkonfiguration wie Alo. Kein Fallback in ein altes Lovable-Projekt und
  kein Service-Role-/Secret-Key für diese öffentliche Route.
- Keine Änderung an Profilfreigaben, vorhandenen Profilwerten oder Datenbankzeilen.

Abnahme: vier isolierte Tests mit synthetischen Profilen, echten
Postgres-Rollen/RLS und Schlüsselarten. Vollständige CI, Migration und Live
gesondert prüfen; Produktionsprofile nicht öffnen oder verändern.
