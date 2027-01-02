# Native Verbindungs-Check

Das echte Android-Werkzeug zeigt vier tatsächliche, grobe
Gerätezustände: die vom Betriebssystem bestätigte/noch nicht bestätigte
Internetverbindung, vorhandene Mikrofon-Berechtigung, Medienlautstärke über
null/stumm und die Kategorien verfügbarer Audioausgaben. Es nutzt
ConnectivityManager, PackageManager und AudioManager, keine WebView und
keine Netzwerk-Anfrage. Fehlende Berechtigungen/API-Ergebnisse erscheinen
als unbekannt und werden nicht automatisch nachgefordert. Keine Geräte-
namen, Adressen, SSIDs, Standort-, Konto- oder sonstige private Daten.

Die native Karte stellt klar: ein Android-bestätigtes Netz ist kein
Erreichbarkeitsnachweis für Alo/Mira; gemeldete Ausgaben sind kein Beweis
hörbaren Tons oder des ausgewählten Audio-Wegs; Mikrofonberechtigung ist
keine Aufnahme. Die Nexus-Anruffunktion bleibt vollständig deaktiviert.
Keine Aufzeichnung, Lautsprechertest, Anbieteranfrage, XP oder Speicherung.
Die kontrollierte native Brücke liefert ausschließlich vier feste Felder;
unbekannte Werte und inaktive Tool-/Kontositzungen werden verworfen. Auch
das isolierte Offline-x86-Paket kann nur seinen eigenen lokalen OS-Status
lesen; die exakt geprüfte Kotlin-Quelle und eine einzige native JS-Bindung
sind in der Offline-Prüfung abgesichert.

Lokale reine Adapter-/Lease-Tests, tatsächliche JSX-Interaktionsprüfung
mit synthetischer Geräteantwort, vollständige lokale Offline-Isolations-
Prüfung und acht bisherige Paket-Guard-Tests bestanden. Die neue Brücke
muss in den echten APK/AAB-Paketen nachgewiesen werden. Reale Samsung-
Gerätezustände, akustischer Test, Mikrofon-Pegel und Web-Verbindungs-
prüfung sind weiterhin getrennte Abnahmen. Katalogstatus bleibt teilweise.
