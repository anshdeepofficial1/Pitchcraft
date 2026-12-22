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
};
type Repo = { url: string; items: Source[] };
export function Extensions() {
  const key = scope() + "-repos";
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
  const all = repos.flatMap((r) => r.items);
  const found = all.filter(
    (i) =>
      (kind === "All" || i.kind === kind) &&
      (lang === "All" || lang === i.lang) &&
      i.title.toLowerCase().includes(term.toLowerCase()),
  );
  return (
    <View style={S.panel}>
      <Text style={S.h}>Extension catalogs</Text>
      <Text style={S.muted}>
        Browse repository metadata only. APK and script execution are
        unavailable in this preview.
      </Text>
      <Field value={url} set={edit} placeholder="HTTPS repository index" />
      <Button label="Add repository" disabled={busy} on={() => add(url)} />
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
      {found.slice(0, 100).map((x, i) => (
        <Text key={i} style={S.text}>
          {x.title} • {x.lang} • {x.version}
        </Text>
      ))}
    </View>
  );
}
