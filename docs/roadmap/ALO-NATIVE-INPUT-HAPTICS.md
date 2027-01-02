# NATIVE-SYS: Android-Tippfeedback (Teilfunktion)

- Alo's vorhandener Schalter für Vibration/Haptik steuert nun Android-Klickfeedback auch für die gemeinsamen Theme-Buttons. Die direkte Kontrollzentrum-Tippfunktion nutzt denselben Weg, ohne zusätzlich grobe Tipp-Vibrationen abzufeuern.
- Native Android `View.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)` auf dem sichtbaren, fokussierten App-Fenster; nicht beim Start, im Hintergrund oder auf deaktivierten Buttons. Kein Überschreiben des Android-Systemschalters, keine zusätzliche Berechtigung und kein eigener Vibrationsmodus. Gemeinsame native Mindestpause von 60 ms schützt gegen doppelte/schnelle Impulse.
- Haptik ist Eingabefeedback, keine Erfolgsmeldung für Aktionen. Bei fehlendem oder verweigertem Feedback funktionieren die ursprünglichen Aktionen unverändert.
- Synthetische tatsächliche Theme-Klicktests für Hell/Dunkel, ausgeschaltete Kontopräferenz, abgelaufenen Kontolease, deaktivierte Buttons, alternative Plattformen und Fehler der Brücke. APK-Guard-Fixture 10/10; Offline-Emulator verwendet exakt gepinnte, wirkungslose Stub-Brücken. CI und echte Samsung-Hardwareprüfung bleiben offen.
- Android führt den Effekt gemäß Geräteeinstellung aus; kein Versprechen, dass jedes Gerät fühlbar vibriert. Vorhandene separate Erinnerungs- und Trainings-Endesignalpfade bleiben in diesem PR unverändert.

Referenz: [Android Developers – Haptic feedback](https://developer.android.com/develop/ui/views/haptics/haptic-feedback).
