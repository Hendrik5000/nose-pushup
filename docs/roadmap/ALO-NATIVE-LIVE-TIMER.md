# Android Live-Timer / Vorbereitung für Samsung Now Bar

Erster bewusst begrenzter nativer Schritt: Trainingsseite, laufende Satzpause
→ explizit „Timer auf Sperrbildschirm anzeigen“ wählen. Normale App-Timer
funktionieren unverändert, auch bei verweigertem Benachrichtigungsrecht.

- Android 8+ lokale NotificationChannel-Benachrichtigung, laufender Countdown
  aus echtem Endzeitpunkt, zeitbegrenzte Entfernung durch das System.
  Kein Hintergrundservice, kein Wake Lock, keine netzseitige Aufgabe.
- Bei Android 16+ wird **nur** die offizielle Promotion per Extra
  `android.requestPromotedOngoing` angefragt; ob Android/One UI das annimmt
  ist eine OS-/Geräteentscheidung. Native Rückmeldung bedeutet „angefordert“,
  nicht „in Now Bar sichtbar“. Kein Nachbau mit privater Samsung-API.
- Explizite Nutzeraktion vor Benachrichtigungsfreigabe. Ausschließlich
  generische Satzpause und Zeit, keine Nutzer-/Gesundheitsdaten, keine
  fremden Benachrichtigungen oder Zugriff auf andere Apps. Gleiches
  Konto/Screen bleibt Voraussetzung für Aktualisierungen; Ausblenden,
  Pausenende, Kontowechsel oder Verlassen des Screens räumt auf.
- Eigene lokale Lease/Token und Serialisierung verhindern verspätete
  Permission-/Bridge-Receipts. Genau eine aktive systemseitige Anzeige,
  aktiver anderer Token wird nicht überschrieben; OS-Timeout als zweite Grenze.
- Offline-Emulator blockiert POST_NOTIFICATIONS und POST_PROMOTED_NOTIFICATIONS,
  native Bridge zusätzlich fail-closed bei Emulator-Paket-ID. Signierte
  APK/AAB-Prüfung verlangt tatsächlich gebündeltes Modul. Pure Tests prüfen
  Consent/deny, unveränderte/angepasste Deadline, Ablauf und stale cleanup.
- Noch offen: tatsächliche Kotlin-/Android-CI, echte ARM64-Geräteprobe auf
  Samsung Galaxy S24 Ultra mit passender One UI, tatsächliche Now-Bar-Anzeige,
  erweiterte laufende Trainings (bestehende Workout-Pause beim Hintergrund
  bleibt absichtlich unverändert) und Health/Widgets/Wear OS.

Offizielle Referenzen: https://developer.android.com/develop/ui/views/notifications/live-update
und https://www.samsung.com/de/support/mobile-devices/so-verwendest-du-die-now-bar-auf-dem-sperrbildschirm-deines-samsung-galaxy-gerats/

## Zusammen mit Android 1.0.19

Die drei separaten nativen Module für Bewegung, Metronom und Live-Timer
bleiben registriert. Die Offline-Emulatorprüfung erlaubt deren Zugriffe nur
im jeweiligen vorgesehenen Adapter und weist auch Querzugriffe auf die
jeweils anderen Module zurück. Die Metronom- und Trainingsprüfungen laufen
unverändert zusätzlich zum Timer-Controller-Test.
