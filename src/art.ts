import { request } from "./api";
import type { Entry } from "./model";
export type Season = {
  n: number;
  title: string;
  image: string;
  first: number;
  last: number;
};
export function seasonArt(html: string) {
  const seasons: Season[] = [];
  let first = 1;
  for (const match of html.matchAll(
    /<a href="\/tv\/[^"]+\/season\/(\d+)">\s*<div[^>]*>?\s*<img[^>]*?src="https:\/\/(?:media\.themoviedb\.org|image\.tmdb\.org)\/t\/p\/[^/]+\/([\w-]+\.(?:jpg|png))"[^>]*?alt="([^"]*)"[\s\S]{0,1600}?•\s*(\d+)\s*Episodes?/gi,
  )) {
    const n = Number(match[1]),
      count = Number(match[4]);
    if (!n) continue;
    if (n !== seasons.length + 1 || !count) break;
    seasons.push({
      n,
      title: match[3].replace(/&amp;/g, "&"),
      image: "https://image.tmdb.org/t/p/w500/" + match[2],
      first,
      last: first + count - 1,
    });
    first += count;
  }
  return seasons;
}
export type Still = {
  ep: number;
  title: string;
  image: string;
  summary: string;
  date: string;
  runtime?: number;
  season: number;
  number: number;
};
export async function artwork(e: Entry) {
  const data = await request(
    "https://api.ani.zip/mappings?" +
      (e.id > 0 ? "anilist_id=" + e.id : "mal_id=" + Math.abs(e.id)),
  );
  const imdb = data.mappings?.imdb_id,
    tmdb = data.mappings?.themoviedb_id;
  const film = e.format === "MOVIE";
  const [meta, posters] = await Promise.all([
    /^tt\d+$/.test(imdb)
      ? request(
          "https://v3-cinemeta.strem.io/meta/" +
            (film ? "movie" : "series") +
            "/" +
            imdb +
            ".json",
        )
          .then((x) => x.meta)
          .catch(() => null)
      : null,
    !film && /^\d+$/.test(tmdb)
      ? (async () => {
          const c = new AbortController(),
            timer = setTimeout(() => c.abort(), 8000);
          try {
            const r = await fetch(
              "https://www.themoviedb.org/tv/" + tmdb + "/seasons",
              { headers: { "Accept-Language": "en-US" }, signal: c.signal },
            );
            return r.ok ? seasonArt(await r.text()) : [];
          } finally {
            clearTimeout(timer);
          }
        })().catch(() => [])
      : [],
  ]);
  const videos = new Map<number, any>(
    (meta?.videos || [])
      .filter((x: any) => x.tvdb_id)
      .map((x: any) => [Number(x.tvdb_id), x]),
  );
  const rows: Still[] = [];
  for (const [k, x] of Object.entries<any>(data.episodes || {})) {
    if (!/^[1-9]\d*$/.test(k) || x.seasonNumber === 0) continue;
    const v = videos.get(Number(x.tvdbId));
    rows.push({
      ep: +k,
      title: x.title?.en || v?.name || "",
      image: x.image || v?.thumbnail || "",
      summary: x.overview || v?.overview || "",
      date: x.airDate || "",
      runtime: x.runtime || x.length,
      season: x.seasonNumber,
      number: x.episodeNumber,
    });
  }
  let seasons: Season[] = [];
  const start = rows[0];
  if (
    start?.season === 1 &&
    start?.number === 1 &&
    posters.length &&
    (!e.total || e.total >= posters[0].last || posters.length === 1)
  )
    seasons = posters.filter((x) => x.first <= rows[rows.length - 1].ep);
  else
    for (const row of rows) {
      const n = row.season || 1;
      const last = seasons.at(-1);
      if (last?.n === n) last.last = row.ep;
      else
        seasons.push({
          n,
          first: row.ep,
          last: row.ep,
          title: "Season " + n,
          image: posters.find((x) => x.n === n)?.image || row.image,
        });
    }
  if (
    rows.length &&
    Number(tmdb) === 37854 &&
    seasons[0]?.title === "East Blue"
  ) {
    // TMDB season totals include specials. Preserve the absolute AniList episode index.
    const starts = [
      1, 62, 78, 92, 131, 144, 196, 229, 264, 337, 382, 408, 422, 517, 579, 629,
      687, 747, 780, 878, 892, 1086, 1156,
    ];
    seasons = posters
      .filter((s) => starts[s.n - 1] && starts[s.n - 1] <= rows.at(-1)!.ep)
      .map((s) => ({
        ...s,
        first: starts[s.n - 1],
        last: (starts[s.n] || rows.at(-1)!.ep + 1) - 1,
      }));
  }
  return { rows, seasons, imdb, meta };
}
