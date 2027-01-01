import React, { useEffect, useState } from "react";
import { Alert } from "react-native";
import { View, Text, TextInput, Pressable } from "./Theme";
import { db } from "./client";
import { Action, useLocal, field, panel, title, sub } from "./MarketBlocks";
import { NativeSeasonCalendar } from "./NativeSeasonCalendar";
import { CALI_PATHS, getSkillStatus, getRecommendedSkill } from "./cali-paths";
import { sportsCompetitions } from "./sports-catalog";
import { formatKickOff } from "./football";
import { places, searchPlaces } from "./gta6-places";
import { searchGta6Vehicles, GTA6_VEHICLE_GROUPS } from "./gta6-vehicles";
import { readSport, fixtures } from "./more-data";
export const morePages = [
  "Laufen",
  "Calisthenics",
  "Coach",
  "Wettkampf",
  "Battle-Liga",
  "Saison",
  "Alo Sports",
  "GTA VI Hub",
];
const row = { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 7 };
function choices(options, active, set) {
  return (
    <View style={row}>
      {options.map((label) => (
        <Action key={label} on={label === active} press={() => set(label)}>
          {label}
        </Action>
      ))}
    </View>
  );
}
const date = (s) => new Date(s).toLocaleDateString("de-DE");
function Hub({ uid }) {
  const [tab, change] = useState("Orte"),
    [query, set] = useState("");
  const [note, save, ready] = useLocal("gtahub.notes." + uid, "", (v) => typeof v === "string");
  const [draft, write] = useState(null);
  return (
    <View style={{ gap: 12 }}>
      {choices(["Orte", "Fahrzeuge", "Spielnotizen"], tab, (t) => {
        set("");
        change(t);
      })}
      {tab === "Spielnotizen" ? (
        <>
          <TextInput
            multiline
            value={draft ?? note}
            editable={ready}
            onChangeText={write}
            maxLength={1200}
            style={{ ...field, minHeight: 140, textAlignVertical: "top" }}
            placeholder="Spielnotizen"
            placeholderTextColor="#aaa"
          />
          <Action
            disabled={!ready || draft === null}
            press={() => {
              save(draft);
              write(null);
            }}
          >
            Auf diesem Gerät speichern
          </Action>
        </>
      ) : (
        <>
          <TextInput
            style={field}
            placeholder={tab + " suchen"}
            value={query}
            onChangeText={set}
            maxLength={80}
            placeholderTextColor="#aaa"
          />
          {tab === "Orte"
            ? (query.trim() ? searchPlaces(query).matches : places).map((p) => (
                <View style={panel} key={p.slug}>
                  <Text style={title}>{p.name}</Text>
                  <Text style={sub}>
                    {p.category} · {p.detail}
                  </Text>
                </View>
              ))
            : query.trim()
              ? searchGta6Vehicles(query, 50).map((v) => (
                  <Text key={v.name} style={title}>
                    {v.name} · {v.className}
                  </Text>
                ))
              : GTA6_VEHICLE_GROUPS.map((g) => (
                  <View key={g.className} style={panel}>
                    <Text style={title}>{g.className}</Text>
                    <Text selectable style={sub}>
                      {g.models.join(" · ")}
                    </Text>
                  </View>
                ))}
        </>
      )}
    </View>
  );
}
function Sports() {
  const [choice, choose] = useState(null),
    [tab, show] = useState("Spiele"),
    [records, set] = useState([]),
    [status, message] = useState(""),
    [retry, refresh] = useState(0);
  useEffect(() => {
    if (!choice) return;
    let active = true;
    const c = new AbortController(),
      timer = setTimeout(() => c.abort(), 12000);
    set([]);
    message("Lädt …");
    fixtures(choice, tab === "Tabelle", c.signal)
      .then((data) => {
        if (active) {
          set(data);
          message(data.length ? "" : "Keine Daten verfügbar.");
        }
      })
      .catch(() => {
        if (active) message("Daten konnten nicht geladen werden.");
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      c.abort();
      clearTimeout(timer);
    };
  }, [choice, tab, retry]);
  if (!choice)
    return (
      <View style={{ gap: 12 }}>
        <Text style={title}>Wettbewerbe</Text>
        {sportsCompetitions().map((c) => (
          <Pressable
            key={c.id}
            style={{ ...panel, ...row }}
            onPress={() => {
              choose(c);
              show("Spiele");
              set([]);
            }}
          >
            <Text style={{ ...title, color: "#badcff", width: 36 }}>{c.monogram}</Text>
            <View style={{ flex: 1 }}>
              <Text style={sub}>{c.area}</Text>
              <Text style={title}>{c.name}</Text>
            </View>
            <Text style={title}>›</Text>
          </Pressable>
        ))}
      </View>
    );
  return (
    <View style={{ gap: 12 }}>
      <Action press={() => choose(null)}>Alle Wettbewerbe</Action>
      <Text style={title}>{choice.name}</Text>
      {choices(choice.hasTable ? ["Spiele", "Tabelle"] : ["Spiele"], tab, (t) => {
        if (t !== tab) {
          set([]);
          show(t);
        }
      })}
      {!!status && <Text style={sub}>{status}</Text>}
      {records.slice(0, 60).map((m, i) =>
        tab === "Tabelle" ? (
          <View key={i} style={row}>
            <Text style={{ ...title, flex: 1 }}>
              {m.position}. {m.name}
            </Text>
            <Text style={sub}>
              {m.matches} Sp. · {m.points} Pkt.
            </Text>
          </View>
        ) : (
          <View key={i} style={panel}>
            <Text style={sub}>{formatKickOff(m.kickOffUtc)}</Text>
            <Text style={title}>
              {m.home} {m.homeGoals ?? "–"} : {m.awayGoals ?? "–"} {m.away}
            </Text>
          </View>
        ),
      )}
      <Action press={() => refresh((x) => x + 1)}>Aktualisieren</Action>
      <Text style={sub}>{choice.source}</Text>
    </View>
  );
}
function Cali({ data, go, caliPath }) {
  const preferred = CALI_PATHS.find((path) => path.id === caliPath) ?? CALI_PATHS[0];
  const [active, select] = useState(preferred.name),
    best = data[0] ? data[0].personal_bests || {} : null,
    path = CALI_PATHS.find((p) => p.name === active) ?? preferred;
  return (
    <View style={{ gap: 12 }}>
      {choices(
        CALI_PATHS.map((p) => p.name),
        active,
        select,
      )}
      <Text style={title}>
        Nächster Schritt ·{" "}
        {best ? getRecommendedSkill(best, path)?.name || path.name : "Stand nicht geladen"}
      </Text>
      {path.skills.map((skill) => (
        <View key={skill.id} style={panel}>
          <Text style={title}>{skill.name}</Text>
          <Text style={sub}>{skill.description}</Text>
          <Text style={{ ...title, color: "#badcff" }}>
            {best
              ? { locked: "Gesperrt", active: "Aktiv", mastered: "Gemeistert" }[
                  getSkillStatus(best, skill)
                ] +
                " · " +
                (best[skill.id] || 0)
              : "Stand nicht geladen"}{" "}
            / {skill.mastery_threshold} {skill.unit === "seconds" ? "Sek." : "Wdh."}
          </Text>
          <Text style={sub}>{skill.tip}</Text>
        </View>
      ))}
      <Action press={() => go("Übungen")}>Übungen</Action>
    </View>
  );
}
function Coach({ ask, go }) {
  const [question, set] = useState("");
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ ...title, fontSize: 24 }}>Smart Coach</Text>
      {[
        "Was soll ich heute trainieren?",
        "Erstelle mir einen Wochenplan.",
        "Wie verbessere ich meine Technik?",
      ].map((q) => (
        <Action key={q} press={() => set(q)}>
          {q}
        </Action>
      ))}
      <TextInput
        style={field}
        multiline
        value={question}
        onChangeText={set}
        maxLength={160}
        placeholder="Frag den Coach …"
        placeholderTextColor="#aaa"
      />
      <Action
        on
        disabled={!question.trim()}
        press={() => {
          if (ask(question) !== "ready") Alert.alert("Mira konnte die Frage nicht übernehmen.");
        }}
      >
        Als Entwurf in Mira öffnen
      </Action>
      <Text style={sub}>Du sendest die Frage selbst. Trainingsdaten werden nicht angehängt.</Text>
      <Action press={() => go("Programme")}>Trainingsprogramme</Action>
    </View>
  );
}
export function MorePages({ page, go, account, uid, foreground, ask, caliPath }) {
  const [data, set] = useState([]),
    [state, message] = useState("Lädt …"),
    [retry, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    if (["Coach", "GTA VI Hub", "Alo Sports"].includes(page)) return;
    message("Lädt …");
    readSport(db, page, uid)
      .then((rows) => {
        if (active && account.current()) {
          set(rows);
          message(rows.length ? "" : "Noch keine Einträge.");
        }
      })
      .catch(() => {
        if (active && account.current()) message("Laden fehlgeschlagen.");
      });
    return () => {
      active = false;
    };
  }, [uid, page, retry, foreground, account]);
  if (page === "Coach") return <Coach ask={ask} go={go} />;
  if (page === "GTA VI Hub") return <Hub uid={uid} />;
  if (page === "Alo Sports") return <Sports />;
  const km = data.reduce((sum, r) => sum + Number(r.distance_m || 0), 0) / 1000;
  return (
    <View style={{ gap: 14 }}>
      {page === "Laufen" && (
        <>
          <Text style={{ ...title, fontSize: 28 }}>
            {km.toLocaleString("de-DE", { maximumFractionDigits: 2 })} km
          </Text>
          <Text style={sub}>Laufverlauf · {data.length} Läufe</Text>
        </>
      )}
      {page === "Saison" && (
        <NativeSeasonCalendar account={account} onOpenPostfach={() => go("Postfach")} />
      )}
      {page === "Wettkampf" && (
        <>
          <Action press={() => go("Battle-Liga")}>Battle-Liga</Action>
          <Text style={title}>Deine Duelle</Text>
        </>
      )}
      {page === "Battle-Liga" && <Text style={title}>Elo-Rangliste</Text>}
      {!!state && <Text style={sub}>{state}</Text>}
      {page === "Calisthenics" ? (
        <Cali data={data} go={go} caliPath={caliPath} />
      ) : (
        data.map((r, i) => {
          let name, detail;
          if (page === "Laufen") {
            name =
              (r.distance_m / 1000).toFixed(2).replace(".", ",") + " km · " + date(r.created_at);
            detail =
              Math.floor(r.duration_ms / 60000) + " min · " + Math.round(r.calories) + " kcal";
          }
          if (page === "Saison") {
            name = r.name;
            detail =
              (r.current ? "Aktuell · " : "") +
              date(r.ends_on) +
              (r.score ? " · " + r.score.points + " Punkte · " + r.score.league : "");
          }
          if (page === "Battle-Liga") {
            name = i + 1 + ". " + (r.display_name || "Alo");
            detail =
              (r.battle_rating ?? "–") +
              " Elo · " +
              r.battle_wins +
              " Siege · " +
              r.battle_losses +
              " Niederlagen";
          }
          if (page === "Wettkampf") {
            const host = r.host_id === uid;
            name =
              r.name +
              " · " +
              (host ? r.host_count : r.guest_count) +
              " : " +
              (host ? r.guest_count : r.host_count);
            detail =
              date(r.created_at) +
              " · " +
              (r.status === "active"
                ? "Aktiv"
                : r.winner_id === uid
                  ? "Gewonnen"
                  : r.winner_id
                    ? "Verloren"
                    : "Unentschieden");
          }
          return (
            <View key={r.id} style={panel}>
              <Text style={title}>{name}</Text>
              <Text style={sub}>{detail}</Text>
            </View>
          );
        })
      )}
      <Action press={() => refresh((x) => x + 1)}>Aktualisieren</Action>
    </View>
  );
}
