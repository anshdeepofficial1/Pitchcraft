import { expect, test } from "bun:test";
import { seasonArt } from "../src/art";
import { resolve } from "../src/sources";
const e = { id: 21, title: "One Piece" };
test("season artwork skips special seasons and preserves episode offsets", () => {
  const html = [0, 1, 2]
    .map(
      (n) =>
        '<a href="/tv/37854/season/' +
        n +
        '"><div><img src="https://media.themoviedb.org/t/p/w130_and_h195_face/poster' +
        n +
        '.jpg" alt="Season ' +
        n +
        '"></div> • 12 Episodes',
    )
    .join("");
  const rows = seasonArt(html);
  expect(rows.length).toBe(2);
  expect(rows[1].first).toBe(13);
  expect(rows[1].image).toEndWith("poster2.jpg");
});
test("automatic routing tries the two additional built-in providers", async () => {
  const calls: string[] = [];
  const result = await resolve(
    { ...e, cover: "" },
    1,
    "ja",
    undefined,
    async (u) => {
      calls.push(u);
      if (u.includes("/anikoto?"))
        return {
          sources: [{ url: "https://example.org/video.mp4", isDub: false }],
        };
      throw Error("unavailable");
    },
  );
  expect(calls.some((u) => u.includes("/hianime?"))).toBe(true);
  expect(result).toEndWith("video.mp4");
});
