import React, { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import Volume2 from "lucide-react-native/icons/volume-2";
import { View, Text, Pressable, useTheme } from "./Theme";
import { NATIVE_MIRA_TEMPOS } from "./native-mira-voice-choice";

const sub = { color: "#b9b9b9", fontSize: 14, lineHeight: 20 };
const title = { color: "#fafafa", fontSize: 16, fontWeight: "600", lineHeight: 22 };

function Button({
  label,
  accessibilityLabel = label,
  press,
  disabled = false,
  selected,
  main = false,
  accent = false,
  segment = false,
  Icon,
}) {
  const { light } = useTheme();
  const active = selected || main || accent;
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
        borderRadius: accent || segment ? 999 : 13,
        ...(segment
          ? { flex: 1, alignItems: "center" }
          : accent
            ? { alignSelf: "flex-start", paddingHorizontal: 20 }
            : {}),
        backgroundColor:
          accent || (segment && selected)
            ? "#9cddf6"
            : segment
              ? "transparent"
              : active
                ? light
                  ? "#171717"
                  : "#fafafa"
                : light
                  ? "#ededed"
                  : "#272727",
        flexDirection: Icon ? "row" : "column",
        alignItems: Icon || segment ? "center" : undefined,
        gap: Icon ? 8 : 0,
        opacity: disabled ? 0.5 : 1,
        justifyContent: "center",
      }}
    >
      {Icon && <Icon size={18} color="#142637" />}
      <Text
        originalColors
        style={{
          color:
            accent || (segment && selected)
              ? "#142637"
              : active
                ? light
                  ? "white"
                  : "#171717"
                : light
                  ? "#171717"
                  : "#fafafa",
          fontSize: accent ? 16 : 14,
          fontWeight: active ? "700" : "500",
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
  tempoCloud,
  loadTempoCloud,
  saveTempoCloud,
  applyTempoFromAccount,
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
            ? result.accountStatus === "saved" || result.accountStatus === "unchanged"
              ? "Tempo im Konto und Stimme auf diesem Gerät gespeichert."
              : result.accountStatus
                ? "Auf diesem Gerät gespeichert. Kontotempo nicht bestätigt; bitte neu laden."
                : "Stimme und Tempo auf diesem Gerät gespeichert."
            : "Speicherung nicht bestätigt. Bitte erneut versuchen.",
        );
    } finally {
      writing.current = false;
      if (allowed()) setSaving(false);
    }
  }
  async function tempoAction(action, message) {
    if (!allowed() || !ready || saving || writing.current || dirty || !action) return;
    stop();
    setPreviewStatus("");
    writing.current = true;
    setSaving(true);
    setStatus("");
    try {
      const result = await action();
      if (allowed())
        setStatus(
          ["ready", "saved", "unchanged"].includes(result.status)
            ? message
            : "Kontotempo nicht bestätigt. Bitte prüfe die Verbindung und lade erneut.",
        );
    } catch {
      if (allowed()) setStatus("Kontotempo nicht verfügbar.");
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
      <View
        style={{
          borderLeftWidth: 3,
          borderLeftColor: "#9cddf6",
          paddingLeft: 14,
          paddingVertical: 3,
        }}
      >
        <Text style={{ ...title, fontWeight: "400", fontSize: 17, lineHeight: 24 }}>
          {selected?.language?.startsWith("en")
            ? "Hello, I am Mira. This is how my voice sounds."
            : "Hallo, ich bin Mira. Morgen um neun Uhr passt dein Lauf am besten. Soll ich ihn eintragen?"}
        </Text>
      </View>
      <Button
        accent
        Icon={Volume2}
        label="Anhören"
        accessibilityLabel="Stimme anhören"
        disabled={!ready || saving || listStatus !== "ready" || (!!draft.voice && !selected)}
        press={preview}
      />
      {(previewStatus === "Stimme wird vorbereitet …" ||
        previewStatus === "Beispiel wird vorgelesen.") && (
        <Button
          label="Wiedergabe stoppen"
          press={() => {
            stop();
            setPreviewStatus("Wiedergabe gestoppt.");
          }}
        />
      )}
      {!!previewStatus && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {previewStatus}
        </Text>
      )}

      <Text style={title}>Tempo</Text>
      <View
        style={{
          flexDirection: "row",
          gap: 4,
          padding: 4,
          borderRadius: 999,
          borderWidth: 1,
          borderColor: "#88888844",
        }}
      >
        {NATIVE_MIRA_TEMPOS.map((item) => (
          <Button
            key={item.value}
            segment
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

      <Text style={title}>Stimme</Text>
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

      <Text style={sub}>
        Android-Systemstimmen auf diesem Gerät. Der Sprachausgabedienst kann Netzwerkstimmen
        verwenden; Alo startet keine kostenpflichtige KI-Anfrage.
      </Text>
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
        Die Android-Stimme bleibt auf diesem Gerät. Nur das Sprechtempo kann im Konto gespeichert
        werden. Die Sprache der aktuellen Android-Konversation bleibt maßgeblich.
      </Text>
      {!!tempoCloud && (
        <View style={{ gap: 7 }}>
          <Text style={title}>Kontotempo</Text>
          <Text style={sub} accessibilityLiveRegion="polite">
            {tempoCloud.status === "guest"
              ? "Gastkonto – nur Geräteeinstellung."
              : tempoCloud.status === "loading"
                ? "Kontotempo wird geprüft …"
                : tempoCloud.status === "saving"
                  ? "Kontotempo wird gespeichert …"
                  : tempoCloud.status === "ready"
                    ? tempoCloud.row
                      ? "Im Konto gespeichert: " +
                        NATIVE_MIRA_TEMPOS.find((t) => t.value === tempoCloud.row.value)?.label
                      : "Noch kein Kontotempo gespeichert."
                    : tempoCloud.status === "conflict"
                      ? "Auf einem anderen Gerät geändert. Bitte neu laden."
                      : "Kontotempo nicht bestätigt. Diese Android-Einstellung bleibt lokal."}
          </Text>
          {tempoCloud.status !== "guest" && (
            <Button
              label="Kontotempo neu laden"
              disabled={dirty || saving || ["loading", "saving"].includes(tempoCloud.status)}
              press={() => void tempoAction(loadTempoCloud, "Kontotempo geladen.")}
            />
          )}
          {tempoCloud.status === "ready" && tempoCloud.row?.value !== choice.tempo && (
            <>
              <Button
                label="Aktuelles Tempo im Konto speichern"
                disabled={dirty || saving || !ready}
                press={() =>
                  void tempoAction(saveTempoCloud, "Aktuelles Tempo im Konto gespeichert.")
                }
              />
              {!!tempoCloud.row && (
                <Button
                  label="Kontotempo auf Gerät übernehmen"
                  disabled={dirty || saving || !ready}
                  press={() =>
                    void tempoAction(
                      applyTempoFromAccount,
                      "Kontotempo auf diesem Gerät übernommen.",
                    )
                  }
                />
              )}
            </>
          )}
        </View>
      )}
    </View>
  );
}
