import {
  media,
  fromMal,
  malMark,
  malStatuses,
  mergeEdit,
  type Entry,
  type List,
  type Mark,
  type Tracker,
} from "./model";
export type Session = {
  service: Tracker;
  paired?: boolean;
  id: number;
  name: string;
  token: string;
  refresh?: string;
  expires: number;
};
export const malId =
  process.env.EXPO_PUBLIC_MAL_CLIENT_ID || "dafce95c66734efefa19650c84178416";
export const aniId = process.env.EXPO_PUBLIC_ANILIST_CLIENT_ID || "50037";
export const backend = "https://anidashweb.vercel.app/api";
let adult = false;
export function setAdult(show: boolean) {
  adult = show;
}
const malRoot = "https://api.myanimelist.net/v2";
export async function request(url: string, options: RequestInit = {}) {
  const c = new AbortController(),
    timer = setTimeout(() => c.abort(), 18000);
  try {
    const r = await fetch(url, { ...options, signal: c.signal });
    if (!r.ok)
      throw Error(
        r.status === 401
          ? "Sign in again"
          : r.status === 429
            ? "Rate limited. Please retry later."
            : "Request failed (" + r.status + ")",
      );
    const data = await r.json();
    if (data.errors?.length) throw Error(data.errors[0].message);
    return data;
  } finally {
    clearTimeout(timer);
  }
}
const auth = (token?: string): Record<string, string> =>
  token ? { Authorization: "Bearer " + token } : {};
export async function pairRequest(path: string, body?: object) {
  const origin = "https://anidashgo.vercel.app";
  return request(origin + "/api/device-pair/" + path, {
    credentials: "include",
    headers: { "Content-Type": "application/json", Origin: origin },
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  });
}
export async function gql(
  query: string,
  variables: object,
  token?: string,
  paired = false,
) {
  if (paired) return (await pairRequest("anilist", { query, variables })).data;
  return (
    await request("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...auth(token) },
      body: JSON.stringify({ query, variables }),
    })
  ).data;
}
const base =
  "id idMal type isAdult title{english romaji native} coverImage{extraLarge large} bannerImage startDate{year} averageScore episodes genres format nextAiringEpisode{episode airingAt}";
const full =
  base +
  " description(asHtml:false) trailer{id site} relations{nodes{" +
  base +
  "}} status countryOfOrigin characters(perPage:12,sort:ROLE){nodes{name{full}} edges{node{name{full}} voiceActors(language:JAPANESE){id name{full} image{large}}}}";
export async function home(): Promise<Record<string, Entry[]>> {
  const group = (sort: string, filter = "") =>
    "Page(perPage:18){media(type:ANIME," +
    (adult ? "" : "isAdult:false,") +
    "sort:" +
    sort +
    filter +
    "){" +
    base +
    " description(asHtml:false)}}";
  const d = await gql(
    "query{Trending:" +
      group("TRENDING_DESC") +
      " Airing:" +
      group("POPULARITY_DESC", ",status:RELEASING") +
      " Popular:" +
      group("POPULARITY_DESC") +
      " Upcoming:" +
      group("POPULARITY_DESC", ",status:NOT_YET_RELEASED") +
      " Top:" +
      group("SCORE_DESC") +
      "}",
    {},
  );
  return Object.fromEntries(
    Object.keys(d).map((k) => [k, d[k].media.map(media)]),
  );
}
const mf = "nsfw,main_picture,num_episodes,mean,start_date,synopsis,genres";
export async function search(
  term: string,
  source: Tracker,
  page = 1,
): Promise<Entry[]> {
  if (source === "MAL") {
    const q = term
      ? "/anime?q=" + encodeURIComponent(term)
      : "/anime/ranking?ranking_type=all";
    const response = await request(
      malRoot +
        q +
        "&nsfw=" +
        adult +
        "&limit=24&offset=" +
        (page - 1) * 24 +
        "&fields=" +
        mf,
      { headers: { "X-MAL-CLIENT-ID": malId } },
    );
    return response.data.map((r: any) => fromMal(r.node));
  }
  return (
    await gql(
      "query($q:String,$p:Int){Page(page:$p,perPage:24){media(type:ANIME," +
        (adult ? "" : "isAdult:false,") +
        "search:$q,sort:" +
        (term ? "SEARCH_MATCH" : "TRENDING_DESC") +
        "){" +
        base +
        "}}}",
      { q: term || null, p: page },
    )
  ).Page.media.map(media);
}
export async function details(e: Entry): Promise<Entry> {
  const query =
    "query($id:Int){Media(" +
    (e.id < 0 ? "idMal" : "id") +
    ":$id,type:ANIME," +
    (adult ? "" : "isAdult:false") +
    "){" +
    full +
    "}}";
  return media((await gql(query, { id: Math.abs(e.id) })).Media);
}
export async function episodes(mal: number, page = 1) {
  return (
    await request(
      "https://api.jikan.moe/v4/anime/" + mal + "/episodes?page=" + page,
    )
  ).data as {
    mal_id: number;
    title: string;
    filler: boolean;
    recap: boolean;
  }[];
}
export async function tokenExchange(params: Record<string, string>) {
  const t = await request("https://myanimelist.net/v1/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: malId, ...params }).toString(),
  });
  return {
    token: String(t.access_token),
    refresh: t.refresh_token as string,
    expires: Date.now() + 1000 * t.expires_in,
  };
}
export async function identify(service: Tracker, token: string) {
  const v =
    service === "MAL"
      ? await request(malRoot + "/users/@me", { headers: auth(token) })
      : (await gql("query{Viewer{id name}}", {}, token)).Viewer;
  if (!v?.id) throw Error("Could not identify account");
  return { id: v.id as number, name: v.name as string };
}
const listFields = "progress status score(format:POINT_10) notes updatedAt";
function mark(l: any, m: Entry): Mark {
  return {
    media: m,
    count: l.progress,
    status: l.status,
    score: l.score || 0,
    notes: l.notes || "",
    updated: l.updatedAt * 1000,
  };
}
export async function library(s: Session): Promise<List> {
  const data: List = {};
  if (
    s.paired &&
    (await gql("query{Viewer{id}}", {}, undefined, true)).Viewer.id !== s.id
  )
    throw Error("Paired account changed");
  for (let page = 1; page <= 250; page++) {
    if (s.service === "MAL") {
      const res = await request(
        malRoot +
          "/users/@me/animelist?nsfw=" +
          adult +
          "&limit=100&offset=" +
          (page - 1) * 100 +
          "&fields=" +
          mf +
          ",list_status{comments,updated_at,is_rewatching}",
        { headers: auth(s.token) },
      );
      for (const item of res.data) {
        const m = malMark(item.node, item.list_status);
        data[m.media.id] = m;
      }
      if (!res.paging?.next) return data;
    } else {
      const d = (
        await gql(
          "query($id:Int,$p:Int){Page(page:$p,perPage:50){pageInfo{hasNextPage}mediaList(userId:$id,type:ANIME){" +
            listFields +
            " media{" +
            base +
            "}}}}",
          { id: s.id, p: page },
          s.token,
          s.paired,
        )
      ).Page;
      for (const l of d.mediaList)
        if (l.media && (adult || !l.media.isAdult))
          data[l.media.id] = mark(l, media(l.media));
      if (!d.pageInfo.hasNextPage) return data;
    }
  }
  throw Error("List exceeds import limit. Previous copy preserved.");
}
export async function push(
  s: Session,
  m: Mark,
  baseTime: number,
): Promise<Mark> {
  if (s.service === "MAL") {
    const id = m.media.mal;
    if (!id) throw Error("Missing MAL mapping");
    const url = malRoot + "/anime/" + id;
    const item = await request(
      url + "?fields=my_list_status{comments,updated_at,is_rewatching}",
      { headers: auth(s.token) },
    );
    const remote = item.my_list_status
      ? malMark(item, item.my_list_status)
      : undefined;
    const next = mergeEdit(remote, m, baseTime);
    const body = new URLSearchParams({
      status:
        next.status === "REPEATING" ? "completed" : malStatuses[next.status],
      is_rewatching: String(next.status === "REPEATING"),
      score: String(next.score),
      num_watched_episodes: String(next.count),
      comments: next.notes,
    });
    const result = await request(url + "/my_list_status", {
      method: "PUT",
      headers: {
        ...auth(s.token),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });
    return { ...next, updated: Date.parse(result.updated_at) || Date.now() };
  }
  const id = m.media.id > 0 ? m.media.id : (await details(m.media)).id;
  const remote = await gql(
    "query($id:Int){Media(id:$id,type:ANIME){mediaListEntry{" +
      listFields +
      "}} Viewer{id}}",
    { id },
    s.token,
    s.paired,
  );
  if (remote.Viewer.id !== s.id) throw Error("Account changed");
  const last = remote.Media.mediaListEntry;
  const next = mergeEdit(last ? mark(last, m.media) : undefined, m, baseTime);
  const save = await gql(
    "mutation($id:Int,$p:Int,$s:MediaListStatus,$n:String,$r:Int){SaveMediaListEntry(mediaId:$id,progress:$p,status:$s,notes:$n,scoreRaw:$r){" +
      listFields +
      "}}",
    { id, p: next.count, s: next.status, n: next.notes, r: next.score * 10 },
    s.token,
    s.paired,
  );
  return mark(save.SaveMediaListEntry, m.media);
}
export const md = "https://api.mangadex.org";
export async function manga(term: string) {
  const res = await request(
    md +
      "/manga?limit=30&includes[]=cover_art&contentRating[]=safe&contentRating[]=suggestive&" +
      (adult ? "contentRating[]=erotica&contentRating[]=pornographic&" : "") +
      (term
        ? "title=" + encodeURIComponent(term)
        : "order[followedCount]=desc"),
  );
  return res.data.map((m: any) => ({
    id: m.id,
    title: m.attributes.title.en || Object.values(m.attributes.title)[0],
    cover:
      "https://uploads.mangadex.org/covers/" +
      m.id +
      "/" +
      m.relationships.find((r: any) => r.type === "cover_art")?.attributes
        .fileName +
      ".256.jpg",
  })) as Comic[];
}
export type Comic = {
  engine?: string;
  link?: string;
  id: string;
  title: string;
  cover: string;
};
export async function chapters(id: string, lang: string, page: number) {
  return (
    await request(
      md +
        "/manga/" +
        id +
        "/feed?translatedLanguage[]=" +
        lang +
        "&limit=50&offset=" +
        page * 50 +
        "&order[volume]=asc&order[chapter]=asc",
    )
  ).data
    .filter((c: any) => !c.attributes.externalUrl)
    .map((c: any) => ({
      id: c.id,
      title:
        "Ch. " +
        (c.attributes.chapter || "Special") +
        "  " +
        (c.attributes.title || ""),
    })) as { id: string; title: string }[];
}
export async function pages(id: string): Promise<string[]> {
  const r = await request(md + "/at-home/server/" + id);
  return r.chapter.data.map(
    (name: string) => r.baseUrl + "/data/" + r.chapter.hash + "/" + name,
  );
}
