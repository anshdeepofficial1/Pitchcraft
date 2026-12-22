import { test, expect, afterEach } from "bun:test";
import {
  checkpoint,
  resume,
  mergeEdit,
  mergeNotes,
  malMark,
  note,
  reconcile,
  type Mark,
} from "../src/model";
import { library, push, type Session } from "../src/api";
const e = { id: 77, mal: 54, title: "Series", cover: "", total: 24 };
const m: Mark = {
  media: e,
  count: 3,
  score: 8,
  notes: "personal",
  updated: 7000,
  status: "CURRENT",
};
test("old checkpoints without duration", () =>
  expect(resume({ ...m, notes: "shx:ep=4&sec=90" })).toEqual({
    ep: 4,
    sec: 90,
    dur: 1440,
  }));
test("malformed tag", () =>
  expect(resume({ ...m, notes: "shx:ep=x&sec=90" }).sec).toBe(0));
test("earlier notes never rewind progress", () =>
  expect(resume({ ...m, notes: note("", 2, 100, 120) }).ep).toBe(4));
test("user text survives", () =>
  expect(mergeNotes("hello\nshx:ep=4&sec=80", "shx:ep=4&sec=88&dur=122")).toBe(
    "hello\nshx:ep=4&sec=88&dur=122",
  ));
test("pause stores seconds separately", () =>
  expect(resume(checkpoint(m, 4, 371, 1410))).toEqual({
    ep: 4,
    sec: 371,
    dur: 1410,
  }));
test("completion", () =>
  expect(checkpoint(m, 24, 1440, 1440).status).toBe("COMPLETED"));
test("replaying an older episode does not erase a checkpoint", () =>
  expect(checkpoint(m, 1, 45, 1440)).toBe(m));
test("newer remote edit is not overwritten", () =>
  expect(() => mergeEdit({ ...m, count: 5 }, m, 1000)).toThrow(/conflict/));
test("newer remote personal notes respected", () =>
  expect(mergeEdit({ ...m, notes: "keep" }, m, 7000).notes).toBe("keep"));
test("MAL mapping uses an independent key", () =>
  expect(malMark({ id: 54 }, { status: "on_hold" }).media.id).toBe(-54));
test("offline updates win over stale reads across mappings", () =>
  expect(
    Object.values(
      reconcile({}, { "-54": { ...m, media: { ...e, id: -54 } } }, { 77: m }),
    ),
  ).toEqual([m]));
const session: Session = {
  service: "AniList",
  id: 123,
  name: "local",
  token: "fixture",
  expires: 0,
};
const real = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = real;
});
function intercept(f: (url: string, o: any) => unknown) {
  globalThis.fetch = (async (u: any, o: any) =>
    Response.json(f(String(u), o))) as any;
}
test("AniList reads all pages", async () => {
  const pages: number[] = [];
  intercept((u, o) => {
    const p = JSON.parse(o.body).variables.p;
    pages.push(p);
    return {
      data: { Page: { pageInfo: { hasNextPage: p === 1 }, mediaList: [] } },
    };
  });
  await library(session);
  expect(pages).toEqual([1, 2]);
});
test("AniList reads notes before write and keeps score", async () => {
  const calls: any[] = [];
  intercept((u, o) => {
    const b = JSON.parse(o.body);
    calls.push(b);
    return {
      data: {
        Media: {
          mediaListEntry: {
            progress: 3,
            status: "CURRENT",
            score: 8,
            notes: "private",
            updatedAt: 7,
          },
        },
        Viewer: { id: 123 },
        SaveMediaListEntry: {
          score: 8,
          progress: 3,
          updatedAt: 8,
          notes: b.variables.n,
        },
      },
    };
  });
  const r = await push(session, checkpoint(m, 4, 40, 100), 7000);
  expect(calls[1].variables.r).toBe(80);
  expect(r.notes).toBe("shx:ep=4&sec=40&dur=100\nprivate");
});
test("wrong account stops before mutation", async () => {
  let count = 0;
  intercept(() => {
    count++;
    return { data: { Viewer: { id: 3 } } };
  });
  await expect(push(session, m, 0)).rejects.toThrow("Account changed");
  expect(count).toBe(1);
});
test("MAL writes correct episode and comments", async () => {
  const calls: any[] = [];
  intercept((u, o) => {
    calls.push([u, o.method]);
    if (o.method === "PUT") {
      const b = new URLSearchParams(o.body);
      expect(b.get("num_watched_episodes")).toBe("3");
      expect(b.get("comments")).toContain("shx:ep=4&sec=44");
    }
    return {};
  });
  await push({ ...session, service: "MAL" }, checkpoint(m, 4, 44, 100), 0);
  expect(calls[1][0]).toEndWith("/anime/54/my_list_status");
});
