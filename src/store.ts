import { File, Paths } from "expo-file-system";
import * as Secure from "expo-secure-store";
import * as Browser from "expo-web-browser";
import { randomUUID } from "expo-crypto";
import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import * as api from "./api";
import {
  reconcile,
  type List,
  type Mark,
  type Tracker,
  type Entry,
} from "./model";
export function read<T>(name: string, defaultValue: T): T {
  const file = new File(Paths.document, name + ".json");
  if (!file.exists) return defaultValue;
  return JSON.parse(file.textSync());
}
export function write(name: string, data: unknown) {
  const f = new File(Paths.document, name + ".json"),
    tmp = new File(Paths.document, name + ".tmp");
  tmp.writeSync(JSON.stringify(data));
  tmp.moveSync(f, { overwrite: true });
}
type Cache = { list: List; pending: List; bases: Record<string, number> };
const empty = (): Cache => ({ list: {}, pending: {}, bases: {} });
const listeners = new Set<() => void>();
const sessionKey = "ad.account.v1";
let snap = {
  session: null as api.Session | null,
  cache: empty(),
  busy: false,
  message: "",
  ready: false,
};
function publish(p: Partial<typeof snap>) {
  snap = { ...snap, ...p };
  listeners.forEach((fn) => fn());
}
export const useStore = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => snap,
  );
export const scope = () =>
  snap.session ? snap.session.service + "-" + snap.session.id : "guest";
function commit(cache: Cache) {
  write(scope(), cache);
  publish({ cache });
}
let generation = 0;
async function switchTo(session: api.Session | null) {
  generation++;
  const key = session ? session.service + "-" + session.id : "guest";
  const cache = read(key, empty());
  if (session) await Secure.setItemAsync(sessionKey, JSON.stringify(session));
  else await Secure.deleteItemAsync(sessionKey);
  publish({ session, cache, message: "", busy: false, ready: true });
  if (session) void sync();
}
export async function init() {
  const s = await Secure.getItemAsync(sessionKey);
  await switchTo(s ? JSON.parse(s) : null);
}
export const logout = () => switchTo(null);
export async function login(service: Tracker) {
  const ani = service === "AniList",
    state = randomUUID(),
    verifier =
      randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
  const callback = ani ? "shonenx://callback" : "anidash://mal-auth";
  const url = ani
    ? "https://anilist.co/api/v2/oauth/authorize?" +
      new URLSearchParams({
        client_id: api.aniId,
        response_type: "token",
        state,
      })
    : "https://myanimelist.net/v1/oauth2/authorize?" +
      new URLSearchParams({
        client_id: api.malId,
        response_type: "code",
        state,
        code_challenge: verifier,
        code_challenge_method: "plain",
        redirect_uri: callback,
      });
  const result = await Browser.openAuthSessionAsync(url, callback);
  if (result.type !== "success") return;
  const u = new URL(result.url),
    p = new URLSearchParams(
      [u.search.slice(1), u.hash.slice(1)].filter(Boolean).join("&"),
    );
  if (u.protocol + "//" + u.hostname !== callback || state !== p.get("state"))
    throw Error("Unexpected sign-in callback");
  if (!p.get(ani ? "access_token" : "code"))
    throw Error("Account access was declined");
  const credentials = ani
    ? {
        token: p.get("access_token")!,
        expires: Date.now() + Number(p.get("expires_in") || 31536000) * 1000,
      }
    : await api.tokenExchange({
        code: p.get("code")!,
        code_verifier: verifier,
        grant_type: "authorization_code",
        redirect_uri: callback,
      });
  const user = await api.identify(service, credentials.token);
  await switchTo({ service, ...credentials, ...user });
}
export function find(list: List, e: Entry) {
  return (
    list[e.id] ||
    Object.values(list).find((m) => m.media.mal && m.media.mal === e.mal)
  );
}
export function save(m: Mark) {
  const { session, cache } = snap,
    old = find(cache.list, m.media);
  const key = old?.media.id ?? m.media.id;
  const media = old?.media.id > 0 && m.media.id < 0 ? old.media : m.media;
  const value = {
    ...m,
    media: { ...media, related: undefined, cast: undefined },
    updated: Date.now(),
  };
  const id = value.media.id;
  const { list, pending, bases } = structured(cache);
  if (key !== id) {
    delete list[key];
    delete pending[key];
  }
  list[id] = value;
  if (session) {
    bases[id] = bases[key] ?? old?.updated ?? 0;
    pending[id] = value;
  }
  commit({ list, pending, bases });
  if (session) void sync(false);
}
function structured(c: Cache) {
  return {
    list: { ...c.list },
    pending: { ...c.pending },
    bases: { ...c.bases },
  };
}
export function discard(id: number) {
  const c = structured(snap.cache);
  delete c.pending[id];
  delete c.bases[id];
  delete c.list[id];
  commit(c);
  void sync();
}
export async function sync(pull = true) {
  let s = snap.session;
  if (!s || snap.busy) return;
  const g = generation;
  publish({ busy: true, message: "" });
  try {
    if (s.service === "MAL" && s.refresh && s.expires < Date.now() + 60000) {
      const t = await api.tokenExchange({
        grant_type: "refresh_token",
        refresh_token: s.refresh,
      });
      if (g !== generation) return;
      s = { ...s, ...t, refresh: t.refresh || s.refresh };
      await Secure.setItemAsync(sessionKey, JSON.stringify(s));
      if (g !== generation) return;
      publish({ session: s });
    }
    let error = "";
    for (const [k, m] of Object.entries(snap.cache.pending)) {
      if (g !== generation) return;
      try {
        const updated = await api.push(s, m, snap.cache.bases[k] || 0);
        if (g !== generation) return;
        const c = structured(snap.cache);
        if (c.pending[k] === m) {
          c.list[k] = updated;
          delete c.pending[k];
          delete c.bases[k];
        } else if (c.pending[k]) c.bases[k] = updated.updated;
        commit(c);
      } catch (e) {
        error = String(e);
      }
    }
    if (pull) {
      const remote = await api.library(s);
      if (g !== generation) return;
      const c = snap.cache;
      commit({ ...c, list: reconcile(c.list, remote, c.pending) });
    }
    if (g === generation) publish({ message: error });
  } catch (e) {
    if (g === generation) publish({ message: String(e) });
  } finally {
    if (g === generation) publish({ busy: false });
  }
}
export function autoSync() {
  const retry = () => {
    if (
      AppState.currentState === "active" &&
      Object.keys(snap.cache.pending).length &&
      !snap.message.includes("conflict")
    )
      void sync(false);
  };
  const t = setInterval(retry, 60000);
  const a = AppState.addEventListener("change", (s) => {
    if (s === "active") retry();
  });
  return () => {
    clearInterval(t);
    a.remove();
  };
}
export async function admin(
  pin: string,
  body?: { title: string; message: string },
) {
  const s = snap.session;
  if (s?.service !== "AniList" || !pin)
    throw Error("AniList owner login and PIN required");
  const req = (path: string) =>
    api.request(api.backend + "/" + path, {
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + s.token,
        "X-Admin-Pin": pin,
      },
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    });
  if (body) return req("admin-message");
  const stats = await req("admin-stats");
  const feedback = await req("feedback");
  return { stats, reports: feedback.reports };
}
