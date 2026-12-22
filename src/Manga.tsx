import { chosen, execute, engines, uid } from "./runtime";
import { digestStringAsync, CryptoDigestAlgorithm } from "expo-crypto";
import { https } from "./sources";
import { useState, useEffect } from "react";
import {
  Text,
  View,
  ScrollView,
  Pressable,
  FlatList,
  useWindowDimensions,
  BackHandler,
} from "react-native";
import { Image } from "expo-image";
import { Directory, File, Paths } from "expo-file-system";
import { manga, pages, chapters, type Comic } from "./api";
import { scope, read, write } from "./store";
import { S, Cover, Button, Field, Wait, Choice, useLoad, warn } from "./ui";
type Chapter = { id: string; title: string; link?: string; engine?: string };
const hash = (v: string) => digestStringAsync(CryptoDigestAlgorithm.SHA256, v);
function engine(key: string) {
  const s = engines().find((x) => uid(x) === key);
  if (!s) throw Error("Enable the original manga source first");
  return s;
}
async function findBooks(q: string): Promise<Comic[]> {
  const s = chosen("Manga");
  if (!s) return manga(q);
  if (!q) return [];
  const rows = await execute(s, "search", q);
  return Promise.all(
    rows
      .filter((x) => x.link || x.url)
      .map(async (x) => ({
        id: await hash(uid(s) + (x.link || x.url)),
        title: String(x.name || x.title),
        cover: https(x.imageUrl) ? x.imageUrl : "",
        link: x.link || x.url,
        engine: uid(s),
      })),
  );
}
async function bookChapters(
  c: Comic,
  lang: string,
  page: number,
): Promise<Chapter[]> {
  if (!c.engine || !c.link) return chapters(c.id, lang, page);
  const rows = await execute(engine(c.engine), "detail", c.link, c.title);
  return Promise.all(
    rows
      .slice(page * 50, page * 50 + 50)
      .filter((x) => x.url)
      .map(async (x) => ({
        id: await hash(c.id + x.url),
        link: x.url,
        engine: c.engine,
        title: String(x.name || x.number),
      })),
  );
}
async function chapterPages(c: Chapter): Promise<string[]> {
  if (!c.engine || !c.link) return pages(c.id);
  const rows = await execute(engine(c.engine), "pages", c.link, c.title);
  const urls = rows.map((x) =>
    typeof x === "string" ? x : x.imageUrl || x.url,
  );
  if (!urls.length || !urls.every(https))
    throw Error("No compatible page images");
  return urls;
}
type Book = { comic: Comic; chapter?: Chapter; page: number; saved?: boolean };
export function Manga() {
  const [term, input] = useState(""),
    [query, set] = useState(""),
    [comic, select] = useState<Comic>(),
    [chapter, open] = useState<Chapter>(),
    [lang, language] = useState("en"),
    [page, next] = useState(0),
    [mode, change] = useState("Vertical"),
    [tab, show] = useState("Discover");
  const key = scope() + "-manga",
    [books, update] = useState(() => read<Record<string, Book>>(key, {}));
  const results = useLoad(
    () => (tab === "Discover" ? findBooks(query) : Promise.resolve([])),
    query + tab,
  );
  const ch = useLoad(
    () => (comic ? bookChapters(comic, lang, page) : Promise.resolve([])),
    comic?.id + lang + page,
  );
  const dir = (id: string) => new Directory(Paths.document, key + id);
  function saved(id: string) {
    return new File(dir(id), "pages.json");
  }
  const images = useLoad(
    async () =>
      chapter
        ? saved(chapter.id).exists
          ? (JSON.parse(saved(chapter.id).textSync()) as string[])
          : chapterPages(chapter)
        : [],
    chapter?.id || "",
  );
  const { width, height } = useWindowDimensions(),
    [progress, report] = useState("");
  function persist(b: Book) {
    const data = { ...read<Record<string, Book>>(key, {}), [b.comic.id]: b };
    write(key, data);
    update(data);
  }
  function back() {
    if (chapter) open(undefined);
    else if (comic) select(undefined);
    else return false;
    return true;
  }
  useEffect(() => {
    const b = BackHandler.addEventListener("hardwareBackPress", back);
    return () => b.remove();
  }, [chapter, comic]);
  async function download(c: Chapter) {
    if (!comic || progress) return;
    try {
      report("Preparing pages…");
      const urls = await chapterPages(c),
        folder = dir(c.id),
        local: string[] = [];
      folder.create({ idempotent: true, intermediates: true });
      for (const [i, u] of urls.entries()) {
        report("Saving page " + (i + 1) + " / " + urls.length);
        const f = new File(folder, i + ".jpg");
        await File.downloadFileAsync(u, f, { idempotent: true });
        local.push(f.uri);
      }
      if (!local.length) throw Error("Empty chapter");
      saved(c.id).writeSync(JSON.stringify(local));
      const book = read<Record<string, Book>>(key, {})[comic.id];
      persist({ ...book, comic, page: book?.page || 0, saved: true });
      const k = key + "-offline-" + comic.id;
      write(k, [c, ...read<Chapter[]>(k, []).filter((x) => x.id !== c.id)]);
      ch.reload();
    } finally {
      report("");
    }
  }
  if (chapter && comic) {
    const horizontal = mode !== "Vertical",
      size = horizontal ? width : height * 0.76;
    const book = books[comic.id],
      start = book?.chapter?.id === chapter.id ? book.page : 0;
    return (
      <View style={S.body}>
        <View style={S.row}>
          <Button label="Back" on={back} />
          <Choice
            value={mode}
            options={["Vertical", "Horizontal", "RTL"]}
            set={change}
          />
        </View>
        <Text style={S.muted}>
          {chapter.title} • Page {start + 1} / {images.data?.length || "…"}
        </Text>
        {images.data?.length ? (
          <FlatList
            key={mode + chapter.id}
            data={images.data}
            horizontal={horizontal}
            inverted={mode === "RTL"}
            pagingEnabled={horizontal}
            initialScrollIndex={Math.min(start, images.data.length - 1)}
            getItemLayout={(_, i) => ({
              length: size,
              offset: i * size,
              index: i,
            })}
            onScroll={(e) => {
              const offset = e.nativeEvent.contentOffset;
              const i = Math.min(
                images.data!.length - 1,
                Math.max(
                  0,
                  Math.round((horizontal ? offset.x : offset.y) / size),
                ),
              );
              if (start !== i || book?.chapter?.id !== chapter.id)
                persist({ ...book, comic, chapter, page: i });
            }}
            scrollEventThrottle={250}
            renderItem={({ item }) => (
              <Image
                source={item}
                contentFit="contain"
                style={{ width, height: horizontal ? height * 0.69 : size }}
              />
            )}
          />
        ) : (
          <Wait state={images} />
        )}
      </View>
    );
  }
  if (comic) {
    const b = books[comic.id],
      offline = read<Chapter[]>(key + "-offline-" + comic.id, []);
    return (
      <ScrollView contentContainerStyle={S.pad}>
        <Button label="Back to manga" on={back} />
        <Text style={S.head}>{comic.title}</Text>
        <Button
          label={b?.saved ? "Remove bookmark" : "Bookmark"}
          on={() =>
            persist({ ...b, comic, page: b?.page || 0, saved: !b?.saved })
          }
        />
        {b?.chapter && (
          <Button
            active
            label={"Resume " + b.chapter.title + " • p." + (b.page + 1)}
            on={() => open(b.chapter)}
          />
        )}
        {offline.map((c) => (
          <Button
            key={c.id}
            label={"Offline • " + c.title}
            on={() => open(c)}
          />
        ))}
        <Choice
          options={["en", "hi", "ja", "es", "fr", "pt-br", "id"]}
          value={lang}
          set={(l) => {
            language(l);
            next(0);
          }}
        />
        <Text style={S.text}>{progress || "Chapters"}</Text>
        {!ch.data ? (
          <Wait state={ch} />
        ) : ch.data.length ? (
          ch.data.map((c) => (
            <View key={c.id} style={S.row}>
              <Pressable
                style={{ flex: 1, paddingVertical: 14 }}
                onPress={() => {
                  persist({
                    ...books[comic.id],
                    comic,
                    chapter: c,
                    page:
                      books[comic.id]?.chapter?.id === c.id
                        ? books[comic.id].page
                        : 0,
                  });
                  open(c);
                }}
              >
                <Text style={S.text}>{c.title}</Text>
              </Pressable>
              <Button
                label={saved(c.id).exists ? "Saved" : "Save"}
                disabled={!!progress || saved(c.id).exists}
                on={() => download(c)}
              />
            </View>
          ))
        ) : (
          <Text style={S.muted}>No chapters in this language.</Text>
        )}
        <View style={S.row}>
          <Button label="Previous" disabled={!page} on={() => next(page - 1)} />
          <Button
            label="Next"
            disabled={!ch.data || ch.data.length < 50}
            on={() => next(page + 1)}
          />
        </View>
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={S.pad}>
      <Text style={S.head}>Manga</Text>
      <Choice
        value={tab}
        options={["Discover", "Bookmarks", "History", "Offline"]}
        set={show}
      />
      {tab === "Discover" && (
        <>
          <Field
            value={term}
            set={input}
            submit={() => set(term.trim())}
            placeholder={
              "Search " +
              (engines().find(
                (x) => uid(x) === read<string>(scope() + "-source-Manga", ""),
              )?.title || "MangaDex")
            }
          />
          <Button label="Search" on={() => set(term.trim())} />
          {!results.data && <Wait state={results} />}
        </>
      )}
      {(tab === "Discover"
        ? results.data || []
        : Object.values(books)
            .filter((b) =>
              tab === "Bookmarks"
                ? b.saved
                : tab === "History"
                  ? b.chapter
                  : read<Chapter[]>(key + "-offline-" + b.comic.id, []).length,
            )
            .map((b) => b.comic)
      ).map((c) => (
        <Pressable
          key={c.id}
          style={S.row}
          onPress={() => {
            select(c);
            next(0);
          }}
        >
          <Cover uri={c.cover} />
          <Text style={[S.text, { flex: 1 }]}>{c.title}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
