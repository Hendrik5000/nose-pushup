# Alo News als eigenständige App

News ist ein normales Alo-App-Ziel (`news`, `/news`) mit Zeitungssymbol in der App-Bibliothek unter KI & Kommunikation, Home und dem eingebauten Katalog. Es ist ohne Installation in Spotlight auffindbar und kann wie andere Katalogtreffer als Suchfavorit angeheftet werden. Nachrichten, Neuigkeiten, Updates und Events führen zum vorhandenen News-Bereich. Mira kann die Seite über die bestehende App-Registry öffnen. Die Seite startet beim Öffnen keine KI-Recherche.

News darf in das Dock, in Dock-Ordner und Profile aufgenommen werden. Der produktive Konto-Dock-Validator erlaubt die neue ID jedoch noch nicht; deshalb wird eine News-enthaltende Dock-Anordnung ausdrücklich separat und nur für das aktuelle Konto auf dem aktuellen Gerät gespeichert. Bestehende Konto-Dock-Zeilen, alte lokale Layouts und Standardvorgaben bleiben unverändert. Auch nach dem Entfernen von News werden weitere lokale Änderungen nicht stillschweigend in das Konto übertragen. Eine kompatible Anordnung kann bewusst übernommen werden; die Rückkehr zum bisherigen Konto-Dock fordert eine eigene Bestätigung zum Verwerfen der lokalen Fassung. Der lokale Schlüssel ist backend- und kontogebunden.

Eine separat vorbereitete, versionierte Cloud-Allowlist-Erweiterung wird nicht in diesem PR angewendet. Die News-Katalogregistrierung erweitert weder die Autoren-Aktions- noch die Autoren-Icon-Allowlist in Supabase.

Abnahme: gezielte lokale Registry-, Marketplace-, Suchfavoriten-, Dock- und Kontogrenztests; TypeScript, Lint, Prettier; hinzugefügte Browser-Szenarien bei 320/390 px testen die sichtbare App, Suche, Dock-Neubelegung, Konto-Dock-Erhalt, Wiederladen und explizite Rückkehr. Echte Browser-CI und Veröffentlichung stehen vor dem Merge aus; keine produktive Datenbankänderung.
