import { request, backend } from "./api";
import type { Entry } from "./model";
export type Addon = {
  url: string;
  name: string;
  version: string;
  prefixes: string[];
};
export function https(s: unknown) {
  if (typeof s !== "string" || !s.startsWith("https://")) return false;
  try {
    const u = new URL(s);
    return !u.username && !u.password && u.protocol === "https:";
  } catch {
    return false;
  }
}
export function manifest(url: string, m: any): Addon {
  if (
    !https(url) ||
    !new URL(url).pathname.endsWith("/manifest.json") ||
    !m?.name ||
    !Array.isArray(m.resources)
  )
    throw Error("Enter an HTTPS stream addon manifest.json");
  const stream = m.resources.find(
    (v: any) => v === "stream" || v?.name === "stream",
  );
  if (!stream) throw Error("No stream resource");
  const prefixes = stream.idPrefixes || m.idPrefixes || [];
  if (
    !Array.isArray(prefixes) ||
    (prefixes.length &&
      !prefixes.some((p) => ["kitsu", "tt", "anilist"].includes(p)))
  )
    throw Error("Unsupported episode identifiers");
  return {
    url,
    name: String(m.name),
    version: String(m.version || ""),
    prefixes,
  };
}
export function direct(rows: any, lang: string) {
  if (!Array.isArray(rows)) return;
  const tags: Record<string, string> = {
    hi: "hi|hin|hindi|हिन्दी",
    en: "en|eng|english",
    ja: "ja|jpn|japanese",
    ta: "ta|tam|tamil",
    te: "te|tel|telugu",
    fr: "fr|fra|french",
    es: "es|spa|spanish",
  };
  return rows.find(
    (r) =>
      https(r?.url) &&
      !r.externalUrl &&
      !r.infoHash &&
      !r.behaviorHints?.proxyHeaders &&
      (lang === "Auto" ||
        new RegExp(
          "(?:^|[^a-z])(" + (tags[lang] || "(?!)") + ")(?:$|[^a-z])",
          "i",
        ).test([r.language, r.name, r.title, r.description].join(" "))),
  )?.url as string | undefined;
}
export async function resolve(
  e: Entry,
  ep: number,
  lang: string,
  addon: Addon | undefined,
  get = request,
): Promise<string> {
  if (!Number.isInteger(ep) || ep < 1) throw Error("Invalid episode");
  let id = e.id;
  if (addon) {
    const keys: string[] = [];
    if (id > 0 && addon.prefixes.includes("anilist"))
      keys.push("anilist:" + id + ":" + ep);
    if (!keys.length) {
      const map = await get(
        "https://api.ani.zip/mappings?" +
          (id > 0 ? "anilist_id=" + id : "mal_id=" + Math.abs(id)),
      );
      const m = map.mappings,
        row = map.episodes?.[String(ep)];
      if (
        m?.kitsu_id &&
        (!addon.prefixes.length || addon.prefixes.includes("kitsu"))
      )
        keys.push("kitsu:" + m.kitsu_id + ":" + ep);
      if (
        /^tt\d+$/.test(m?.imdb_id) &&
        (!addon.prefixes.length || addon.prefixes.includes("tt")) &&
        row?.seasonNumber != null &&
        row?.episodeNumber != null
      )
        keys.push(m.imdb_id + ":" + row.seasonNumber + ":" + row.episodeNumber);
    }
    for (const key of keys) {
      const url = new URL(
        "./stream/series/" + encodeURIComponent(key) + ".json",
        addon.url,
      );
      const uri = direct((await get(url.href)).streams, lang);
      if (uri) return uri;
    }
    throw Error(
      "Selected extension has no matching direct HTTPS stream. Check language or source.",
    );
  }
  if (id < 0)
    id = (await get("https://api.ani.zip/mappings?mal_id=" + Math.abs(id)))
      .mappings?.anilist_id;
  if (!(id > 0)) throw Error("Missing AniList mapping");
  if (lang === "hi") {
    try {
      const data = await get(
        "https://anidashgo.vercel.app/api/justanime?action=hindi&" +
          new URLSearchParams({
            title: e.title,
            total: String(e.total || 0),
            episode: String(ep),
            kind: e.format === "MOVIE" ? "movie" : "series",
          }),
      );
      const stream = direct(
        data.sources?.filter((x: any) => x.kind !== "embed"),
        "Auto",
      );
      if (stream) return stream;
    } catch {}
    const getHindi = (action: string, q: string) =>
      get(backend + "/hindi?action=" + action + "&" + q);
    const item = (
      await getHindi("search", "query=" + encodeURIComponent(e.title))
    ).results?.find(
      (r: any) =>
        r.title?.trim().toLowerCase() === e.title.trim().toLowerCase(),
    );
    if (item) {
      const episode = (
        await getHindi("episodes", "url=" + encodeURIComponent(item.url))
      ).episodes?.find((r: any) => r.number === ep);
      if (episode) {
        const rows = (
          await getHindi("source", "url=" + encodeURIComponent(episode.url))
        ).sources;
        const url = direct(
          rows?.filter(
            (r: any) => r.kind !== "embed" && /\.(mp4|m3u8)(\?|$)/i.test(r.url),
          ),
          "Auto",
        );
        if (url) return url;
      }
    }
  } else if (["Auto", "ja", "en"].includes(lang)) {
    const type = lang === "en" ? "dub" : "sub";
    for (const suffix of ["", "/megaplay", "/anineko/" + type]) {
      try {
        const d = await get(
          backend +
            "/justanime?path=" +
            encodeURIComponent("/watch/" + id + "/episode/" + ep + suffix),
        );
        const block =
          d[type] ??
          (type === "sub" ? d.hsub : null) ??
          (suffix.endsWith("/" + type) || type === "sub" ? d : null);
        const url = direct(block?.sources, "Auto");
        if (url) return url;
      } catch {}
    }
    const root = "https://anidashgo.vercel.app/api/";
    const query = new URLSearchParams({
      title: e.title,
      anilistId: String(id),
      episode: String(ep),
      category: type,
      year: String(e.year || ""),
      eps: String(e.total || ""),
      fmt: e.format || "",
    });
    for (const source of ["hianime", "anikoto"]) {
      try {
        let path = root + source + "?action=auto&" + query;
        if (source === "hianime") {
          const result = await get(
            root + "hianime?action=search&query=" + encodeURIComponent(e.title),
          );
          const hit = result.results?.find(
            (r: any) =>
              String(r.anilistId) === String(id) ||
              r.title?.trim().toLowerCase() === e.title.trim().toLowerCase(),
          );
          if (!hit?.id) continue;
          path =
            root +
            "hianime?action=streams&id=" +
            encodeURIComponent(hit.id) +
            "&" +
            query;
        }
        const data = await get(path);
        const url = direct(
          data.sources
            ?.filter(
              (r: any) => r.isDub === undefined || r.isDub === (type === "dub"),
            )
            .map((r: any) => ({
              ...r,
              url: r.url?.startsWith("/api/")
                ? "https://anidashgo.vercel.app" + r.url
                : r.url,
            })),
          "Auto",
        );
        if (url) return url;
      } catch {}
    }
  }
  throw Error(
    "No matching direct stream. Check your extension or open a local file.",
  );
}
