import React, { useRef } from "react";
import { Keyboard } from "react-native";
import Search from "lucide-react-native/icons/search";
import X from "lucide-react-native/icons/x";
import { View, TextInput, Pressable, Tint } from "./Theme";

export function NativeSettingsSearchField({ query, filter }) {
  const field = useRef(null);
  const finish = () => {
    field.current?.blur();
    Keyboard?.dismiss?.();
  };
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingHorizontal: 14,
        borderRadius: 24,
        backgroundColor: "#191919",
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
