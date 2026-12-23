import { Actor, Trailer, People } from "./people";
import { BackHandler, Modal } from "react-native";
import { useEffect, useRef } from "react";
import { SourceChoice } from "./sourceChoice";
import { initialEpisode, CardArt, usePosters, episodeArt, rememberPoster, loadArt } from "./posters";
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
  const rows = read<Entry[]>(favKey(), []).filter(
    (x) => !x.adult || read("adult", false),
  );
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
            <CardArt entry={item} eager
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
  const active = (read("continue", true) ? Object.values(cache.list) : [])
    .filter((m) => !m.media.adult || read("adult", false))
    .filter((m) => ["CURRENT", "REPEATING"].includes(m.status))
    .sort((a, b) => b.updated - a.updated);
  const cards = read("hero", true) ? h.data?.Trending?.slice(0, 10) || [] : [];
  const posters=usePosters(cards,true);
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
          items={cards.map((e,i) => ({
            id: String(e.id),
            title: e.title,
            overview: e.description || "",
            label: "Trending",
            backdropUrl: posters[i] || e.hero || e.cover,
            posterUrl: posters[i] || e.cover,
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
          {cards.map((e,i) => (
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
                source={posters[i] || e.hero || e.cover}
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
                    <CardArt entry={m.media} wide eager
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
function useOverlay() {
  const [overlay, show] = useState<number | string>();
  useEffect(() => {
    if (!overlay) return;
    const h = BackHandler.addEventListener("hardwareBackPress", () => {
      show(undefined);
      return true;
    });
    return () => h.remove();
  }, [overlay]);
  return { overlay, show };
}
export function Search({ open, close }: Open & { close: () => void }) {
  const [people, togglePeople] = useState(false);
  const { overlay, show } = useOverlay();
  const [text, set] = useState(""),
    [q, query] = useState(""),
    [service, change] = useState<Tracker>("AniList"),
    [page, next] = useState(1);
  const result = useLoad(
    () => (q && !people ? api.search(q, service, page) : Promise.resolve([])),
    JSON.stringify([service, q, page, people]),
  );
  if (typeof overlay === "number")
    return <Actor id={overlay} open={open} close={() => show(undefined)} />;
  function run() {
    next(1);
    query(text.trim());
  }
  return (
    <View style={[S.pad, { flex: 1, paddingBottom: 0 }]}>
      <Bar
        title="Search"
        left={
          <Pressable
            style={{ paddingVertical: 12 }}
            onPress={() => togglePeople(!people)}
          >
            <Text style={{ color: "#bb80ff" }}>
              {people ? "Anime" : "Cast"}
            </Text>
          </Pressable>
        }
        right={people ? <Text style={S.muted}>Cast</Text> : null}
      />
      {!people && (
        <View style={{ position: "absolute", right: 16, top: 29 }}>
          {
            <Pressable
              onPress={() => {
                change(service === "MAL" ? "AniList" : "MAL");
                next(1);
              }}
            >
              <Text style={{ color: "#b663ff" }}>{service}</Text>
            </Pressable>
          }
        </View>
      )}
      {people ? (
        q ? (
          <People key={q} q={q} select={show} />
        ) : (
          <Text style={S.muted}>Search for a voice actor by name.</Text>
        )
      ) : !q ? (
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
              <CardArt entry={item} eager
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
    .filter((m) => !m.media.adult || read("adult", false))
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
              <CardArt entry={art} wide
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
              <CardArt entry={m.media} eager style={{width:55,height:83,borderRadius:7}} />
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
  const { overlay, show } = useOverlay();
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
  const firstEpisode = mark ? resume(m).ep : initialEpisode(item,1);
  const [page, set] = useState(Math.floor((firstEpisode - 1) / 100)),
    [hide, toggle] = useState(false),
    [selected, choose] = useState<number>();
  const a = useLoad(
    () => (e.mal ? api.episodes(e.mal, page + 1) : Promise.resolve([])),
    e.mal + "-" + page,
  );
  const ep = selected || firstEpisode;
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
  const art = useLoad(() => loadArt(item), String(item.id)).data;
  const season = art?.seasons.find((s) => s.first <= ep && ep <= s.last);
  const still = art?.rows.find((row) => row.ep === ep);
  const meta = art?.meta;
  const trailer = [e.trailer, ...(Array.isArray(meta?.trailers)
    ? meta.trailers.map((t: {source?: string}) => t?.source) : [])]
    .find(id => typeof id === "string" && /^[a-zA-Z0-9_-]{11}$/.test(id));
  const [broken, failImage] = useState("");
  const [noLogo, failLogo] = useState(false);
  const [allEpisodes, toggleList] = useState(false);
  const poster = episodeArt(art,ep);
  const progressEpisode=resume(m).ep;
  useEffect(()=>{
    if(poster && broken!==poster) rememberPoster(e,ep,progressEpisode,poster);
  },[poster,broken,e.id,e.mal,ep,progressEpisode]);
  const selectEpisode = (n: number) => {
    choose(n);
    set(Math.floor((n - 1) / 100));
  };
  const [resolving, setResolving] = useState(false);
  const requestId = useRef(0);
  useEffect(() => {
    setResolving(false);
    return () => { requestId.current++; };
  }, [ep, e.id, session?.id, session?.service, overlay]);
  const jump = async (episode = ep) => {
    if (resolving) return;
    const id = ++requestId.current;
    setResolving(true);
    try {
      const movie = await episodeVideo(e, episode);
      if (id === requestId.current) play(movie);
    } catch (error) {
      if (id === requestId.current) warn(error);
    } finally {
      if (id === requestId.current) setResolving(false);
    }
  };
  const chip = {
    color: "#ddd",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: "#555",
    borderRadius: 6,
    fontSize: 13,
  };
  if (overlay !== undefined) {
    const close = () => show(undefined);
    return (
      <Modal visible onRequestClose={close} hardwareAccelerated>
        <View style={{ flex: 1, backgroundColor: "#000" }}>
          {typeof overlay === "number" ? (
            <Actor
              id={overlay}
              open={(entry) => {
                close();
                open(entry);
              }}
              close={close}
            />
          ) : (
            <Trailer id={overlay} close={close} />
          )}
        </View>
      </Modal>
    );
  }
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 112 }}>
      <View
        style={{
          height: Math.min(width * 1.31, 610),
          justifyContent: "flex-end",
          alignItems: "center",
        }}
      >
        <Image
          source={poster && broken !== poster ? poster : e.cover || e.hero}
          onError={() => failImage(poster || "")}
          transition={200}
          contentPosition="top"
          style={{ position: "absolute", inset: 0 }}
        />
        <LinearGradient
          colors={["#0006", "transparent", "#0000", "#000"]}
          locations={[0, 0.2, 0.54, 1]}
          style={{ position: "absolute", inset: 0 }}
        />
        <View
          style={{
            position: "absolute",
            right: 12,
            top: 8,
            flexDirection: "row",
            gap: 6,
          }}
        >
          <Round
            icon={liked ? "heart" : "heart-outline"}
            active={liked}
            label="Favorite"
            on={() => {
              if (!liked && !d.data && !item.cover) return Alert.alert("Please wait for title details to load.");
              const next = liked
                ? favorites.filter((x) => x.id !== item.id)
                : [{
                    ...item,
                    title: e.title || item.title,
                    mal: e.mal || item.mal,
                    adult: e.adult ?? item.adult,
                    format: e.format || item.format,
                    total: e.total ?? item.total,
                    hero: e.hero || item.hero,
                    cover: e.cover || item.cover,
                  }, ...favorites];
              write(favKey(), next);
              setFav(next);
            }}
          />
          <Round
            icon={mark ? "checkmark" : "add"}
            label="Library"
            on={() => (mark ? expand(!expanded) : update({}))}
          />
        </View>
        {meta?.logo && !noLogo ? (
          <Image
            source={meta.logo}
            accessibilityLabel={e.title}
            contentFit="contain"
            onError={() => failLogo(true)}
            style={{ width: "62%", height: 96 }}
          />
        ) : (
          <Text
            style={[
              S.head,
              { fontSize: 31, textAlign: "center", paddingHorizontal: 16 },
            ]}
          >
            {e.title}
          </Text>
        )}
        <Text style={[S.muted, { marginTop: 10, fontSize: 15 }]}>
          {e.genres?.slice(0, 3).join(" • ")}
        </Text>
      </View>
      <View style={[S.pad, { paddingBottom: 12 }]}>
        <View style={S.row}>
          <Pressable
            disabled={resolving}
            accessibilityRole="button"
            accessibilityState={{busy: resolving}}
            onPress={() => void jump()}
            style={{
              backgroundColor: "#f6f6f8",
              flex: 1,
              borderRadius: 32,
              height: 52,
              overflow: "hidden",
              alignItems: "center",
              justifyContent: "center",
              gap: 9,
              flexDirection: "row",
            }}
          >
            <Ionicons name="play" size={22} />
            <Text style={{ color: "#111", fontWeight: "700" }}>
              {resolving ? "Loading…" : progress
                ? "Resume E" + ep
                : ep === 1
                  ? "Play"
                  : "Play episode " + ep}
            </Text>
          </Pressable>
          <Round
            size={51}
            icon="cloud-download-outline"
            label="Downloads and imports"
            on={() => expand(!expanded)}
          />
          <Round
            size={51}
            icon="ellipsis-horizontal"
            label="More options"
            on={() => expand(!expanded)}
          />
        </View>
        <View style={S.wrap}>
          <Text style={S.h}>{meta?.releaseInfo || e.year}</Text>
          <Text style={S.h}>
            {still?.runtime ? still.runtime + "m" : meta?.runtime || ""}
          </Text>
          {meta?.imdbRating && /^tt\d+$/.test(art?.imdb || "") ? (
            <Pressable
              onPress={() =>
                Linking.openURL("https://www.imdb.com/title/" + art?.imdb + "/")
              }
              style={S.row}
            >
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "900",
                  color: "#111",
                  backgroundColor: "#f5c518",
                  paddingHorizontal: 4,
                  borderRadius: 3,
                }}
              >
                IMDb
              </Text>
              <Text style={[S.h, { color: "#f5c518" }]}>{meta.imdbRating}</Text>
            </Pressable>
          ) : (
            !!e.rating && <Text style={S.text}>AniList {e.rating}%</Text>
          )}
        </View>
        <View style={S.wrap}>
          {[e.format, season?.title, v ? "Offline" : null]
            .filter(Boolean)
            .map((x) => (
              <Text style={chip} key={x}>
                {x}
              </Text>
            ))}
        </View>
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
              <SourceChoice media={e} />
              {trailer && <Button label="Trailer" on={() => show(trailer)} />}
              {e.next && e.next.airingAt > Date.now() / 1000 && (
                <Button
                  label="Remind me"
                  on={async () => {
                    if (!read("reminders", true))
                      throw Error("Enable airing reminders in Settings first");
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
        {e.voices?.length ? (
          <>
            <Text style={S.h}>Cast</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {e.voices.map((x, i) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={"Cast " + x.name}
                  onPress={() => show(x.id)}
                  key={i}
                  style={{ width: 94, marginRight: 8, gap: 4 }}
                >
                  <Image
                    source={x.image}
                    style={{
                      width: 80,
                      height: 80,
                      borderRadius: 40,
                      marginBottom: 5,
                    }}
                  />
                  <Text numberOfLines={1} style={S.text}>
                    {x.name}
                  </Text>
                  <Text style={S.muted} numberOfLines={1}>
                    {x.role}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : null}
        {trailer && /^[\w-]{11}$/.test(trailer) && (
          <>
            <Text style={S.h}>Trailers</Text>
            <Pressable
              accessibilityLabel="Play trailer"
              onPress={() => show(trailer)}
            >
              <Image
                source={"https://i.ytimg.com/vi/" + trailer + "/hqdefault.jpg"}
                style={{ width: 205, aspectRatio: 16 / 9, borderRadius: 12 }}
              />
              <Text style={S.text}>Trailer</Text>
            </Pressable>
          </>
        )}
        {season && art && (
          <>
            <Text style={S.h}>Seasons</Text>
            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              data={art.seasons}
              keyExtractor={(s) => String(s.n)}
              getItemLayout={(_, i) => ({
                length: 116,
                offset: i * 116,
                index: i,
              })}
              initialScrollIndex={art.seasons.indexOf(season)}
              renderItem={({ item: s }) => (
                <Pressable
                  onPress={() => selectEpisode(s.first)}
                  style={{ width: 104, marginRight: 12, gap: 7 }}
                >
                  <Image
                    source={
                      s.image ||
                      art.rows.find((x) => x.ep === s.first)?.image ||
                      e.cover
                    }
                    style={{
                      width: 104,
                      height: 156,
                      borderRadius: 10,
                      borderWidth: s === season ? 2 : 0,
                      borderColor: "white",
                    }}
                  />
                  <Text
                    style={[
                      S.text,
                      {
                        color: s === season ? "white" : "#999",
                        textAlign: "center",
                        fontWeight: "600",
                      },
                    ]}
                  >
                    Season {s.n}
                  </Text>
                </Pressable>
              )}
            />
            <Text style={S.h}>Season {season.n}</Text>
            <FlatList
              key={season.n}
              data={art.rows.filter(
                (x) => x.ep >= season.first && x.ep <= season.last,
              )}
              horizontal
              showsHorizontalScrollIndicator={false}
              initialScrollIndex={Math.max(
                0,
                art.rows.filter((x) => x.ep >= season.first && x.ep < ep)
                  .length,
              )}
              getItemLayout={(_, i) => ({
                length: width * 0.73 + 12,
                offset: i * (width * 0.73 + 12),
                index: i,
              })}
              keyExtractor={(x) => String(x.ep)}
              renderItem={({ item: x }) => (
                <Pressable
                  accessibilityLabel={"Episode " + x.ep}
                  onPress={() => selectEpisode(x.ep)}
                  style={{
                    width: width * 0.73,
                    height: 191,
                    borderRadius: 15,
                    overflow: "hidden",
                    marginRight: 12,
                    borderWidth: 1,
                    borderColor: x.ep === ep ? "white" : "#333",
                  }}
                >
                  <Image
                    source={x.image || season.image}
                    style={{ position: "absolute", inset: 0 }}
                  />
                  <LinearGradient
                    colors={["#0000", "#0009", "#000e"]}
                    style={{
                      flex: 1,
                      justifyContent: "flex-end",
                      padding: 11,
                      gap: 5,
                    }}
                  >
                    <Text style={{ color: "white", fontSize: 12 }}>
                      S{season.n} E{x.ep - season.first + 1} · #{x.ep}{" "}
                      {m.count >= x.ep ? " ✓" : ""}
                    </Text>
                    <Text style={[S.h, { fontSize: 15 }]} numberOfLines={2}>
                      {x.title || "Episode " + x.ep}
                    </Text>
                    <Text
                      style={{ color: "#ddd", fontSize: 12 }}
                      numberOfLines={2}
                    >
                      {x.summary}
                    </Text>
                    <Text style={S.muted}>
                      {[x.runtime && x.runtime + "m", x.date]
                        .filter(Boolean)
                        .join("      ")}
                    </Text>
                  </LinearGradient>
                </Pressable>
              )}
            />
            <Text style={S.h}>Show Details</Text>
            {[
              ["Status", meta?.status || e.status],
              ["Release Info", meta?.releaseInfo || e.year],
              [
                "Runtime",
                meta?.runtime || (still?.runtime ? still.runtime + "m" : null),
              ],
              ["Origin Country", e.origin || meta?.country],
              ["Episodes", e.total || art.rows.length],
            ].map(([k, v]) =>
              v ? (
                <View
                  key={k}
                  style={[
                    S.row,
                    {
                      justifyContent: "space-between",
                      borderBottomWidth: 1,
                      borderColor: "#222",
                      paddingBottom: 12,
                    },
                  ]}
                >
                  <Text style={S.muted}>{k}</Text>
                  <Text style={S.text}>{v}</Text>
                </View>
              ) : null,
            )}
          </>
        )}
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
        <Button
          label={
            allEpisodes
              ? "Close episode list"
              : "All episodes and filler controls"
          }
          on={() => toggleList(!allEpisodes)}
        />
        {(allEpisodes || !season) && (
          <>
            <View style={S.wrap}>
              <Button
                label={hide ? "Show fillers" : "Hide fillers"}
                on={() => toggle(!hide)}
              />
              <Button
                label={"Watched through " + ep}
                on={() =>
                  update({
                    count: Math.max(m.count, ep),
                    status: Math.max(m.count, ep) === e.total ? "COMPLETED" : "CURRENT",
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
                Episode titles and filler labels unavailable. Showing known
                episode numbers.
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
                        onPress: () => void jump(x.mal_id),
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
          </>
        )}{" "}
        {!e.voices?.length && e.cast?.length ? (
          <Text style={S.text}>Characters · {e.cast.join(" • ")}</Text>
        ) : null}
        <Shelf title="Related titles" items={e.related || []} open={open} />
      </View>
    </ScrollView>
  );
}
