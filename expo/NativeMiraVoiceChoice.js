import React, { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { View, Text, Pressable, useTheme } from "./Theme";
import { NATIVE_MIRA_TEMPOS } from "./native-mira-voice-choice";

const sub = { color: "#b9b9b9", fontSize: 13, lineHeight: 19 };
const title = { color: "#fafafa", fontSize: 15, fontWeight: "600", lineHeight: 20 };

function Button({
  label,
  accessibilityLabel = label,
  press,
  disabled = false,
  selected,
  main = false,
}) {
  const { light } = useTheme();
  const active = selected || main;
  return (
    <Pressable
      originalColors
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, ...(selected !== undefined ? { selected } : {}) }}
      disabled={disabled}
      onPress={press}
      style={{
        minHeight: 44,
        padding: 10,
        borderRadius: 13,
        backgroundColor: active ? (light ? "#171717" : "#fafafa") : light ? "#ededed" : "#272727",
        opacity: disabled ? 0.5 : 1,
        justifyContent: "center",
      }}
    >
      <Text
        originalColors
        style={{
          color: active ? (light ? "white" : "#171717") : light ? "#171717" : "#fafafa",
          fontSize: 14,
          fontWeight: "600",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function NativeMiraVoiceChoice({
  choice,
  ready,
  error,
  current,
  listVoices,
  saveChoice,
  previewVoice,
}) {
  const [draft, setDraft] = useState(choice);
  const [voices, setVoices] = useState([]);
  const [listStatus, setListStatus] = useState("loading");
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [previewStatus, setPreviewStatus] = useState("");
  const live = useRef(true),
    listing = useRef(0),
    stopPreview = useRef(null),
    writing = useRef(false);
  const allowed = () => live.current && current();
  const dirty = draft.voice !== choice.voice || draft.tempo !== choice.tempo;
  const selected = voices.find((voice) => voice.identifier === draft.voice);
  const german = voices.filter((voice) => voice.language.toLowerCase().split("-")[0] === "de");
  const offered = (german.length ? german : voices).slice(0, 100);
  function stop() {
    stopPreview.current?.();
    stopPreview.current = null;
  }
  async function refresh() {
    if (!allowed()) return;
    stop();
    setPreviewStatus("");
    const version = ++listing.current;
    setListStatus("loading");
    try {
      const available = await listVoices();
      if (!allowed() || version !== listing.current) return;
      setVoices(available ?? []);
      setListStatus(available?.length ? "ready" : "unavailable");
    } catch {
      if (allowed() && version === listing.current) setListStatus("unavailable");
    }
  }
  useEffect(() => {
    live.current = true;
    void refresh();
    const background = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        stop();
        if (allowed()) setPreviewStatus("Wiedergabe im Hintergrund gestoppt.");
      }
    });
    return () => {
      background.remove();
      live.current = false;
      listing.current++;
      stop();
    };
  }, []);
  useEffect(() => {
    setDraft(choice);
  }, [choice.voice, choice.tempo]);
  async function apply() {
    if (!allowed() || !ready || !dirty || writing.current || (draft.voice && !selected)) return;
    stop();
    setPreviewStatus("");
    writing.current = true;
    setSaving(true);
    setStatus("");
    try {
      const result = await saveChoice(draft, voices);
      if (allowed())
        setStatus(
          result.status === "saved"
            ? "Stimme und Tempo auf diesem Gerät gespeichert."
            : "Speicherung nicht bestätigt. Bitte erneut versuchen.",
        );
    } finally {
      writing.current = false;
      if (allowed()) setSaving(false);
    }
  }
  function preview() {
    if (!allowed() || (draft.voice && !selected)) return;
    stop();
    setPreviewStatus("Stimme wird vorbereitet …");
    stopPreview.current = previewVoice(draft, selected?.language || "de-DE", (message) => {
      if (allowed()) setPreviewStatus(message);
    });
    if (!stopPreview.current) setPreviewStatus("Wiedergabe gerade nicht verfügbar.");
  }
  return (
    <View style={{ gap: 10 }}>
      <Text style={title}>Stimme</Text>
      <Text style={sub}>
        Android-Systemstimmen, die auf diesem Gerät verfügbar sind. Der Hersteller des
        Sprachausgabedienstes kann Netzwerkstimmen verwenden; Alo startet keine kostenpflichtige
        KI-Anfrage.
      </Text>
      <Button
        accessibilityLabel="Stimme auswählen"
        label={
          draft.voice
            ? (selected?.name ?? "Gespeicherte Stimme nicht verfügbar")
            : "Automatisch (Systemstimme)"
        }
        disabled={saving}
        press={() => {
          if (allowed()) setExpanded(!expanded);
        }}
      />
      {expanded && (
        <View style={{ gap: 6 }}>
          <Button
            label="Automatisch (Systemstimme)"
            selected={!draft.voice}
            disabled={saving}
            press={() => {
              if (!allowed()) return;
              stop();
              setDraft({ ...draft, voice: "" });
              setExpanded(false);
            }}
          />
          {offered.map((voice) => (
            <Button
              key={voice.identifier}
              label={`${voice.name} · ${voice.language}${voice.quality === "Enhanced" ? " · Erweitert" : ""}`}
              selected={draft.voice === voice.identifier}
              disabled={saving}
              press={() => {
                if (!allowed()) return;
                stop();
                setDraft({ ...draft, voice: voice.identifier });
                setExpanded(false);
              }}
            />
          ))}
        </View>
      )}
      {listStatus === "loading" && <Text style={sub}>Systemstimmen werden geladen …</Text>}
      {listStatus === "unavailable" && (
        <Text style={sub}>
          Keine bestätigten Stimmen vom System. Standardstimme verwenden oder erneut laden.
        </Text>
      )}
      <Button
        label="Systemstimmen neu laden"
        disabled={listStatus === "loading" || saving}
        press={refresh}
      />
      <Text style={title}>Sprechtempo</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {NATIVE_MIRA_TEMPOS.map((item) => (
          <Button
            key={item.value}
            label={item.label}
            selected={draft.tempo === item.value}
            disabled={saving}
            press={() => {
              if (allowed()) {
                stop();
                setDraft({ ...draft, tempo: item.value });
              }
            }}
          />
        ))}
      </View>
      <Button
        label="Stimme anhören"
        disabled={!ready || saving || listStatus !== "ready" || (!!draft.voice && !selected)}
        press={preview}
      />
      <Button
        label="Wiedergabe stoppen"
        disabled={!previewStatus}
        press={() => {
          stop();
          setPreviewStatus("Wiedergabe gestoppt.");
        }}
      />
      {!!previewStatus && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {previewStatus}
        </Text>
      )}
      <Button
        main
        label="Übernehmen"
        disabled={!ready || !dirty || saving || (!!draft.voice && !selected)}
        press={apply}
      />
      <Button
        label="Änderungen verwerfen"
        disabled={!dirty || saving}
        press={() => {
          if (allowed()) {
            stop();
            setDraft(choice);
            setStatus("");
            setPreviewStatus("");
          }
        }}
      />
      {!ready && (
        <Text style={sub}>
          {error
            ? "Gespeicherte Stimme konnte nicht gelesen werden; keine Änderung gespeichert."
            : "Geräteeinstellung wird geladen …"}
        </Text>
      )}
      {!!status && (
        <Text style={sub} accessibilityLiveRegion="polite">
          {status}
        </Text>
      )}
      <Text style={sub}>
        Stimme und Tempo werden aktuell gerätebezogen gespeichert. Das Konto-Tempo wird noch nicht
        synchronisiert. Die Sprache der aktuellen Android-Konversation bleibt maßgeblich.
      </Text>
    </View>
  );
}
