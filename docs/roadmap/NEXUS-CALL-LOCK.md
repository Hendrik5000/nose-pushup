# Nexus Sprach- und Videoanrufe gesperrt

Nexus-Anrufe sind unabhängig von Gerätefähigkeit und Kontoart global deaktiviert. Chats, Sprachnachrichten, bisherige Einträge im Postfach und Miras eigener Sprachmodus bleiben unverändert.

- Der Call-Provider wird nicht gemountet (keine Abfragen, Echtzeit-Abonnements, Anrufdialoge, Rückrufe, Peer-Verbindungen oder Medienzugriffe).
- RPC-Adapter, Serveraktionen und Relay-Vergabe verweigern neue Anrufe. Eingehende Anruf-Pushs und Aktionen alter Anrufbenachrichtigungen werden nicht zugestellt bzw. ignoriert. Der aktualisierte Service Worker schließt beim Aktivieren alte Anrufbenachrichtigungen.
- Die getrennte SQL-Migration sperrt alle fünf Aufruf-RPCs und blockiert offene Anrufzustände sowie neue Signale auch bei bereits autorisierten, verspäteten Aufrufen. Bereits offene Anrufe werden sauber beendet; Teilnehmer-Leserechte bleiben bestehen.
- Mira beschreibt die Sperre, statt eine aktive Anruffunktion vorzutäuschen.
- Reaktivierung ausschließlich nach eigener Freigabe und geprüfter Migration; keine automatische Reaktivierung.
