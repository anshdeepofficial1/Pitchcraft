import { useEffect, useRef, useState } from "react";
import { View, Text, AppState, Alert, ScrollView } from "react-native";
import { VideoView, useVideoPlayer } from "expo-video";
import * as Picker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import { randomUUID } from "expo-crypto";
import { read, write, scope, find, save, useStore } from "./store";
import { checkpoint, resume, type Entry, type Mark } from "./model";
import { Button, S, Field, Cover } from "./ui";
export type Movie = { media: Entry; ep: number; uri: string };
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
export function Player({ v }: { v: Movie }) {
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
  const player = useVideoPlayer(v.uri, (p) => {
    p.timeUpdateEventInterval = 1;
  });
  useEffect(() => {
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
      }
    });
    const c = player.addListener("playingChange", (x) => {
      if (!x.isPlaying) persist();
    });
    const d = player.addListener("playToEnd", () => {
      ended = true;
      position = duration = player.duration;
      persist();
    });
    const e = AppState.addEventListener("change", (s) => {
      if (s !== "active") persist();
    });
    if (player.status === "readyToPlay") start();
    return () => {
      [a, b, c, d, e, at, st].forEach((x) => x.remove());
      persist();
    };
  }, [player, v]);
  return (
    <View style={S.pad}>
      <Text style={S.h}>
        {v.media.title} • Episode {v.ep}
      </Text>
      <VideoView
        player={player}
        nativeControls
        style={{ width: "100%", aspectRatio: 16 / 9 }}
      />
      <Text style={S.text}>{error}</Text>
    </View>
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
          <Cover uri={f.media.cover} />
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
