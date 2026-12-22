import { CardArt } from "./posters";
import { route, remember as rememberSource } from "./sourceChoice";
import { engines, uid, sourceVideo } from "./runtime";
import { device } from "./device";
import { resolve, type Addon } from "./sources";
import { request } from "./api";
import { useEffect, useRef, useState } from "react";
import { View, Text, AppState, Alert, ScrollView } from "react-native";
import { VideoView, useVideoPlayer } from "expo-video";
import * as Picker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import { randomUUID } from "expo-crypto";
import { read, write, scope, find, save, useStore } from "./store";
import { checkpoint, resume, type Entry, type Mark } from "./model";
import { Button, S, Field, Cover } from "./ui";
export type Movie = {
  media: Entry;
  ep: number;
  headers?: Record<string, string>;
  uri: string;
};
const key = () => scope() + "-files";
export function filesFor(e?: Entry) {
  return read<Movie[]>(key(), []).filter(
    (x) => !e || x.media.id === e.id || (e.mal && x.media.mal === e.mal),
  );
}
function remember(media: Entry, ep: number, file: File) {
  const v = { media, ep, uri: file.uri };
  write(key(), [v, ...filesFor()]);
  return v;
}
export async function pickVideo(e: Entry, ep: number) {
  const r = await Picker.getDocumentAsync({
    type: "video/*",
    copyToCacheDirectory: true,
  });
  if (r.canceled) return;
  const f = new File(r.assets[0].uri);
  f.moveSync(new File(Paths.document, randomUUID() + f.extension));
  return remember(e, ep, f);
}
export async function episodeVideo(media: Entry, ep: number) {
  const offline = filesFor(media).find(
    (v) => v.ep === ep && new File(v.uri).exists,
  );
  if (offline) return offline;
  const owner = scope(),
    key = owner + "-repos";
  const pick = route(media);
  const custom = pick.engine
    ? engines().find((s) => uid(s) === pick.engine)
    : undefined;
  if (pick.engine && !custom)
    throw Error(
      "Remembered extension unavailable. Choose a different source in title options.",
    );
  if (custom) {
    const stream = await sourceVideo(
      custom,
      media,
      ep,
      read<string>("audio", "Auto"),
    );
    if (scope() !== owner) throw Error("Profile changed");
    rememberSource(media, pick);
    return stream;
  }
  const active = pick.addon,
    addon = read<Addon[]>(key + "-streams", []).find((a) => a.url === active);
  if (active && !addon) throw Error("Select a valid extension");
  const uri = await resolve(media, ep, read<string>("audio", "Auto"), addon);
  if (scope() !== owner) throw Error("Account changed");
  rememberSource(media, pick);
  return { media, ep, uri };
}
export function Player({ v, play }: { v: Movie; play: (x: Movie) => void }) {
  const [rate, change] = useState(() => read<number>("speed", 1)),
    [fit, resize] = useState<"contain" | "cover" | "fill">("contain"),
    [height, limit] = useState(() => read<number>("quality", 0)),
    [tracks, refresh] = useState(0),
    [skip, jump] = useState<any>();
  const [auto, toggleAuto] = useState(() => read<boolean>("autonext", false));
  const step = read<number>("seek", 10);
  const enabled = useRef(auto);
  const [light, setLight] = useState(-1),
    [volume, setVolume] = useState(1);
  useEffect(
    () => () => {
      try {
        device.brightness(-1);
      } catch {}
    },
    [],
  );
  const segments = useRef<any[]>([]);
  useEffect(() => {
    let alive = true;
    if (v.media.mal && read("aniskip", true))
      request(
        "https://api.aniskip.com/v2/skip-times/" +
          v.media.mal +
          "/" +
          v.ep +
          "?types[]=op&types[]=ed&episodeLength=0",
      )
        .then((d) => {
          if (alive && Array.isArray(d.results)) segments.current = d.results;
        })
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [v]);
  async function move(n: number) {
    const next = await episodeVideo(v.media, n);
    if (profile.current === scope() && mounted.current) play(next);
  }
  const mounted = useRef(true);

  const { cache } = useStore();
  const current = useRef<Mark>(
    find(cache.list, v.media) || {
      media: v.media,
      status: "CURRENT",
      count: 0,
      notes: "",
      score: 0,
      updated: 0,
    },
  );
  const profile = useRef(scope()),
    [error, set] = useState("");
  const player = useVideoPlayer({ uri: v.uri, headers: v.headers }, (p) => {
    p.timeUpdateEventInterval = 1;
    p.playbackRate = rate;
    if (height)
      p.maxResolution = { width: Math.ceil((height * 16) / 9), height };
  });
  useEffect(() => {
    mounted.current = true;
    let position = 0,
      duration = 0,
      started = false,
      last = -1,
      ended = false;
    const start = () => {
      if (started) return;
      started = true;
      const r = resume(current.current);
      if (r.ep === v.ep && r.sec) player.currentTime = r.sec;
      player.play();
      refresh((i) => i + 1);
      selectAudio();
      selectSub();
    };
    function persist() {
      if (
        position <= 0 ||
        last === position ||
        profile.current !== scope() ||
        duration <= 0
      )
        return;
      last = position;
      current.current = checkpoint(current.current, v.ep, position, duration);
      save(current.current);
    }
    const audio = read<string>("audio", "Auto"),
      sub = read<string>("sub", "Auto");
    function match(code: string, language: string) {
      const iso = language?.toLowerCase().split("-")[0];
      const aliases: Record<string, string> = {
        hin: "hi",
        eng: "en",
        jpn: "ja",
        tam: "ta",
        tel: "te",
        spa: "es",
        fra: "fr",
      };
      return (aliases[iso] || iso) === code;
    }
    function selectAudio() {
      refresh((i) => i + 1);
      if (audio === "Auto") return;
      const available = player.availableAudioTracks;
      const choice = available.find((t) => match(audio, t.language));
      if (choice) {
        player.audioTrack = choice;
        set("");
      } else if (available.length) {
        player.pause();
        set(
          "Requested " +
            audio +
            " track unavailable. Select a track in the player to continue.",
        );
      }
    }
    function selectSub() {
      refresh((i) => i + 1);
      if (sub === "Off") player.subtitleTrack = null;
      else if (sub !== "Auto")
        player.subtitleTrack =
          player.availableSubtitleTracks.find((t) => match(sub, t.language)) ||
          null;
    }
    const at = player.addListener("availableAudioTracksChange", selectAudio),
      st = player.addListener("availableSubtitleTracksChange", selectSub);
    const a = player.addListener("statusChange", (x) => {
      if (x.error) set(x.error.message);
      if (x.status === "readyToPlay") start();
    });
    const b = player.addListener("timeUpdate", (t) => {
      if (!ended) {
        position = Math.floor(t.currentTime);
        duration = player.duration;
        const section = segments.current.find(
          (s) =>
            s?.interval?.startTime <= position && position < s.interval.endTime,
        );
        if (section && read("autoSkip", false)) {
          player.currentTime = section.interval.endTime;
          jump(undefined);
        } else jump(section);
      }
    });
    const c = player.addListener("playingChange", (x) => {
      if (!x.isPlaying) persist();
    });
    const d = player.addListener("playToEnd", () => {
      ended = true;
      position = duration = player.duration;
      persist();
      if (enabled.current && (!v.media.total || v.ep < v.media.total))
        move(v.ep + 1).catch((e) => set(String(e)));
    });
    const e = AppState.addEventListener("change", (s) => {
      if (s !== "active") persist();
    });
    if (player.status === "readyToPlay") start();
    return () => {
      mounted.current = false;
      [a, b, c, d, e, at, st].forEach((x) => x.remove());
      persist();
    };
  }, [player, v]);
  return (
    <ScrollView contentContainerStyle={S.pad}>
      <Text style={S.h}>
        {v.media.title} • Episode {v.ep}
      </Text>
      <VideoView
        player={player}
        nativeControls
        allowsPictureInPicture={!read("lock", false)}
        startsPictureInPictureAutomatically={
          read("pip", true) && !read("lock", false)
        }
        contentFit={fit}
        style={{ width: "100%", aspectRatio: 16 / 9 }}
      />
      {error ? <Text style={S.text}>{error}</Text> : null}
      <View style={S.wrap}>
        {skip && (
          <Button
            active
            label={skip.skipType === "op" ? "Skip intro" : "Skip ending"}
            on={() => {
              player.currentTime = skip.interval.endTime;
            }}
          />
        )}
        <Button
          label="Previous"
          disabled={v.ep <= 1}
          on={() => move(v.ep - 1)}
        />
        <Button label={"−" + step + "s"} on={() => player.seekBy(-step)} />
        <Button label={"+" + step + "s"} on={() => player.seekBy(step)} />
        <Button
          label="Next"
          disabled={!!v.media.total && v.ep >= v.media.total}
          on={() => move(v.ep + 1)}
        />
        <Button
          label="Autoplay"
          active={auto}
          on={() => {
            enabled.current = !auto;
            write("autonext", !auto);
            toggleAuto(!auto);
          }}
        />
        <Button
          label={fit}
          on={() =>
            resize(
              fit === "contain"
                ? "cover"
                : fit === "cover"
                  ? "fill"
                  : "contain",
            )
          }
        />
      </View>
      <Text style={S.h}>Brightness</Text>
      <View style={S.wrap}>
        {[-1, 0.1, 0.25, 0.5, 0.75, 1].map((n) => (
          <Button
            key={n}
            label={n < 0 ? "System" : n * 100 + "%"}
            active={light === n}
            on={() => {
              device.brightness(n);
              setLight(n);
            }}
          />
        ))}
      </View>
      <Text style={S.h}>Volume</Text>
      <View style={S.wrap}>
        {[0, 0.25, 0.5, 0.75, 1].map((n) => (
          <Button
            key={n}
            label={n * 100 + "%"}
            active={volume === n}
            on={() => {
              player.volume = n;
              setVolume(n);
            }}
          />
        ))}
      </View>
      <Text style={S.h}>Playback speed</Text>
      <View style={S.wrap}>
        {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((n) => (
          <Button
            key={n}
            label={n + "×"}
            active={rate === n}
            on={() => {
              player.playbackRate = n;
              write("speed", n);
              change(n);
            }}
          />
        ))}
      </View>
      <Text style={S.h}>Maximum resolution</Text>
      <View style={S.wrap}>
        {[0, 480, 720, 1080, 2160].map((n) => (
          <Button
            key={n}
            label={n ? n + "p" : "Auto"}
            active={height === n}
            on={() => {
              player.maxResolution = n
                ? { width: Math.ceil((n * 16) / 9), height: n }
                : null;
              limit(n);
            }}
          />
        ))}
      </View>
      <Text style={S.h}>Audio</Text>
      <View style={S.wrap}>
        {player.availableAudioTracks.map((t, i) => (
          <Button
            key={i}
            label={t.label || t.language || String(i + 1)}
            on={() => {
              player.audioTrack = t;
              set("");
              player.play();
            }}
          />
        ))}
      </View>
      <Text style={S.h}>Subtitles</Text>
      <View style={S.wrap}>
        <Button
          label="Off"
          on={() => {
            player.subtitleTrack = null;
          }}
        />
        {player.availableSubtitleTracks.map((t, i) => (
          <Button
            key={i}
            label={t.label || t.language || String(i + 1)}
            on={() => {
              player.subtitleTrack = t;
            }}
          />
        ))}
      </View>
    </ScrollView>
  );
}
export function Downloads({ play }: { play: (v: Movie) => void }) {
  const [files, refresh] = useState(filesFor()),
    [message, set] = useState("");
  return (
    <ScrollView contentContainerStyle={S.pad}>
      <Text style={S.head}>Downloads</Text>
      <Text style={S.muted}>
        Open a title and choose an episode to import a video or save a direct
        MP4.
      </Text>
      <Text style={S.text}>{message}</Text>
      {files.map((f) => (
        <View style={S.row} key={f.uri}>
          <CardArt entry={f.media} style={{width:55,height:83,borderRadius:7}} />
          <View style={{ flex: 1 }}>
            <Text style={S.text}>{f.media.title}</Text>
            <Text style={S.muted}>Episode {f.ep}</Text>
          </View>
          <Button
            label="Play"
            on={() => {
              if (!new File(f.uri).exists) {
                set("Missing file");
                return;
              }
              play(f);
            }}
          />
          <Button
            label="Delete"
            on={() =>
              Alert.alert("Delete saved video?", f.media.title, [
                { text: "Cancel" },
                {
                  text: "Delete",
                  onPress: () => {
                    const file = new File(f.uri);
                    if (file.exists) file.delete();
                    write(
                      key(),
                      files.filter((x) => x.uri !== f.uri),
                    );
                    refresh(filesFor());
                  },
                },
              ])
            }
          />
        </View>
      ))}
    </ScrollView>
  );
}
export function VideoLink({
  media,
  ep,
  play,
}: {
  media: Entry;
  ep: number;
  play: (v: Movie) => void;
}) {
  const [link, set] = useState(""),
    [busy, toggle] = useState(false);
  function url() {
    if (!/^https:\/\//i.test(link.trim()))
      throw Error("Enter an HTTPS video URL");
    return link.trim();
  }
  function signature(f: File) {
    const h = f.open();
    try {
      return String.fromCharCode(...h.readBytesSync(8).slice(4));
    } finally {
      h.close();
    }
  }
  async function download() {
    const src = url(),
      owner = scope();
    if (/\.m3u8/i.test(src))
      throw Error("Only direct MP4 downloads are supported");
    toggle(true);
    const f = new File(Paths.document, randomUUID() + ".mp4");
    try {
      await File.downloadFileAsync(src, f);
      if (scope() !== owner || !f.size || signature(f) !== "ftyp")
        throw Error("Invalid MP4 or profile changed");
      remember(media, ep, f);
      Alert.alert("Saved in Downloads");
      set("");
    } catch (err) {
      if (f.exists) f.delete();
      throw err;
    } finally {
      toggle(false);
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <Field
        value={link}
        set={set}
        placeholder="Your direct video URL (HTTPS)"
      />
      <View style={S.wrap}>
        <Button label="Play URL" on={() => play({ media, ep, uri: url() })} />
        <Button
          label={busy ? "Downloading…" : "Save MP4"}
          disabled={busy}
          on={download}
        />
      </View>
    </View>
  );
}
