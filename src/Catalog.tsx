import { ProgressBar } from "../components/ProgressBar";
import { arcs } from "./arcs";
import { useState } from "react";
import { Image } from "expo-image";
import {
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
export function Home({ open }: Open) {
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
      <Text style={S.head}>AniDash</Text>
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
      {active.length > 0 && (
        <>
          <Text style={S.h}>Continue Watching</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {active.map((m) => {
              const r = resume(m);
              return (
                <Pressable
                  key={m.media.id}
                  style={{ width: 220, marginRight: 12, gap: 6 }}
                  onPress={() => open(m.media)}
                >
                  <Image
                    source={m.media.hero || m.media.cover}
                    style={{ width: 220, height: 124, borderRadius: 12 }}
                  />
                  <ProgressBar progress={r.dur ? (r.sec / r.dur) * 100 : 0} />
                  <Text numberOfLines={1} style={S.text}>
                    {m.media.title}
                  </Text>
                  <Text style={S.muted}>
                    Episode {r.ep}
                    {r.sec
                      ? " • " + Math.ceil((r.dur - r.sec) / 60) + " min left"
                      : ""}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      )}
      {Object.entries(h.data || {}).map(([name, items]) => (
        <Shelf key={name} title={name} items={items} open={open} />
      ))}
    </ScrollView>
  );
}
export function Search({ open }: Open) {
  const [text, set] = useState(""),
    [q, query] = useState(""),
    [service, change] = useState<Tracker>("AniList"),
    [page, next] = useState(1);
  const result = useLoad(
    () => api.search(q, service, page),
    JSON.stringify([service, q, page]),
  );
  function run() {
    next(1);
    query(text.trim());
  }
  return (
    <View style={[S.pad, { flex: 1, paddingBottom: 0 }]}>
      <Text style={S.head}>Search</Text>
      <Field value={text} set={set} submit={run} placeholder="Search anime" />
      <View style={S.row}>
        <Button label="Search" icon="search" on={run} active />
        <Choice
          value={service}
          options={["AniList", "MAL"]}
          set={(v) => {
            change(v as Tracker);
            next(1);
          }}
        />
      </View>
      {!result.data ? (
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
    </View>
  );
}
export function Library({ open }: Open) {
  const [filter, set] = useState("All"),
    { session, cache, message, busy } = useStore();
  const list = Object.values(cache.list)
    .filter((m) => filter === "All" || filter === m.status)
    .sort((a, b) => b.updated - a.updated);
  return (
    <View style={[S.pad, { flex: 1, paddingBottom: 0 }]}>
      <View style={S.row}>
        <Text style={[S.head, { flex: 1 }]}>Library</Text>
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
          <Text style={S.muted}>Add a title or connect a tracker in More.</Text>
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
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 105 }}>
      <Image
        source={e.hero || e.cover}
        style={{ width: "100%", height: 300 }}
      />
      <LinearGradient
        colors={["transparent", "#08080b"]}
        style={{ height: 165, marginTop: -165 }}
      />
      <View style={[S.pad, { marginTop: -104, paddingBottom: 10 }]}>
        <View style={S.row}>
          <Cover uri={e.cover} w={92} />
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={S.head}>{e.title}</Text>
            <Text style={S.text}>
              {[e.year, e.format, e.rating && "★ " + e.rating / 10]
                .filter(Boolean)
                .join("   ")}
            </Text>
          </View>
        </View>
        <Text style={S.muted}>{e.genres?.join(" • ")}</Text>
        <Button
          icon="play"
          active
          label={"Play episode " + ep}
          on={async () => play(await episodeVideo(e, ep))}
        />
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
                Linking.openURL("https://www.youtube.com/watch?v=" + e.trailer)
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
                : message || (find(cache.pending, e) ? "Pending upload" : "")}
            </Text>
          )}
        </View>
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
