import React, { useEffect, useRef, useState } from "react";
import { Linking, useWindowDimensions } from "react-native";
import { View, Text, TextInput, Pressable, LinearGradient, Tint, useTheme } from "./Theme";
import Newspaper from "lucide-react-native/icons/newspaper";
import Sparkles from "lucide-react-native/icons/sparkles";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import Megaphone from "lucide-react-native/icons/megaphone";
import Zap from "lucide-react-native/icons/zap";
import Mail from "lucide-react-native/icons/mail";
import Search from "lucide-react-native/icons/search";
import Filter from "lucide-react-native/icons/sliders-horizontal";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { db } from "./client";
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
  feature: [Sparkles, "#a9c5ff", "#293a60"],
  event: [CalendarDays, "#ffd89e", "#55381f"],
  announcement: [Megaphone, "#c8bcff", "#403267"],
  improvement: [Zap, "#a7e7d2", "#25483e"],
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
        backgroundColor: "#ffffff10",
        borderRadius: 20,
        padding: 14,
        gap: 8,
      }}
    >
      <View style={{ ...row, alignItems: "flex-start" }}>
        <View
          originalColors
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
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
      <Text style={muted}>{item.summary}</Text>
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
            style={{ ...row, minHeight: 44, justifyContent: "space-between" }}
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
  const { light } = useTheme();
  const { width, fontScale } = useWindowDimensions();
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
    <View style={{ gap: 14 }}>
      <LinearGradient
        originalColors
        colors={light ? ["#313f81", "#44327a", "#251b4c"] : ["#293968", "#362a66", "#171525"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 24, padding: compact ? 14 : 18, gap: 12 }}
      >
        <View originalColors style={{ ...row, alignItems: "flex-start" }}>
          <View originalColors style={{ flex: 1, minWidth: 0, gap: 5 }}>
            <Text originalColors style={{ color: "#e5ddff", fontSize: 12, fontWeight: "700" }}>
              MIRA RECHERCHE
            </Text>
            <Text
              originalColors
              accessibilityRole="header"
              style={{
                color: "#fff",
                fontSize: 24,
                lineHeight: 29,
                fontWeight: "700",
              }}
            >
              Was möchtest du wissen?
            </Text>
            <Text originalColors style={{ color: "#f0eaff", fontSize: 13, lineHeight: 19 }}>
              Themen entdecken, Quellen lesen.
            </Text>
          </View>
          {!compact && (
            <View
              originalColors
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{
                width: 68,
                height: 68,
                borderRadius: 21,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#ffffff20",
              }}
            >
              <Newspaper size={34} color="#f4edff" />
              <Sparkles size={16} color="#d3c4ff" />
            </View>
          )}
        </View>
        <Text originalColors style={{ color: "#f0eaff", fontSize: 13, lineHeight: 19 }}>
          Artikel erstellen ist in dieser Android-Version noch nicht verfügbar. Kein KI-Aufruf.
        </Text>
      </LinearGradient>
      {go && (
        <View style={{ ...row, flexWrap: "wrap" }}>
          <Action
            label="Postfach"
            Icon={Mail}
            onPress={() => account.current() && go("Postfach")}
          />
          <Text style={{ ...muted, flex: 1 }}>
            Saisonkalender in Android noch nicht angebunden.
          </Text>
        </View>
      )}
      <View style={{ ...row, justifyContent: "space-between" }}>
        <Text
          accessibilityRole="header"
          style={{
            ...base,
            fontSize: 21,
            lineHeight: 27,
            fontWeight: "700",
            flex: 1,
          }}
        >
          Alo-Updates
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
      <Text style={muted}>Web-Code-Archiv · Stand {formatAloNewsDate(ALO_NEWS_ARCHIVE_AS_OF)}</Text>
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
    </View>
  );
}
