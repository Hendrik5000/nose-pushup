# Mira Live Sperrbildschirmstatus (Android)

Mira Live ist ein KI-Sprachdialog, kein Telefon-/Nexus-Anruf. Dieses Modul verwendet ausschließlich einen eigenen lokalen, generischen Benachrichtigungskanal. Nur ein expliziter Tap im aktuellen Sprachdialog startet die Anzeige. Kein Konto, Name, Transkript, Stimme, Anbieter oder Gesprächsinhalt verlässt dabei die App; das Modul erfasst keinerlei Audio und startet keinen Dienst.

Während eines tatsächlich laufenden Hör-/Antwort-/Sprechvorgangs fordert das Modul auf Android 16 eine standardformatierte hervorgehobene Live-Benachrichtigung an. Der tatsächliche Systemstatus wird abgefragt; Samsung entscheidet die verfügbare Oberfläche. Bereitschaft und Pause sind normale Benachrichtigungen (maximal 60 Sekunden), keine vorgetäuschte Live-Aktivität. Native Host-Pause entfernt die Hervorhebungsanforderung, unabhängig von JS. Ende, Besitzer-/Sitzungswechsel, Ausblenden, Abmeldung und Ablauf stoppen die Anzeige; ohne erneuten ausdrücklichen Tap wird nichts erneut veröffentlicht. Die maximale Anzeigezeit pro Opt-in beträgt zehn Minuten.

Integration: `useNativeMiraLiveStatus({ sessionKey, phase, paused })` vor dem frühen Rückgabepfad des minimierten Sprachdialogs, `control` im Modal anzeigen. Der Schlüssel ist ein zufälliger, flüchtiger Sitzungsschlüssel, kein Konto-Identifier. Die Audio-Sicherheitslogik bleibt beim Sprachdialog selbst und muss weiterhin Audio im Hintergrund anhalten.

Android-Dokumentation: https://developer.android.com/develop/ui/views/notifications/live-update
Samsung: https://www.samsung.com/de/support/mobile-devices/so-verwendest-du-die-now-bar-auf-dem-sperrbildschirm-deines-samsung-galaxy-gerats/

Lokale Controller-Prüfung: `node native-mira-live-status-check.cjs`. Native Kompilierung und echter Samsung-Gerätetest stehen aus. Keine Now-Bar-Garantie.
