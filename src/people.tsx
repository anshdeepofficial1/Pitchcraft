import { CardArt } from "./posters";
import { useState } from "react";
import { View, Text, FlatList, Pressable, ScrollView } from "react-native";
import { Image } from "expo-image";
import { WebView } from "react-native-webview";
import { S, Bar, Round, Button, Choice, Wait, useLoad, Cover } from "./ui";
import { gql } from "./api";
import { media, type Entry } from "./model";
import { read } from "./store";
import { OverviewText } from "../components/OverviewText";
type Person = { id: number; name: string; image: string; role?: string };
export function Trailer({ id, close }: { id: string; close: () => void }) {
  const [error, fail] = useState(""),
    [retry, reload] = useState(0);
  if (!/^[a-zA-Z0-9_-]{11}$/.test(id))
    return <Button label="Invalid trailer · Back" on={close} />;
  const origin = "https://com.anidash.anime.preview";
  const html =
    '<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="strict-origin-when-cross-origin"></head><body style="margin:0;background:black"><div id="player"></div><script>var timer=setTimeout(function(){window.ReactNativeWebView.postMessage("timeout")},20000);function onYouTubeIframeAPIReady(){new YT.Player("player",{width:"100%",height:"100%",videoId:"' +
    id +
    '",playerVars:{playsinline:1,autoplay:1,origin:"' +
    origin +
    '"},events:{onReady:function(){clearTimeout(timer)},onError:function(e){clearTimeout(timer);window.ReactNativeWebView.postMessage(String(e.data))}}})}</script><script src="https://www.youtube.com/iframe_api"></script></body></html>';
  return (
    <View style={{ flex: 1, padding: 14, gap: 16 }}>
      <Bar
        title="Trailer"
        left={<Round label="Close trailer" icon="close" on={close} />}
      />
      <View style={{ flex: 1, justifyContent: "center" }}>
        <View style={{ width: "100%", aspectRatio: 16 / 9, maxHeight: "100%" }}>
          {!error ? (
            <WebView
              key={retry}
              source={{ html, baseUrl: origin + "/" }}
              style={{ backgroundColor: "black" }}
              originWhitelist={["*"]}
              allowsFullscreenVideo
              mediaPlaybackRequiresUserAction={false}
              javaScriptCanOpenWindowsAutomatically={false}
              onOpenWindow={() => {}}
              onShouldStartLoadWithRequest={(r) =>
                !r.isTopFrame ||
                r.url === origin + "/" ||
                r.url === "about:blank" ||
                r.url.startsWith("https://www.youtube.com/embed/")
              }
              onError={() => fail("The trailer could not load.")}
              onMessage={(e) =>
                fail(
                  e.nativeEvent.data === "timeout" ? "Trailer timed out. Check your connection and retry." : "YouTube cannot play this embedded trailer (" +
                    e.nativeEvent.data.slice(0, 5) +
                    ").",
                )
              }
            />
          ) : (
            <View style={S.panel}>
              <Text style={S.text}>{error}</Text>
              <Button
                label="Retry"
                on={() => {
                  fail("");
                  reload(retry + 1);
                }}
              />
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
export function People({
  q,
  select,
}: {
  q: string;
  select: (id: number) => void;
}) {
  const [page, next] = useState(1);
  const r = useLoad(
    async () =>
      (
        await gql(
          "query($q:String,$p:Int){Page(page:$p,perPage:24){pageInfo{hasNextPage}staff(search:$q){id name{full} image{large} languageV2}}}",
          { q, p: page },
        )
      ).Page,
    q + page,
  );
  if (!r.data) return <Wait state={r} />;
  return (
    <FlatList
      data={r.data.staff}
      numColumns={3}
      contentContainerStyle={{ paddingBottom: 136 }}
      keyExtractor={(x: any) => String(x.id)}
      ListEmptyComponent={<Text style={S.muted}>No cast matches</Text>}
      renderItem={({ item: x }: any) => (
        <Pressable
          style={{ width: "33%", padding: 7, gap: 5 }}
          onPress={() => select(x.id)}
        >
          <Image
            source={x.image?.large}
            style={{ aspectRatio: 1, width: "100%", borderRadius: 80 }}
          />
          <Text style={S.text}>{x.name.full}</Text>
          <Text style={S.muted}>{x.languageV2}</Text>
        </Pressable>
      )}
      ListFooterComponent={
        <View style={S.row}>
          <Button
            disabled={page === 1}
            label="Previous"
            on={() => next(page - 1)}
          />
          <Button
            disabled={!r.data.pageInfo.hasNextPage}
            label="Next"
            on={() => next(page + 1)}
          />
        </View>
      }
    />
  );
}
type Credit = { entry: Entry; roles: string[] };
export async function credits(id: number, page: number, adult: boolean) {
  const fields =
    "id idMal type isAdult title{english romaji native} coverImage{large} startDate{year} format episodes";
  const query =
    "query($id:Int,$page:Int){Staff(id:$id){id name{full native} image{large} languageV2 homeTown description(asHtml:false) yearsActive characterMedia(page:$page,perPage:25,sort:POPULARITY_DESC){pageInfo{hasNextPage} edges{characters{name{full}} node{" +
    fields +
    "}}} staffMedia(type:ANIME,page:$page,perPage:25,sort:POPULARITY_DESC){pageInfo{hasNextPage} edges{staffRole node{" +
    fields +
    "}}}}}";
  const p = (await gql(query, { id, page })).Staff;
  const items: Credit[] = [];
  for (const edge of [...p.characterMedia.edges, ...p.staffMedia.edges]) {
    if (edge?.node?.type !== "ANIME" || (!adult && edge.node.isAdult)) continue;
    items.push({
      entry: media(edge.node),
      roles: edge.staffRole
        ? [edge.staffRole]
        : edge.characters?.map((x: any) => x.name.full) || [],
    });
  }
  return {
    p,
    items,
    more:
      p.characterMedia.pageInfo.hasNextPage ||
      p.staffMedia.pageInfo.hasNextPage,
  };
}
export function Actor({
  id,
  open,
  close,
}: {
  id: number;
  open: (e: Entry) => void;
  close: () => void;
}) {
  const [page, next] = useState(1),
    [previous, keep] = useState<Credit[]>([]),
    [filter, choose] = useState("All");
  const r = useLoad(
    () => credits(id, page, read("adult", false)),
    id + "-" + page,
  );
  const p = r.data?.p;
  const grouped = new Map<number, Credit>();
  for (const row of [...previous, ...(r.data?.items || [])]) {
    const old = grouped.get(row.entry.id);
    grouped.set(row.entry.id, {
      entry: row.entry,
      roles: [...new Set([...(old?.roles || []), ...row.roles])],
    });
  }
  const items = [...grouped.values()].filter(
    (x) =>
      filter === "All" ||
      (filter === "Movies") === (x.entry.format === "MOVIE"),
  );
  return (
    <View style={{ flex: 1, padding: 16 }}>
      <Bar
        title="Cast"
        left={<Round icon="chevron-back" label="Back to anime" on={close} />}
      />
      <FlatList
        data={items}
        keyExtractor={(x) => String(x.entry.id)}
        contentContainerStyle={{ paddingBottom: 80, gap: 14 }}
        ListHeaderComponent={
          p ? (
            <View style={{ gap: 12 }}>
              <View style={S.row}>
                <Image
                  source={p.image.large}
                  style={{ width: 105, height: 105, borderRadius: 60 }}
                />
                <View style={{ flex: 1 }}>
                  <Text style={S.head}>{p.name.full}</Text>
                  <Text style={S.text}>{p.name.native}</Text>
                  <Text style={S.muted}>
                    {[p.languageV2, p.homeTown].filter(Boolean).join(" · ")}
                  </Text>
                </View>
              </View>
              {p.description && (
                <OverviewText
                  text={p.description
                    .replace(/<[^>]+>/g, "")
                    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")}
                />
              )}
              <Text style={S.h}>Voice roles and credits</Text>
              <Choice
                options={["All", "Series & specials", "Movies"]}
                value={filter}
                set={choose}
              />
            </View>
          ) : undefined
        }
        renderItem={({ item: x }) => (
          <Pressable style={S.row} onPress={() => open(x.entry)}>
            <CardArt entry={x.entry} style={{width:55,height:83,borderRadius:7}} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={S.text}>{x.entry.title}</Text>
              <Text style={S.muted}>
                {[x.entry.year, x.entry.format].filter(Boolean).join(" · ")}
              </Text>
              <Text style={S.text}>{x.roles.join(" · ")}</Text>
            </View>
          </Pressable>
        )}
        ListFooterComponent={
          !r.data ? (
            <Wait state={r} />
          ) : r.data.more ? (
            <Button
              label="More credits"
              on={() => {
                keep([...grouped.values()]);
                next(page + 1);
              }}
            />
          ) : undefined
        }
      />
    </View>
  );
}
