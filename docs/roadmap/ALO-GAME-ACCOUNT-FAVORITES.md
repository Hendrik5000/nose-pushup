# Spielfavoriten im eigenen Alo-Konto

Spielfavoriten der fünf Spiele im vorhandenen Spielkatalog sind nun eine
eng begrenzte Kontoeinstellung. Der bestehende Account-Abgleich verwendet
separate Revisionen und lässt Gästekonten lokal. Keine Spielstände, XP,
Session-Zahlen, Spielzeitpunkte, Grafikqualität, Steuerung oder sonstige
Nutzungsdaten werden mit dieser Einstellung übertragen.

- Nur die fünf Katalog-IDs sind als eindeutige Liste zulässig; eine ausdrücklich
  geleerte Favoritenliste ist gültig.
- Bestehende Favoriten aus dem verifizierten eigenen Geräte-/Kontobereich
  werden erhalten. Nicht mehr angebotene Spiel-IDs bleiben lokal und werden
  nie hochgeladen. Die Wiederherstellung der Kontofavoriten verändert keine
  anderen Felder im lokalen Spielespeicher.
- Bei abweichender erster Geräteauswahl oder konkurrierender Änderung wird
  nicht still überschrieben. Der Nutzer entscheidet im Spielkatalog zwischen
  Gerät und Konto; die lokale Favoritenauswahl bleibt als Sicherung erhalten.
- Der sichtbare Status unterscheidet lokal bestätigt, ausstehend und im Konto
  gespeichert.

Abnahme: vier neue isolierte Prüfungen einschließlich echter Postgres-RLS,
Revisionskonflikte, getrennte Konten und bestehende Datensätze; 36 lokale
Kontoeinstellungsregressionen insgesamt. Browserprüfung des Favoriten-Widgets
mit isoliertem Konto und unveränderter Historie; vollständige CI,
Produktivmigration und echte Mehrgeräteprüfung noch offen.
