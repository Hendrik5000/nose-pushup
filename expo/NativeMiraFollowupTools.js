import React, { useEffect, useRef, useState } from "react";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import { Pressable, Text, Tint, View } from "./Theme";

// This is the deterministic, composer-only Web follow-up feature.
// The separate Web KI review and comparison workflows are not implemented here.
export function NativeMiraFollowupTools({ snapshot, onChoose }) {
  const [expanded, setExpanded] = useState(false);
  const mounted = useRef(true);
  const latest = useRef(snapshot);
  latest.current = snapshot;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  if (!snapshot?.options.length) return null;
  const current = () => mounted.current && latest.current === snapshot;
  return (
    <View
      style={{
        marginVertical: 8,
        borderWidth: 1,
        borderColor: "#353535",
        borderRadius: 16,
        paddingHorizontal: 12,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Folgefragen"
        accessibilityState={{ expanded }}
        onPress={() => {
          if (current()) setExpanded((value) => !value);
        }}
        style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 }}
      >
        <Text style={{ color: "#b9b9b9", fontSize: 13, flex: 1 }}>Folgefragen</Text>
        <View style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}>
          <Tint icon={ChevronDown} size={16} color="#b9b9b9" />
        </View>
      </Pressable>
      {expanded && (
        <View style={{ gap: 6, paddingBottom: 10 }}>
          <Text style={{ color: "#b9b9b9", fontSize: 12 }}>Weiterfragen · nur als Entwurf</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {snapshot.options.map((option) => (
              <Pressable
                key={option.id}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                onPress={() => {
                  if (current()) onChoose(snapshot, option.id);
                }}
                style={({ pressed }) => ({
                  minHeight: 44,
                  justifyContent: "center",
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: "#565656",
                  paddingHorizontal: 12,
                  opacity: pressed ? 0.65 : 1,
                })}
              >
                <Text style={{ color: "#fafafa", fontSize: 12, fontWeight: "500" }}>
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}
