# ALO-148 — Saisonpass ohne Kaufzwang (inaktiver Entwurf)

Die bestehenden Ranglisten, Münzen, XP und historischen Saisonstände bleiben unangetastet. Dieser separate, nur lesende RPC liefert ausschließlich eine Anzahl eigener, bereits bestätigter und nicht doppelt zählbarer Ereignisse im aktiven UTC-Saisonzeitraum. Der persönliche Pass zeigt feste kostenlose visuelle Meilensteine, ohne Punkte, Münzen, Shop-Artikel oder Rechte zu vergeben.

**Nicht aktivieren**, bevor die produktive Version von 20261228121000_verified_season.sql überprüft, die unabhängige vertrauenswürdige Nachweisquelle (ALO-150) eingerichtet und separat freigegeben ist. Selbst erfasste Trainings, alte Saisonpunkte und vom Client angegebene Ereignis-IDs sind keine Nachweise. Kein direkter Zugriff auf die Nachweistabelle, auch nicht über eine neue Rolle. Dieser Entwurf allein erzeugt keine Nachweise. Keine produktive Ausführung.

Isolierte Prüfung: siehe tests/verified-season-pass-db.test.ts; synthetische Teilnehmer, Gast und Fremdkonto, Saisonzeitraum, doppelte Belege, unveränderte historische Punktestände.
