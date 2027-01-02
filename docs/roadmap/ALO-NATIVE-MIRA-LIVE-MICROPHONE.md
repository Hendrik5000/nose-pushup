# Mira Live microphone lifecycle (Android)

Reported on a Samsung phone with microphone permission already granted:
the Mira Live screen showed "Das Mikrofon ist aus." The previous component
always requested permission, stopped on every AppState transition, and treated
a recognizer's end/no-speech as deliberate mute. These are concrete possible
causes, not a confirmed physical-device diagnosis.

Use the actual pinned expo-speech-recognition 3.0.1 permission read first. Ask
through the OS only when not granted and it may still be requested. If an
explicit permission dialog interrupts this exact start, wait for the grant
and a foreground return (bounded 8 seconds); never activate audio in the
background. Ordinary background transitions, user mute, leaving the session,
and account/lease loss cancel the attempt. Silence/end and Android
speech-timeout can rearm at most twice, then show an explicit retry message.
A valid final transcript still produces exactly one turn. Recognizer
availability, microphone access, capture, network and language errors are
distinguished. On Android only, if the default recognition service fails
and an alternative installed Google system recognizer is discovered, offer an
explicitly labelled optional button with audio-processing disclosure. No
automatic service change, no new permissions, recording persistence or paid AI
provider calls. The existing speech plugin exposes only the narrow package
visibility for Google and Samsung speech services; Nexus voice calls remain
disabled.

The actual Conversation component lifecycle is exercised by a synthetic
native-event harness (granted/denied permission, foreground return, cancellation,
no-speech and duplicate terminal events, availability, real result callback).
Android device recognition and audio are still to be verified on Samsung.
