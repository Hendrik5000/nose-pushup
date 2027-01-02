import React, { useEffect, useRef, useState } from "react";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import { View, Text, Pressable, Tint } from "./Theme";
import { nativeMiraModelNotice, readNativeMiraWebPreference } from "./mira-native-model";

const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const sub = { color: "#b9b9b9", fontSize: 13, lineHeight: 18 };
const label = { color: "#fafafa", fontSize: 14, fontWeight: "600", lineHeight: 20 };

/** Read-only, compact Mira status. It offers no unsupported model choices.
 * Use the captured shell account lease, optional verified backend gateway,
 * and only the receipt from the actual successful native transport response.
 */
export function NativeMiraModelNotice({ account, gateway, receipt, initialExpanded = false }) {
  const [expanded, setExpanded] = useState(initialExpanded);
  const [web, setWeb] = useState(null);
  const [pending, setPending] = useState(null);
  const sequence = useRef(0);
  useEffect(
    () => () => {
      sequence.current++;
    },
    [],
  );

  const notice = nativeMiraModelNotice(account, web, receipt);
  const busy = pending?.owner === account?.owner && pending?.epoch === account?.epoch;
  const read = async () => {
    if (!gateway || busy || !notice || !account.current()) return;
    const seq = ++sequence.current;
    const captured = { owner: account.owner, epoch: account.epoch };
    setWeb(null);
    setPending(captured);
    try {
      const result = await readNativeMiraWebPreference(account, gateway);
      if (sequence.current === seq && account.current()) setWeb(result);
    } finally {
      if (sequence.current === seq && account.current()) setPending(null);
    }
  };

  if (!notice) return null;
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Mira-Modell und Web-Auswahl"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={{ ...row, minHeight: 44, paddingHorizontal: 10, paddingVertical: 5 }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={label}>{notice.native}</Text>
          <Text style={sub}>{notice.actual}</Text>
        </View>
        <Tint
          icon={ChevronDown}
          size={17}
          color="#b9b9b9"
          style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}
        />
      </Pressable>
      {expanded && (
        <View style={{ gap: 8, paddingHorizontal: 10, paddingBottom: 8 }}>
          <Text style={label}>Gespeicherte Web-Auswahl</Text>
          <Text accessibilityLiveRegion="polite" style={sub}>
            {busy ? "Web-Auswahl wird überprüft …" : notice.web}
          </Text>
          <Text style={sub}>{notice.relation}</Text>
          <Text style={sub}>{notice.access}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !gateway || busy }}
            disabled={!gateway || busy}
            onPress={() => void read()}
            style={({ pressed }) => ({
              minHeight: 44,
              justifyContent: "center",
              alignSelf: "flex-start",
              borderRadius: 16,
              paddingHorizontal: 12,
              backgroundColor: "#ffffff12",
              opacity: !gateway || busy || pressed ? 0.6 : 1,
            })}
          >
            <Text style={label}>{busy ? "Wird geladen" : "Web-Auswahl lesen"}</Text>
          </Pressable>
          {!gateway && (
            <Text style={sub}>Kontoeinstellung ist auf diesem Gerät nicht verfügbar.</Text>
          )}
        </View>
      )}
    </View>
  );
}
