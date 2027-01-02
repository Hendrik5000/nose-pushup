import React, { useRef } from "react";
import { Keyboard } from "react-native";
import Search from "lucide-react-native/icons/search";
import X from "lucide-react-native/icons/x";
import { View, TextInput, Pressable, Tint } from "./Theme";

export function NativeSettingsSearchField({
  query,
  filter,
  resultCount = 0,
  backgroundColor = "#191919",
}) {
  const field = useRef(null);
  const finish = () => {
    field.current?.blur();
    Keyboard?.dismiss?.();
  };
  return (
    <View
      originalColors
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minHeight: 48,
        paddingHorizontal: 14,
        borderRadius: 24,
        backgroundColor,
      }}
    >
      <Tint icon={Search} size={19} color="#ccc" />
      <TextInput
        ref={field}
        style={{ flex: 1, minHeight: 44, minWidth: 0, color: "white", fontSize: 16 }}
        returnKeyType="search"
        submitBehavior="blurAndSubmit"
        onSubmitEditing={finish}
        accessibilityLabel="In Einstellungen suchen"
        accessibilityHint={
          query.trim()
            ? resultCount === 1
              ? "Ein Treffer gefunden"
              : resultCount + " Treffer gefunden"
            : "Suche nach Einstellung, App oder Kurzbeschreibung."
        }
        autoComplete="off"
        autoCorrect={false}
        placeholder="In Einstellungen suchen"
        placeholderTextColor="#aaa"
        value={query}
        onChangeText={(value) => filter?.(value)}
        maxLength={200}
      />
      {!!query && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Einstellungssuche zurücksetzen"
          onPress={() => {
            filter?.("");
            finish();
          }}
          style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Tint icon={X} size={19} color="#aaa" />
        </Pressable>
      )}
    </View>
  );
}
