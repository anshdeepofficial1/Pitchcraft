import { Ionicons } from "@expo/vector-icons";
import { Round, Bar, warn } from "./ui";
import { read, write, scope } from "./store";
import { ProgressBar } from "../components/ProgressBar";
import { arcs } from "./arcs";
import { useState } from "react";
import { Image } from "expo-image";
import {
  TextInput,
  View,
  Text,
  ScrollView,
  Pressable,
  useWindowDimensions,
  Alert,
  Linking,
  Share,
  FlatList,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as N from "expo-notifications";
import {
  HeroCarouselView,
  isHeroCarouselAvailable,
} from "../modules/hero-carousel";
import { OverviewText } from "../components/OverviewText";
import { Button, Cover, S, Choice, Shelf, Field, useLoad, Wait } from "./ui";
import { find, save, sync, useStore, discard } from "./store";
import * as api from "./api";
import { statuses, resume, type Mark, type Entry, type Tracker } from "./model";
import {
  episodeVideo,
  VideoLink,
  pickVideo,
  type Movie,
  filesFor,
} from "./Video";
type Open = { open: (e: Entry) => void };
type Links = { manga: () => void; downloads: () => void; settings: () => void };
function favKey() {
  return scope() + "-favorites";
}
export function Favorites({ open }: Open) {
  const rows = read<Entry[]>(favKey(), []);
  return (
    <ScrollView contentContainerStyle={S.pad}>
      <Bar title="Favorites" />
      {!rows.length && (
        <Text style={S.muted}>Tap the heart on a title to save it here.</Text>
      )}
      <View style={S.wrap}>
        {rows.map((item) => (
          <Pressable
            style={{ width: "31%" }}
            key={item.id}
            onPress={() => open(item)}
          >
            <Image
              source={item.cover}
              style={{ width: "100%", aspectRatio: 2 / 3, borderRadius: 10 }}
            />
            <Text numberOfLines={1} style={S.text}>
              {item.title}
            </Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
export function Home({ open, settings, downloads, manga }: Open & Links) {
  const h = useLoad(api.home, "home"),
    { cache } = useStore(),
    { width } = useWindowDimensions();
  const active = Object.values(cache.list)
    .filter((m) => ["CURRENT", "REPEATING"].includes(m.status))
    .sort((a, b) => b.updated - a.updated);
  const cards = h.data?.Trending?.slice(0, 10) || [];
  const height = Math.min((width - 72) * 1.15, 440) + 24;
  return (
    <ScrollView contentContainerStyle={S.pad}>
      <View style={{ zIndex: 2, marginBottom: cards.length ? -49 : 0 }}>
        <Bar
          title="Home"
          left={
            <Round icon="compass-outline" label="Browse manga" on={manga} />
          }
          right={
            <>
              <Round icon="download-outline" label="Downloads" on={downloads} />
              <Round icon="settings-outline" label="Settings" on={settings} />
            </>
          }
        />
      </View>
      {cards.length > 0 && isHeroCarouselAvailable() ? (
        <HeroCarouselView
          style={{ height, marginHorizontal: -16 }}
          items={cards.map((e) => ({
            id: String(e.id),
            title: e.title,
            overview: e.description || "",
            label: "Trending",
            backdropUrl: e.hero || e.cover,
            posterUrl: e.cover,
            badges: [e.year, e.format, e.total && e.total + " episodes"]
              .filter(Boolean)
              .map(String),
            communityRating: e.rating ? e.rating / 10 : null,
          }))}
          onItemPress={(ev) => {
            const e = cards.find((x) => String(x.id) === ev.nativeEvent.id);
            if (e) open(e);
          }}
        />
      ) : cards.length > 0 ? (
        <ScrollView horizontal pagingEnabled>
          {cards.map((e) => (
            <Pressable
              key={e.id}
              onPress={() => open(e)}
              style={{
                height,
                width: width - 32,
                borderRadius: 25,
                overflow: "hidden",
              }}
            >
              <Image
                source={e.hero || e.cover}
                style={{ height, width: "100%" }}
              />
              <LinearGradient
                colors={["transparent", "#101015"]}
                style={{
                  position: "absolute",
                  bottom: 0,
                  padding: 20,
                  width: "100%",
                  paddingTop: 120,
                }}
              >
                <Text style={S.head}>{e.title}</Text>
                <Text style={S.text}>{e.genres?.join(" • ")}</Text>
              </LinearGradient>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <Wait state={h} />
      )}
      {[true, false].map((inProgress) => {
        const rows = active.filter((m) => !!resume(m).sec === inProgress);
        if (!rows.length) return null;
        return (
          <View key={String(inProgress)} style={{ gap: 11, marginBottom: 12 }}>
            <Text style={S.h}>
              {inProgress ? "Continue watching" : "Next up"}
            </Text>
            <ScrollView
              horizontal
              style={{ marginHorizontal: -16 }}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
              showsHorizontalScrollIndicator={false}
            >
              {rows.map((m) => {
                const r = resume(m);
                return (
                  <Pressable
                    onPress={() => open(m.media)}
                    key={m.media.id}
                    style={{
                      width: width * 0.49,
                      aspectRatio: 16 / 9,
                      borderRadius: 10,
                      overflow: "hidden",
                    }}
                  >
                    <Image
                      source={m.media.hero || m.media.cover}
                      style={{ width: "100%", height: "100%" }}
                    />
                    <LinearGradient
                      colors={["transparent", "#000e"]}
                      style={{
                        position: "absolute",
                        left: 0,
                        right: 0,
                        bottom: 0,
                        padding: 9,
                        paddingTop: 28,
                      }}
                    >
                      <Text style={{ color: "white", fontWeight: "600" }}>
                        Episode {r.ep}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={{ color: "#dadada", fontSize: 12 }}
                      >
                        {m.media.title}
                      </Text>
                      <ProgressBar
                        progress={r.dur ? (r.sec / r.dur) * 100 : 0}
                      />
                    </LinearGradient>
                    <View
                      style={{
                        position: "absolute",
                        top: 7,
                        right: 7,
                        backgroundColor: "#9333ea",
                        borderRadius: 7,
                        width: 13,
                        height: 13,
                      }}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        );
      })}
      {Object.entries(h.data || {}).map(([name, items]) => (
        <Shelf key={name} title={name} items={items} open={open} />
      ))}
    </ScrollView>
  );
}
function Discover({ open }: Open) {
  const h = useLoad(api.home, "discover");
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 120, gap: 14 }}>
      {!h.data ? (
        <Wait state={h} />
      ) : (
        Object.entries(h.data).map(([name, items]) => (
          <Shelf key={name} items={items} open={open} title={name} />
        ))
      )}
    </ScrollView>
  );
}
export function Search({ open, close }: Open & { close: () => void }) {
  const [text, set] = useState(""),
    [q, query] = useState(""),
    [service, change] = useState<Tracker>("AniList"),
    [page, next] = useState(1);
  const result = useLoad(
    () => (q ? api.search(q, service, page) : Promise.resolve([])),
    JSON.stringify([service, q, page]),
  );
  function run() {
    next(1);
    query(text.trim());
  }
  return (
    <View style={[S.pad, { flex: 1, paddingBottom: 0 }]}>
      <Bar
        title="Search"
        right={
          <Pressable
            onPress={() => {
              change(service === "MAL" ? "AniList" : "MAL");
              next(1);
            }}
          >
            <Text style={{ color: "#b663ff" }}>{service}</Text>
          </Pressable>
        }
      />
      {!q ? (
        <Discover open={open} />
      ) : !result.data ? (
        <Wait state={result} />
      ) : (
        <FlatList
          key={page + service + q}
          data={result.data}
          numColumns={3}
          keyExtractor={(e) => String(e.id)}
          contentContainerStyle={{ paddingBottom: 110 }}
          ListEmptyComponent={<Text style={S.muted}>No matches</Text>}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => open(item)}
              style={{ width: "33.33%", padding: 4, marginBottom: 12 }}
            >
              <Image
                source={item.cover}
                style={{ aspectRatio: 2 / 3, borderRadius: 10, width: "100%" }}
              />
              <Text style={S.text} numberOfLines={2}>
                {item.title}
              </Text>
            </Pressable>
          )}
          ListFooterComponent={
            <View style={S.row}>
              <Button
                label="Previous"
                disabled={page === 1}
                on={() => next(page - 1)}
              />
              <Button
                label="Next"
                disabled={result.data.length < 24}
                on={() => next(page + 1)}
              />
            </View>
          }
        />
      )}
      <View
        style={[
          S.row,
          { position: "absolute", left: 18, right: 18, bottom: 10 },
        ]}
      >
        <Round icon="home" size={54} on={close} label="Home" />
        <View
          style={[
            S.row,
            {
              backgroundColor: "#272729fa",
              borderRadius: 40,
              flex: 1,
              paddingHorizontal: 18,
              height: 54,
              borderWidth: 1,
              borderColor: "#ffffff26",
            },
          ]}
        >
          <Ionicons name="search" color="#eee" size={21} />
          <TextInput
            value={text}
            onChangeText={(t) => {
              set(t);
              if (!t) query("");
            }}
            onSubmitEditing={run}
            returnKeyType="search"
            placeholder="Search…"
            placeholderTextColor="#aaa"
            style={{ flex: 1, color: "white", fontSize: 17 }}
          />
          {!!text && (
            <Round
              icon="close"
              label="Clear"
              size={30}
              on={() => {
                set("");
                query("");
              }}
            />
          )}
        </View>
      </View>
    </View>
  );
}
export function Library({ open, manga, downloads, settings }: Open & Links) {
  const [inside, enter] = useState(false);
  const h = useLoad(api.home, "libraries");
  const [filter, set] = useState("All"),
    { session, cache, message, busy } = useStore();
  const list = Object.values(cache.list)
    .filter((m) => filter === "All" || filter === m.status)
    .sort((a, b) => b.updated - a.updated);
  if (!inside)
    return (
      <ScrollView contentContainerStyle={S.pad}>
        <Bar
          title="Library"
          right={
            <Round icon="ellipsis-horizontal" label="Settings" on={settings} />
          }
        />
        {["Anime", "Manga", "Downloads", ...statuses].map((name, i) => {
          const rows = list.filter((m) => i === 0 || m.status === name);
          const art = rows[0]?.media || h.data?.Popular?.[i];
          return (
            <Pressable
              key={name}
              onPress={() => {
                if (i === 1) return manga();
                if (i === 2) return downloads();
                set(i ? name : "All");
                enter(true);
              }}
              style={{
                height: 83,
                borderRadius: 12,
                overflow: "hidden",
                backgroundColor: "#1b1b1d",
              }}
            >
              <Image
                source={art?.hero || art?.cover}
                style={{ width: "100%", height: "100%", opacity: 0.72 }}
              />
              <LinearGradient
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                colors={["#000e", "#0004"]}
                style={{
                  position: "absolute",
                  inset: 0,
                  justifyContent: "center",
                  paddingHorizontal: 16,
                }}
              >
                <Text style={S.h}>
                  {name.charAt(0) + name.slice(1).toLowerCase()}
                </Text>
                <Text style={{ color: "white", fontSize: 13 }}>
                  {i === 1
                    ? "MangaDex"
                    : i === 2
                      ? "Saved videos"
                      : rows.length + " titles"}
                </Text>
              </LinearGradient>
            </Pressable>
          );
        })}
      </ScrollView>
    );
  return (
    <View style={[S.pad, { flex: 1, paddingBottom: 0 }]}>
      <View style={S.row}>
        <Round
          icon="chevron-back"
          label="Library"
          on={() => {
            set("All");
            enter(false);
          }}
        />
        <Text style={[S.h, { flex: 1 }]}>Anime</Text>
        {session && (
          <Button
            label={busy ? "Syncing…" : "Sync"}
            disabled={busy}
            on={() => sync()}
          />
        )}
      </View>
      <Text style={S.muted}>
        {session ? session.service + " • " + session.name : "Local profile"} •{" "}
        {Object.keys(cache.pending).length} pending {message}
      </Text>
      <View>
        <Choice options={["All", ...statuses]} value={filter} set={set} />
      </View>
      <FlatList
        data={list}
        keyExtractor={(m) => String(m.media.id)}
        contentContainerStyle={{ gap: 12, paddingBottom: 100 }}
        ListEmptyComponent={
          <Text style={S.muted}>
            Add a title or connect a tracker in Settings.
          </Text>
        }
        renderItem={({ item: m }) => (
          <View>
            <Pressable style={S.row} onPress={() => open(m.media)}>
              <Cover uri={m.media.cover} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={S.text}>{m.media.title}</Text>
                <Text style={S.muted}>
                  {m.status} • {m.count} / {m.media.total || "?"} episodes • ★{" "}
                  {m.score}
                </Text>
              </View>
            </Pressable>
            {cache.pending[m.media.id] && (
              <Button
                label="Discard pending edit and reload"
                disabled={busy}
                on={() =>
                  Alert.alert("Discard this local edit?", m.media.title, [
                    { text: "Cancel" },
                    { text: "Discard", onPress: () => discard(m.media.id) },
                  ])
                }
              />
            )}
          </View>
        )}
      />
    </View>
  );
}
export function Detail({
  item,
  open,
  play,
}: { item: Entry; play: (v: Movie) => void } & Open) {
  const d = useLoad(() => api.details(item), String(item.id)),
    e = d.data || item;
  const { cache, session, busy, message } = useStore(),
    mark = find(cache.list, e);
  const m: Mark = mark || {
    media: e,
    status: "PLANNING",
    count: 0,
    notes: "",
    score: 0,
    updated: 0,
  };
  const [page, set] = useState(Math.floor((resume(m).ep - 1) / 100)),
    [hide, toggle] = useState(false),
    [selected, choose] = useState<number>();
  const a = useLoad(
    () => (e.mal ? api.episodes(e.mal, page + 1) : Promise.resolve([])),
    e.mal + "-" + page,
  );
  const ep = selected || resume(m).ep;
  const videos = filesFor(e),
    v = videos.find((x) => x.ep === ep);
  const update = (u: Partial<Mark>) => save({ ...m, media: e, ...u });
  const released = e.next ? e.next.episode - 1 : e.total || 0;
  const fallback = Array.from(
    { length: Math.min(100, Math.max(0, released - 100 * page)) },
    (_, i) => ({
      mal_id: i + 1 + page * 100,
      title: "",
      filler: false,
      recap: false,
    }),
  );
  const eps = a.data?.length ? a.data : fallback;
  const [expanded, expand] = useState(false);
  const [favorites, setFav] = useState(() => read<Entry[]>(favKey(), []));
  const liked = favorites.some((x) => x.id === item.id);
  const { width } = useWindowDimensions();
  const r = resume(m),
    progress = r.ep === ep && r.dur ? r.sec / r.dur : 0;
  const chip = {
    backgroundColor: "#ffffff1f",
    borderRadius: 14,
    paddingVertical: 4,
    paddingHorizontal: 10,
    color: "white",
    fontSize: 13,
  };
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 105 }}>
      <View
        style={{
          width: "100%",
          height: Math.min(width * 1.15, 535),
          justifyContent: "flex-end",
        }}
      >
        <Image
          source={e.cover || e.hero}
          contentPosition="top"
          style={{ position: "absolute", inset: 0 }}
        />
        <LinearGradient
          colors={["#0006", "transparent", "#0001", "#000"]}
          locations={[0, 0.25, 0.48, 1]}
          style={{ position: "absolute", inset: 0 }}
        />
        <View
          style={{
            position: "absolute",
            right: 14,
            top: 8,
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: "#161618ae",
            borderRadius: 32,
          }}
        >
          <Round
            icon="share-outline"
            label="Share"
            on={() =>
              Share.share({
                message:
                  e.title +
                  " " +
                  (e.id > 0
                    ? "https://anilist.co/anime/" + e.id
                    : "https://myanimelist.net/anime/" + e.mal),
              })
            }
          />
          <Round
            icon="download-outline"
            label="Video options"
            on={() => expand(!expanded)}
          />
          <Round
            icon={mark ? "checkmark-circle" : "add-circle-outline"}
            active={!!mark}
            label="Library"
            on={() => (mark ? expand(!expanded) : update({}))}
          />
          <Round
            icon={liked ? "heart" : "heart-outline"}
            active={liked}
            label="Favorite"
            on={() => {
              const next = liked
                ? favorites.filter((x) => x.id !== item.id)
                : [{ ...item, hero: e.hero, cover: e.cover }, ...favorites];
              write(favKey(), next);
              setFav(next);
            }}
          />
        </View>
        <View style={[S.wrap, { paddingHorizontal: 16 }]}>
          {[
            e.format,
            e.rating ? "⭐ " + e.rating / 10 : null,
            e.total ? e.total + " episodes" : null,
          ]
            .filter(Boolean)
            .map((x) => (
              <Text key={x} style={chip}>
                {x}
              </Text>
            ))}
        </View>
      </View>
      <View style={[S.pad, { gap: 10, paddingBottom: 10 }]}>
        <Text style={S.head}>{e.title}</Text>
        {!!e.year && <Text style={S.muted}>{e.year}</Text>}
        <View style={S.wrap}>
          {e.genres?.slice(0, 4).map((g) => (
            <Text key={g} style={chip}>
              {g}
            </Text>
          ))}
        </View>
        <View style={[S.row, { marginVertical: 8 }]}>
          <Pressable
            accessibilityRole="button"
            onPress={() => episodeVideo(e, ep).then(play).catch(warn)}
            style={{
              height: 49,
              borderRadius: 30,
              flex: 1,
              backgroundColor: "#e6d278",
              overflow: "hidden",
              flexDirection: "row",
              gap: 8,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                bottom: 0,
                backgroundColor: "#ffed97",
                width: (progress * 100 + "%") as `${number}%`,
              }}
            />
            <Text style={{ fontSize: 15, fontWeight: "700", color: "#111" }}>
              {progress
                ? Math.ceil((r.dur - r.sec) / 60) + " min left"
                : "Play episode " + ep}
            </Text>
            <Ionicons name="play-circle" size={22} />
          </Pressable>
          <Pressable
            accessibilityLabel="Episode and tracker options"
            onPress={() => expand(!expanded)}
            style={{
              width: 49,
              height: 49,
              borderRadius: 30,
              backgroundColor: "#b2a362",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Ionicons name="list" size={25} />
          </Pressable>
        </View>
        <Text style={S.h}>Video</Text>
        <View style={S.wrap}>
          <Text style={chip}>Episode {ep}</Text>
          <Text style={chip}>{v ? "Downloaded" : "Online"}</Text>
          <Text style={chip}>
            {session?.service || "Local"} · {m.count} / {e.total || "?"}
          </Text>
        </View>
        <Pressable onPress={() => expand(!expanded)}>
          <Text style={{ color: "#b353ff", paddingVertical: 5 }}>
            {expanded ? "Hide details" : "More details"}
          </Text>
        </Pressable>
        {expanded && (
          <>
            <Button
              label="Import local video"
              on={async () => {
                const f = await pickVideo(e, ep);
                if (f) play(f);
              }}
            />
            <VideoLink media={e} ep={ep} play={play} />
            <View style={S.wrap}>
              <Button
                label={mark ? "Saved" : "Add to library"}
                disabled={!!mark}
                on={() => update({})}
              />
              <Button
                label="Share"
                on={() =>
                  Share.share({
                    message:
                      e.title +
                      " " +
                      (e.id > 0
                        ? "https://anilist.co/anime/" + e.id
                        : "https://myanimelist.net/anime/" + e.mal),
                  })
                }
              />
              {e.trailer && (
                <Button
                  label="Trailer"
                  on={() =>
                    Linking.openURL(
                      "https://www.youtube.com/watch?v=" + e.trailer,
                    )
                  }
                />
              )}
              {e.next && e.next.airingAt > Date.now() / 1000 && (
                <Button
                  label="Remind me"
                  on={async () => {
                    if (!(await N.requestPermissionsAsync()).granted)
                      throw Error("Notifications disabled");
                    await N.scheduleNotificationAsync({
                      identifier: "air-" + e.id,
                      content: {
                        title: e.title,
                        body: "Episode " + e.next?.episode + " airs now",
                        data: { anime: e.id },
                      },
                      trigger: {
                        type: N.SchedulableTriggerInputTypes.DATE,
                        date: new Date(e.next!.airingAt * 1000),
                      },
                    });
                    Alert.alert("Reminder scheduled");
                  }}
                />
              )}
            </View>
            {d.error && <Wait state={d} />}
            <View style={S.panel}>
              <Text style={S.h}>
                {session?.service || "Local"} • {m.count} / {e.total || "?"}
              </Text>
              <Choice
                options={statuses}
                value={mark ? m.status : ""}
                set={(s) =>
                  update({
                    status: s as Mark["status"],
                    count: s === "COMPLETED" && e.total ? e.total : m.count,
                  })
                }
              />
              <Choice
                options={Array.from({ length: 11 }, (_, i) => "★ " + i)}
                value={"★ " + m.score}
                set={(s) => update({ score: Number(s.slice(2)) })}
              />
              {session && (
                <Text style={S.muted}>
                  {busy
                    ? "Syncing…"
                    : message ||
                      (find(cache.pending, e) ? "Pending upload" : "")}
                </Text>
              )}
            </View>
          </>
        )}
        {e.description && <OverviewText text={e.description} />}
        {e.mal && arcs[e.mal] && (
          <>
            <Text style={S.h}>Story arcs</Text>
            <ScrollView horizontal>
              <View style={S.row}>
                {arcs[e.mal].map(([name, first, last]) => (
                  <Button
                    key={first}
                    active={first <= ep && ep <= last}
                    label={
                      name + " • " + first + "–" + (last === 9999 ? "" : last)
                    }
                    on={() => {
                      set(Math.floor((first - 1) / 100));
                      choose(first);
                    }}
                  />
                ))}
              </View>
            </ScrollView>
          </>
        )}
        <Text style={S.h}>Episodes</Text>
        <View style={S.wrap}>
          <Button
            label={hide ? "Show fillers" : "Hide fillers"}
            on={() => toggle(!hide)}
          />
          <Button
            label={"Watched through " + ep}
            on={() =>
              update({
                count: ep,
                status: ep === e.total ? "COMPLETED" : "CURRENT",
              })
            }
          />
        </View>
        <Choice
          options={Array.from(
            {
              length: Math.max(
                1,
                Math.ceil((released || eps.length) / 100),
                page + 1 + (eps.length === 100 && !e.total ? 1 : 0),
              ),
            },
            (_, i) =>
              String(1 + i * 100) +
              "–" +
              Math.min((i + 1) * 100, e.total || Infinity),
          )}
          value={
            String(page * 100 + 1) +
            "–" +
            Math.min((page + 1) * 100, e.total || Infinity)
          }
          set={(s) => set(Math.floor(Number(s.split("–")[0]) / 100))}
        />
        {a.error && (
          <Text style={S.muted}>
            Episode titles and filler labels unavailable. Showing known episode
            numbers.
          </Text>
        )}
        {!a.data && !a.error && !eps.length && <Wait state={a} />}
        {eps
          .filter((x) => !hide || !x.filler)
          .map((x) => (
            <Pressable
              key={x.mal_id}
              style={[S.panel, x.mal_id === ep && S.purple]}
              onPress={() => {
                choose(x.mal_id);
                const file = videos.find((f) => f.ep === x.mal_id);
                Alert.alert("Episode " + x.mal_id, x.title, [
                  { text: "Close" },
                  {
                    text: "Mark watched",
                    onPress: () =>
                      update({
                        count: Math.max(m.count, x.mal_id),
                        status:
                          Math.max(m.count, x.mal_id) === e.total
                            ? "COMPLETED"
                            : "CURRENT",
                      }),
                  },
                  {
                    text: "Play",
                    onPress: () =>
                      file
                        ? play(file)
                        : episodeVideo(e, x.mal_id)
                            .then((f) => f && play(f))
                            .catch((err) => Alert.alert(String(err))),
                  },
                ]);
              }}
            >
              <Text style={S.text}>
                {m.count >= x.mal_id ? "✓ " : ""}
                {x.mal_id} {x.title}{" "}
                {x.filler ? " • Filler" : x.recap ? " • Recap" : ""}
              </Text>
            </Pressable>
          ))}
        {e.cast?.length ? (
          <Text style={S.text}>Characters · {e.cast.join(" • ")}</Text>
        ) : null}
        <Shelf title="Related titles" items={e.related || []} open={open} />
      </View>
    </ScrollView>
  );
}
