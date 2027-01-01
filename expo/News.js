import React, { useEffect, useRef, useState } from "react";
import { Linking, useWindowDimensions } from "react-native";
import { View, Text, TextInput, Pressable, LinearGradient, Tint, useTheme } from "./Theme";
import Newspaper from "lucide-react-native/icons/newspaper";
import Sparkles from "lucide-react-native/icons/sparkles";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import Megaphone from "lucide-react-native/icons/megaphone";
import Zap from "lucide-react-native/icons/zap";
import Search from "lucide-react-native/icons/search";
import Filter from "lucide-react-native/icons/sliders-horizontal";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { db } from "./client";
import { NativeSeasonCalendar } from "./NativeSeasonCalendar";
import { MiraMark } from "./Art";
import {
  ALO_CODE_NEWS,
  ALO_NEWS_ARCHIVE_AS_OF,
  ALO_NEWS_QUERY_MAX,
  NEWS_FILTERS,
  NEWS_CATEGORY_LABEL,
  codeNewsSource,
  filterAloNews,
  formatAloNewsDate,
  readNativeOfficialNews,
} from "./news-data";

const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const base = { color: "#f8f8f8", fontSize: 15, lineHeight: 21 };
const muted = { color: "#bababa", fontSize: 13, lineHeight: 18 };
const icons = {
  feature: [Sparkles, "#e7efff", "#263b78"],
  event: [CalendarDays, "#fff3bd", "#635020"],
  announcement: [Megaphone, "#f5eaff", "#48326d"],
  improvement: [Zap, "#dcfff1", "#205b52"],
};

function Action({ label, Icon, onPress, selected, disabled }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{
        disabled: !!disabled,
        ...(selected === undefined ? {} : { selected }),
      }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        ...row,
        flexShrink: 1,
        minHeight: 44,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 16,
        backgroundColor: selected ? "#ffffff28" : "#ffffff10",
        opacity: disabled || pressed ? 0.62 : 1,
      })}
    >
      {Icon && <Tint icon={Icon} color="#f4f4f4" size={18} />}
      <Text style={{ ...base, fontSize: 13, lineHeight: 18, flexShrink: 1 }}>{label}</Text>
    </Pressable>
  );
}

function NewsEntry({ item }) {
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState("");
  const [Icon, tint, background] = icons[item.category];
  const openSource = async () => {
    try {
      await Linking.openURL(codeNewsSource(item.pr));
    } catch {
      setNotice("Quelle konnte nicht geöffnet werden.");
    }
  };
  return (
    <View
      style={{
        backgroundColor: "#181818",
        borderRadius: 18,
        padding: 12,
        gap: 7,
      }}
    >
      <View style={{ ...row, alignItems: "flex-start" }}>
        <View
          originalColors
          style={{
            width: 40,
            height: 40,
            borderRadius: 13,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: background,
          }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon color={tint} size={22} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text style={muted}>
            {NEWS_CATEGORY_LABEL[item.category]} · {formatAloNewsDate(item.date)}
          </Text>
          <Text accessibilityRole="header" style={{ ...base, fontSize: 17, fontWeight: "700" }}>
            {item.title}
          </Text>
        </View>
      </View>
      <Text style={{ ...muted, fontSize: 14, lineHeight: 20 }}>{item.summary}</Text>
      <Text style={{ ...muted, fontSize: 12 }}>
        {item.source === "code"
          ? "Code-Merge · kein Live-Nachweis"
          : "Offizielle Alo-Mitteilung · Postfach"}
      </Text>
      {item.source === "code" && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => setExpanded(!expanded)}
            style={{
              ...row,
              minHeight: 44,
              justifyContent: "space-between",
              borderWidth: 1,
              borderColor: "#ffffff20",
              borderRadius: 14,
              paddingHorizontal: 10,
            }}
          >
            <Text style={base}>{expanded ? "Weniger" : "Details & Quelle"}</Text>
            <Tint icon={ChevronRight} size={18} color="#bbb" />
          </Pressable>
          {expanded && (
            <View style={{ gap: 8 }}>
              {item.details.map((detail) => (
                <Text key={detail} style={muted}>
                  {detail}
                </Text>
              ))}
              <Action label={"GitHub PR #" + item.pr + " öffnen"} onPress={openSource} />
              {!!notice && (
                <Text accessibilityLiveRegion="polite" style={muted}>
                  {notice}
                </Text>
              )}
            </View>
          )}
        </>
      )}
    </View>
  );
}

/** Standalone native page. Shell's parent scroll view remains responsible for scrolling. */
export function News({ uid, go, account, foreground, gateway: providedGateway }) {
  const { width, fontScale } = useWindowDimensions();
  const { light } = useTheme();
  const compact = width < 360 || fontScale > 1.25;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [official, setOfficial] = useState({
    owner: null,
    items: [],
    status: "loading",
  });
  const [refresh, setRefresh] = useState(0);
  const sequence = useRef(0);

  useEffect(() => {
    const seq = ++sequence.current;
    let live = true;
    const current = () =>
      live && sequence.current === seq && account?.owner === uid && account.current();
    setOfficial({ owner: uid, items: [], status: "loading" });
    const gateway = providedGateway ?? {
      session: async () => {
        const { data, error } = await db.auth.getSession();
        if (error) throw Error();
        return data.session;
      },
      list: async (owner) => {
        const { data, error } = await db
          .from("postfach_items")
          .select("id,user_id,kind,from_user_id,ref_id,created_at,payload")
          .eq("user_id", owner)
          .eq("kind", "feature_release")
          .is("from_user_id", null)
          .order("created_at", { ascending: false })
          .limit(100);
        if (error) throw Error();
        return data;
      },
    };
    const sub = providedGateway
      ? null
      : db.auth.onAuthStateChange((_event, session) => {
          if (!current() || (session?.user.id === uid && session.user.is_anonymous !== true))
            return;
          sequence.current++;
          setOfficial({ owner: uid, items: [], status: "unavailable" });
        }).data.subscription;
    readNativeOfficialNews(gateway, uid, current)
      .then((items) => {
        if (current())
          setOfficial({
            owner: uid,
            items: items ?? [],
            status: items ? "ready" : "unavailable",
          });
      })
      .catch(() => {
        if (current()) setOfficial({ owner: uid, items: [], status: "error" });
      });
    return () => {
      live = false;
      sequence.current++;
      sub?.unsubscribe();
    };
  }, [uid, account?.epoch, refresh, foreground, providedGateway]);

  if (account?.owner !== uid || !account.current()) return null;
  const status = official.owner === uid ? official.status : "loading";
  const items = filterAloNews(
    [...ALO_CODE_NEWS, ...(official.owner === uid ? official.items : [])],
    filter,
    query,
  );
  return (
    <View style={{ gap: 11 }}>
      <LinearGradient
        originalColors
        colors={["#303064", "#27274e", "#124052"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 24, padding: 14, gap: 8 }}
      >
        <View originalColors style={{ ...row, alignItems: "center" }}>
          <View originalColors style={{ flex: 1, minWidth: 0 }}>
            <Text
              originalColors
              accessibilityRole="header"
              style={{ color: "#f7f9ff", fontSize: 21, lineHeight: 26, fontWeight: "700" }}
            >
              Was möchtest du wissen?
            </Text>
          </View>
          {!compact && (
            <View
              originalColors
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{ width: 61, height: 48, flexShrink: 0 }}
            >
              <LinearGradient
                originalColors
                colors={["#c0c4ff", "#a4efff"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  position: "absolute",
                  left: 1,
                  top: 5,
                  width: 46,
                  height: 42,
                  borderRadius: 12,
                  alignItems: "center",
                  justifyContent: "center",
                  transform: [{ rotate: "-8deg" }],
                }}
              >
                <Newspaper size={27} color="#1d285b" />
              </LinearGradient>
              <View
                originalColors
                style={{
                  position: "absolute",
                  right: 0,
                  top: 0,
                  width: 27,
                  height: 27,
                  borderRadius: 14,
                  backgroundColor: light ? "#e9daff" : "#182634",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <MiraMark size={19} />
              </View>
            </View>
          )}
        </View>
        <Text originalColors style={{ color: "#e2e8ff", fontSize: 13, lineHeight: 18 }}>
          Artikel erstellen ist in dieser Android-Version noch nicht verfügbar. Kein KI-Aufruf.
        </Text>
      </LinearGradient>
      <NativeSeasonCalendar
        account={account}
        stackShortcuts={fontScale > 1.25}
        onOpenPostfach={go ? () => account.current() && go("Postfach") : undefined}
      />
      <View style={{ ...row, justifyContent: "space-between" }}>
        <Text
          accessibilityRole="header"
          accessibilityLabel="Alo-Updates"
          style={{
            ...base,
            fontSize: 21,
            lineHeight: 27,
            fontWeight: "700",
            flex: 1,
          }}
        >
          Neues von Alo
        </Text>
        <Action
          Icon={Filter}
          label={filterOpen ? "Filter schließen" : "Filtern"}
          selected={filterOpen}
          onPress={() => setFilterOpen(!filterOpen)}
        />
      </View>
      {(filter !== "all" || query) && !filterOpen && (
        <Action
          label="Aktive Filter zurücksetzen"
          onPress={() => {
            setFilter("all");
            setQuery("");
          }}
        />
      )}
      {filterOpen && (
        <View style={{ gap: 8 }}>
          <View
            style={{
              ...row,
              borderRadius: 16,
              paddingHorizontal: 12,
              backgroundColor: "#ffffff10",
            }}
          >
            <Tint icon={Search} color="#bbb" size={18} />
            <TextInput
              accessibilityLabel="Alo-Updates suchen"
              placeholder="Alo-Updates suchen"
              placeholderTextColor="#bbb"
              value={query}
              onChangeText={setQuery}
              maxLength={ALO_NEWS_QUERY_MAX}
              style={{ ...base, flex: 1, minHeight: 48 }}
              autoCorrect={false}
            />
          </View>
          <View style={{ ...row, flexWrap: "wrap" }}>
            {NEWS_FILTERS.map(({ id, label }) => (
              <Action
                key={id}
                label={label}
                selected={filter === id}
                onPress={() => setFilter(id)}
              />
            ))}
          </View>
        </View>
      )}
      {status !== "ready" && (
        <Text accessibilityLiveRegion="polite" style={muted}>
          {status === "loading"
            ? "Offizielle Mitteilungen werden geladen …"
            : status === "error"
              ? "Offizielle Mitteilungen konnten nicht geladen werden."
              : "Offizielle Mitteilungen erfordern ein bestätigtes Konto."}
        </Text>
      )}
      {status === "error" && (
        <Action label="Erneut laden" onPress={() => setRefresh(refresh + 1)} />
      )}
      {items.length ? (
        items.map((item) => <NewsEntry key={item.id + ":" + item.date} item={item} />)
      ) : (
        <Text style={muted}>Keine passenden Updates.</Text>
      )}
      <Text style={muted}>Web-Code-Archiv · Stand {formatAloNewsDate(ALO_NEWS_ARCHIVE_AS_OF)}</Text>
    </View>
  );
}
