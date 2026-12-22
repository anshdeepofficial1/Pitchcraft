// Adapted from AniDash's CloudWatchProgressSync under Apache-2.0.
export type Entry = {
  id: number;
  mal?: number;
  adult?: boolean;
  title: string;
  cover: string;
  hero?: string;
  total?: number;
  year?: number;
  description?: string;
  genres?: string[];
  rating?: number;
  format?: string;
  next?: { episode: number; airingAt: number };
  related?: Entry[];
  cast?: string[];
  voices?: { id: number; name: string; image: string; role: string }[];
  status?: string;
  origin?: string;
  trailer?: string;
};
export const statuses = [
  "CURRENT",
  "PLANNING",
  "COMPLETED",
  "PAUSED",
  "DROPPED",
  "REPEATING",
] as const;
export type Status = (typeof statuses)[number];
export type Mark = {
  media: Entry;
  status: Status;
  count: number;
  score: number;
  notes: string;
  updated: number;
};
export type List = Record<string, Mark>;
export type Tracker = "AniList" | "MAL";
export const malStatuses = {
  CURRENT: "watching",
  PLANNING: "plan_to_watch",
  COMPLETED: "completed",
  PAUSED: "on_hold",
  DROPPED: "dropped",
  REPEATING: "watching",
};
const tag = /shx:ep=(\d+)&sec=(\d+)(?:&dur=(\d+))?/;
export function resume(m?: Mark) {
  const n = m?.notes.match(tag),
    count = m?.count ?? 0;
  const ep = Number(n?.[1]),
    sec = Number(n?.[2]),
    dur = Number(n?.[3] ?? 1440);
  if (
    ep > count &&
    sec > 0 &&
    sec < dur &&
    (!m?.media.total || ep <= m.media.total)
  )
    return { ep, sec, dur };
  return {
    ep: Math.min(count + 1, m?.media.total || Infinity),
    sec: 0,
    dur: 0,
  };
}
export function note(
  old: string,
  ep: number,
  seconds: number,
  duration: number,
) {
  const t =
    "shx:ep=" +
    ep +
    "&sec=" +
    Math.floor(seconds) +
    (duration > 0 ? "&dur=" + Math.ceil(duration) : "");
  return tag.test(old) ? old.replace(tag, t) : t + (old ? "\n" + old : "");
}
export function mergeNotes(remote: string, local: string) {
  const checkpoint = local.match(tag)?.[0];
  if (!checkpoint) return remote;
  return tag.test(remote)
    ? remote.replace(tag, checkpoint)
    : checkpoint + (remote ? "\n" + remote : "");
}
export function media(a: any): Entry {
  return {
    id: a.id,
    adult: !!a.isAdult,
    mal: a.idMal,
    title: a.title.english || a.title.romaji || a.title.native,
    cover: a.coverImage.extraLarge || a.coverImage.large,
    hero: a.bannerImage,
    description: a.description?.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&"),
    total: a.episodes,
    year: a.startDate?.year,
    rating: a.averageScore,
    genres: a.genres,
    format: a.format,
    next: a.nextAiringEpisode,
    related: a.relations?.nodes
      .filter((e: any) => e.type === "ANIME" && !e.isAdult)
      .map(media),
    status: a.status,
    origin: a.countryOfOrigin,
    voices: a.characters?.edges?.flatMap(
      (c: any) =>
        c.voiceActors?.slice(0, 1).map((v: any) => ({
          id: v.id,
          name: v.name.full,
          image: v.image.large,
          role: c.node.name.full,
        })) || [],
    ),
    cast: a.characters?.nodes.map((c: any) => c.name.full),
    trailer: a.trailer?.site === "youtube" ? a.trailer.id : undefined,
  };
}
export function fromMal(n: any): Entry {
  return {
    id: -n.id,
    adult: n.nsfw === "black",
    mal: n.id,
    title: n.title,
    cover: n.main_picture?.large || n.main_picture?.medium,
    total: n.num_episodes,
    description: n.synopsis,
    year: Number(n.start_date?.slice(0, 4)) || undefined,
    rating: n.mean ? Math.round(n.mean * 10) : undefined,
    genres: n.genres?.map((x: any) => x.name),
  };
}
export function malMark(n: any, l: any): Mark {
  return {
    media: fromMal(n),
    status: l.is_rewatching
      ? "REPEATING"
      : statuses.find((s) => malStatuses[s] === l.status) || "CURRENT",
    count: l.num_episodes_watched || 0,
    score: l.score || 0,
    notes: l.comments || "",
    updated: Date.parse(l.updated_at) || 0,
  };
}
export function reconcile(disk: List, cloud: List, queue: List) {
  const result = { ...cloud };
  for (const d of Object.values(disk)) {
    const same = Object.values(result).find(
      (c) =>
        c.media.id === d.media.id ||
        (d.media.mal && c.media.mal === d.media.mal),
    );
    if (same && same.media.id < 0 && d.media.id > 0) {
      delete result[same.media.id];
      result[d.media.id] = { ...same, media: d.media };
    }
  }
  for (const m of Object.values(queue)) {
    for (const [id, other] of Object.entries(result))
      if (m.media.mal && m.media.mal === other.media.mal) delete result[id];
    result[m.media.id] = m;
  }
  return result;
}
export function checkpoint(
  m: Mark,
  ep: number,
  sec: number,
  dur: number,
): Mark {
  if (ep <= m.count && m.status !== "REPEATING") return m;
  const complete = dur > 0 && sec >= dur - 1;
  const count = Math.max(m.count, complete ? ep : ep - 1);
  return {
    ...m,
    updated: Date.now(),
    count,
    status: count === m.media.total ? "COMPLETED" : "CURRENT",
    notes: note(m.notes, ep, complete ? 0 : sec, dur),
  };
}
export function mergeEdit(remote: Mark | undefined, local: Mark, base: number) {
  if (
    remote &&
    remote.updated > base &&
    (resume(remote).ep !== resume(local).ep ||
      remote.count !== local.count ||
      remote.score !== local.score ||
      remote.status !== local.status ||
      resume(remote).sec !== resume(local).sec)
  )
    throw Error("Changed on another device. Review the conflict in Library.");
  return {
    ...local,
    notes: mergeNotes(remote?.notes ?? local.notes, local.notes),
  };
}
