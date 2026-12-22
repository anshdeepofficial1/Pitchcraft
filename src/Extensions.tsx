import {
  engines,
  uid,
  chosen,
  useSource,
  execute,
  type Installed,
} from "./runtime";
import { warn } from "./ui";
import { device } from "./device";
import { File, Paths } from "expo-file-system";
import { randomUUID } from "expo-crypto";
import { manifest, type Addon } from "./sources";
import { useState } from "react";
import { View, Text, Alert, Linking } from "react-native";
import { read, write, scope } from "./store";
import { request } from "./api";
import { Field, Choice, Button, S } from "./ui";
type Source = {
  title: string;
  lang: string;
  version: string;
  kind: string;
  link: string;
  pkg?: string;
  meta?: any;
};
type Repo = { url: string; items: Source[] };
export function Extensions() {
  const key = scope() + "-repos";
  const [addons, update] = useState(() => read<Addon[]>(key + "-streams", []));
  const [selected, select] = useState(() => read<string>(key + "-active", ""));
  function activate(url: string) {
    useSource(undefined, "Anime");
    write(key + "-active", url);
    select(url);
  }
  function install(list: Addon[]) {
    write(key + "-streams", list);
    update(list);
  }
  const [repos, set] = useState(() => read<Repo[]>(key, [])),
    [url, edit] = useState(""),
    [term, query] = useState(""),
    [lang, language] = useState("All"),
    [kind, filter] = useState("All"),
    [busy, toggle] = useState(false);
  function persist(next: Repo[]) {
    write(key, next);
    set(next);
    language("All");
  }
  async function add(path: string) {
    const u = new URL(path.trim());
    if (u.protocol !== "https:" || u.username || u.password)
      throw Error("Use a public HTTPS JSON index.");
    toggle(true);
    try {
      const rows = await request(u.href);
      if (!Array.isArray(rows)) {
        const a = manifest(u.href, rows);
        install([a, ...addons.filter((x) => x.url !== a.url)]);
        activate(a.url);
        edit("");
        return;
      }
      if (!Array.isArray(rows) || !rows.length || rows.length > 5000)
        throw Error("Expected an extension index array");
      const items: Source[] = rows
        .filter((x) => x && typeof x.name === "string" && x.name.length < 150)
        .map((x) => {
          const link = new URL(
            String(x.apk ? "apk/" + x.apk : x.sourceCodeUrl || x.baseUrl || ""),
            u.href,
          );
          return {
            title: x.name,
            meta: x.sourceCodeUrl ? x : undefined,
            pkg:
              x.apk && typeof x.pkg === "string" && link.origin === u.origin
                ? x.pkg
                : undefined,
            lang: String(x.lang || "all").toLowerCase(),
            version: String(x.version || ""),
            kind:
              x.isManga ||
              x.itemType === 0 ||
              /tachiyomi\.extension\./.test(x.pkg)
                ? "Manga"
                : x.itemType === 2
                  ? "Novel"
                  : "Anime",
            link: link.protocol === "https:" ? link.href : "",
          };
        });
      if (!items.length) throw Error("No supported records");
      persist([
        { url: u.href, items },
        ...repos.filter((r) => r.url !== u.href),
      ]);
      edit("");
    } finally {
      toggle(false);
    }
  }
  async function apk(x: Source) {
    if (!x.pkg || !x.link || busy) return;
    toggle(true);
    const f = new File(Paths.cache, "extension-" + randomUUID() + ".apk");
    try {
      for (const file of Paths.cache.list())
        if (
          file instanceof File &&
          /^extension-.*\.apk$/.test(file.name) &&
          file.modificationTime &&
          Date.now() - file.modificationTime > 86400000
        )
          file.delete();
      await File.downloadFileAsync(x.link, f);
      if (!(await device.install(f.uri, x.pkg))) {
        f.delete();
        Alert.alert(
          "Return and tap install again after allowing installation.",
        );
      }
    } catch (e) {
      if (f.exists) f.delete();
      Alert.alert(String(e));
    } finally {
      toggle(false);
    }
  }
  const [installed, show] = useState(engines);
  const [limit, more] = useState(30);
  const current = (kind: string) =>
    read<string>(scope() + "-source-" + kind, "");
  const [active, refresh] = useState(0);
  function save(list: Installed[]) {
    write(scope() + "-engines", list);
    show(list);
  }
  async function enable(x: Source) {
    toggle(true);
    try {
      let list: Installed[] = [];
      if (x.pkg) {
        const version = (
          await device.source(x.pkg, JSON.stringify({ op: "inspect" }))
        )[0].version;
        const sources = await device.source(
          x.pkg,
          JSON.stringify({ op: "sources", manga: x.kind === "Manga", version }),
        );
        list = sources.map((r) => ({
          id: r.id,
          title: r.name,
          version,
          pkg: x.pkg,
          lang: r.lang,
          kind: x.kind,
        }));
      } else {
        const response = await fetch(x.link);
        if (!response.ok || !(response.url || x.link).startsWith("https://"))
          throw Error("Could not fetch extension");
        const script = await response.text();
        if (
          script.length > 1000000 ||
          !script.includes("DefaultExtension") ||
          !script.includes("MProvider")
        )
          throw Error(
            "Only Mangayomi JavaScript MProvider sources are supported",
          );
        list = [
          {
            id: String(x.meta.id),
            title: x.title,
            kind: x.kind,
            lang: x.lang,
            meta: x.meta,
            version: x.version,
            script,
          },
        ];
      }
      save([
        ...list,
        ...installed.filter((a) => !list.some((b) => uid(a) === uid(b))),
      ]);
      Alert.alert(
        "Extension added",
        "Choose it in Installed sources to use it.",
      );
    } finally {
      toggle(false);
    }
  }
  function trust(x: Source) {
    Alert.alert(
      "Enable trusted extension?",
      (x.pkg || x.link) +
        (x.pkg
          ? "\nNative code runs with AniDash app access. Enable only publishers you trust."
          : "\nScripts can send search and playback requests to external sites."),
      [
        { text: "Cancel" },
        { text: "Enable", onPress: () => void enable(x).catch(warn) },
      ],
    );
  }
  const all = repos.flatMap((r) => r.items);
  const found = all.filter(
    (i) =>
      (kind === "All" || i.kind === kind) &&
      (lang === "All" || lang === i.lang) &&
      i.title.toLowerCase().includes(term.toLowerCase()),
  );
  return (
    <View style={S.panel}>
      <Text style={S.h}>Extensions</Text>
      <Text style={S.muted}>
        Automatic playback includes three built-in sources. Add a trusted
        repository or select an installed source below.
      </Text>
      <Text style={S.h}>Installed sources</Text>
      {installed.map((s) => (
        <View key={uid(s)} style={S.wrap}>
          <Button
            active={current(s.kind) === uid(s)}
            label={s.title + " · " + s.lang + " · " + s.kind}
            on={() => {
              useSource(s, s.kind);
              if (s.kind === "Anime") select("");
              refresh(active + 1);
            }}
          />
          <Button
            label="Test search"
            on={async () => {
              const data = await execute(s, "search", "One Piece");
              Alert.alert(
                s.title,
                data.length +
                  " results" +
                  (data[0]?.name ? " · " + data[0].name : ""),
              );
            }}
          />
          <Button
            label="Remove"
            on={() => {
              if (current(s.kind) === uid(s)) useSource(undefined, s.kind);
              save(installed.filter((i) => i !== s));
            }}
          />
        </View>
      ))}
      <Button
        label="Use MangaDex"
        active={!current("Manga")}
        on={() => {
          useSource(undefined, "Manga");
          refresh(active + 1);
        }}
      />
      <Text style={S.h}>Repositories</Text>
      <View style={S.wrap}>
        {Object.entries({
          Aniyomi:
            "https://raw.githubusercontent.com/msrofficial/anime-repo/repo/index.min.json",
          Mangayomi:
            "https://raw.githubusercontent.com/Mallyd11/mangayomi-anime-extensions/main/anime_index.json",
          Manga:
            "https://raw.githubusercontent.com/keiyoushi/extensions/repo/index.min.json",
          "Kohi-den":
            "https://kohiden.xyz/Kohi-den/extensions/raw/branch/main/index.min.json",
          Yuzono:
            "https://raw.githubusercontent.com/yuzono/anime-repo/repo/index.min.json",
          Secozzi:
            "https://raw.githubusercontent.com/Secozzi/aniyomi-extensions/refs/heads/repo/index.min.json",
        }).map(([label, url]) => (
          <Button
            key={label}
            label={label}
            disabled={busy}
            on={() => add(url)}
          />
        ))}
      </View>
      <Field
        value={url}
        set={edit}
        placeholder="HTTPS index or manifest.json"
      />
      <Button
        label="Install or add catalog"
        disabled={busy}
        on={() => add(url)}
      />
      <Button
        active={!selected && !current("Anime")}
        label="Automatic playback"
        on={() => {
          activate("");
          refresh(active + 1);
        }}
      />
      {addons.map((a) => (
        <View key={a.url} style={S.wrap}>
          <Button
            active={selected === a.url}
            label={a.name + " " + a.version}
            on={() => activate(a.url)}
          />
          <Button disabled={busy} label="Update" on={() => add(a.url)} />
          <Button
            disabled={busy}
            label="Uninstall"
            on={() => {
              if (selected === a.url) activate("");
              install(addons.filter((x) => x.url !== a.url));
            }}
          />
        </View>
      ))}
      {repos.map((r) => (
        <View key={r.url}>
          <Text style={S.muted}>{r.url}</Text>
          <View style={S.row}>
            <Button label="Refresh" disabled={busy} on={() => add(r.url)} />
            <Button
              label="Remove"
              disabled={busy}
              on={() => persist(repos.filter((x) => x !== r))}
            />
          </View>
        </View>
      ))}
      <Field value={term} set={query} placeholder="Search sources" />
      <Choice
        options={["All", "Anime", "Manga", "Novel"]}
        value={kind}
        set={filter}
      />
      <Choice
        options={["All", ...new Set(all.map((i) => i.lang))]}
        value={lang}
        set={language}
      />
      <Text style={S.muted}>{found.length} matches</Text>
      {found.slice(0, limit).map((x, i) => (
        <View key={i}>
          <Text style={S.text}>
            {x.title} • {x.lang} • {x.version}
          </Text>
          {x.pkg && x.link ? (
            <View style={S.wrap}>
              <Button
                disabled={busy}
                label="Install / update"
                on={() =>
                  Alert.alert(
                    "Trust this extension?",
                    x.pkg +
                      " from " +
                      new URL(x.link).hostname +
                      ". Only install packages from trusted publishers.",
                    [
                      { text: "Cancel" },
                      { text: "Review in Android", onPress: () => void apk(x) },
                    ],
                  )
                }
              />
              <Button
                label="Enable installed APK"
                disabled={busy}
                on={() => trust(x)}
              />
              <Button label="Uninstall" on={() => device.remove(x.pkg!)} />
            </View>
          ) : x.meta && x.link && x.kind !== "Novel" ? (
            <Button
              label="Install / update script"
              disabled={busy}
              on={() => trust(x)}
            />
          ) : null}
        </View>
      ))}
      {found.length > limit && (
        <Button label="Load more" on={() => more(limit + 30)} />
      )}
    </View>
  );
}
