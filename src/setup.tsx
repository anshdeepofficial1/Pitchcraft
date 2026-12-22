import { useEffect, useRef, useState } from "react";
import {
  Animated,
  View,
  Text,
  Switch,
  ScrollView,
  Alert,
  Platform,
  AccessibilityInfo,
} from "react-native";
import * as Auth from "expo-local-authentication";
import * as N from "expo-notifications";
import { login, logout, read, write, sync, useStore } from "./store";
import { setAdult } from "./api";
import { device } from "./device";
import { Appearance, useTheme } from "./theme";
import { strategy } from "./background";
import { Button, Choice, S, warn } from "./ui";
export function Logo() {
  const a = useRef(new Animated.Value(0.7)).current;
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced) a.setValue(1);
      else
        Animated.spring(a, {
          toValue: 1,
          useNativeDriver: true,
          friction: 6,
        }).start();
    });
  }, []);
  return (
    <View
      style={{
        alignSelf: "center",
        borderRadius: 32,
        width: 112,
        height: 112,
        padding: 16,
        backgroundColor: "#ffffff10",
      }}
    >
      <Animated.Image
        source={require("../assets/icon.png")}
        resizeMode="contain"
        style={{ width: 80, height: 80, transform: [{ scale: a }], opacity: a }}
      />
    </View>
  );
}
export function protect() {
  device.privacy(read("screen", false), read("recent", false));
}
export function Toggle({
  name,
  label,
  initial = false,
  on,
}: {
  name: string;
  label: string;
  initial?: boolean;
  on?: (v: boolean) => unknown;
}) {
  const [value, set] = useState(() => read<boolean>(name, initial));
  const [busy, wait] = useState(false);
  const t = useTheme();
  async function change(v: boolean) {
    wait(true);
    try {
      if (
        name === "lock" &&
        !(
          await Auth.authenticateAsync({
            promptMessage: "Confirm app lock change",
          })
        ).success
      )
        throw Error("Device authentication required");
      await on?.(v);
      write(name, v);
      if (name === "recent" || name === "screen") protect();
      set(v);
    } catch (e) {
      warn(e);
    } finally {
      wait(false);
    }
  }
  return (
    <View style={S.row}>
      <Text style={[S.text, { flex: 1 }]}>{label}</Text>
      <Switch
        disabled={busy}
        trackColor={{ true: t.accent }}
        value={value}
        onValueChange={change}
      />
    </View>
  );
}
export function Options({
  name,
  title,
  items,
  initial,
  numeric = false,
}: {
  name: string;
  title: string;
  items: string[];
  initial: string;
  numeric?: boolean;
}) {
  const [v, set] = useState(() => String(read(name, initial)));
  return (
    <View style={{ gap: 8 }}>
      <Text style={S.text}>{title}</Text>
      <Choice
        options={items}
        value={v}
        set={(x) => {
          write(name, numeric ? Number(x) : x);
          set(x);
        }}
      />
    </View>
  );
}
export function Security() {
  return (
    <View style={S.panel}>
      <Toggle name="lock" label="Lock AniDash with device PIN or biometrics" />
      <Text style={S.muted}>
        Unlock on startup and after leaving the app. Picture-in-picture is
        disabled while locked.
      </Text>
      <Toggle name="recent" label="Hide preview in recent apps" />
      <Toggle name="screen" label="Block screenshots and screen recording" />
      {Number(Platform.Version) < 33 && (
        <Text style={S.muted}>
          On this Android version hiding recent previews also blocks
          screenshots.
        </Text>
      )}
    </View>
  );
}
export function Content() {
  return (
    <View style={S.panel}>
      <Toggle
        name="adult"
        label="Show adult content"
        on={(v) => {
          setAdult(v);
          void sync();
        }}
      />
      <Toggle name="rememberSource" label="Remember source for each anime" />
      <Text style={S.muted}>
        Choose a source from the title’s ••• menu. After a successful lookup the
        source is remembered for that title.
      </Text>
      <Toggle name="hero" initial label="Show Home carousel" />
      <Toggle name="continue" initial label="Continue watching and Next up" />
    </View>
  );
}
export function Tracking() {
  const { session, busy, message, cache } = useStore();
  const [mode, change] = useState(() =>
    read("defer", false) ? "Background" : "Real time",
  );
  return (
    <View style={S.panel}>
      <Text style={S.h}>{session?.name || "Local Sync"}</Text>
      <Text style={S.muted}>
        Each tracker has its own list. Local Sync keeps your progress on this
        device.
      </Text>
      <View style={S.wrap}>
        {(["AniList", "MAL", "Local"] as const).map((s) => (
          <Button
            key={s}
            label={
              s === "Local" ? "Local Sync" : s === "MAL" ? "MyAnimeList" : s
            }
            active={s === (session?.service || "Local")}
            disabled={busy || s === (session?.service || "Local")}
            on={() => (s === "Local" ? logout() : login(s))}
          />
        ))}
      </View>
      <Text style={S.h}>Sync strategy</Text>
      <Choice
        value={mode}
        options={["Real time", "Background"]}
        set={(x) => {
          strategy(x === "Background")
            .then(() => change(x))
            .catch(warn);
        }}
      />
      <Text style={S.muted}>
        {mode === "Real time"
          ? "Sync immediately on every change (recommended)."
          : "Queue edits and send when leaving the app or when Android runs a background task."}
      </Text>
      {session && (
        <>
          <Text style={S.text}>
            {Object.keys(cache.pending).length} pending ·{" "}
            {message || session.service}
          </Text>
          <Button
            disabled={busy}
            label={busy ? "Syncing…" : "Sync now"}
            on={() => sync()}
          />
        </>
      )}
    </View>
  );
}
export function PlaybackOptions() {
  return (
    <View style={S.panel}>
      <Options
        title="Default maximum resolution · 0 is Auto"
        name="quality"
        items={["0", "480", "720", "1080", "2160"]}
        initial="0"
        numeric
      />
      <Options
        title="Default speed"
        name="speed"
        items={["0.75", "1", "1.25", "1.5", "1.75", "2"]}
        initial="1"
        numeric
      />
      <Options
        title="Seek interval in seconds"
        name="seek"
        items={["5", "10", "15", "30", "60"]}
        initial="10"
        numeric
      />
      <Toggle label="Autoplay next episode" name="autonext" />
      <Toggle label="Picture-in-picture on leaving" name="pip" initial />
      <Toggle label="AniSkip intro and ending markers" name="aniskip" initial />
      <Toggle label="Automatically skip marked sections" name="autoSkip" />
    </View>
  );
}
export function Reminders() {
  return (
    <View style={S.panel}>
      <Toggle
        label="Airing reminders"
        name="reminders"
        initial
        on={async (v) => {
          if (v && !(await N.requestPermissionsAsync()).granted)
            throw Error("Notification permission required");
          if (!v)
            for (const x of await N.getAllScheduledNotificationsAsync())
              if (x.identifier.startsWith("air-"))
                await N.cancelScheduledNotificationAsync(x.identifier);
        }}
      />
      <Button
        label="Check notification access"
        on={async () => {
          const x = await N.requestPermissionsAsync();
          Alert.alert(
            x.granted ? "Notifications allowed" : "Notifications blocked",
          );
        }}
      />
    </View>
  );
}
export function Onboard({ done }: { done: () => void }) {
  const [page, step] = useState(0);
  const finish = () => {
    write("welcome-v2", true);
    done();
  };
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        key={page}
        contentContainerStyle={[S.pad, { paddingBottom: 24, paddingTop: 32 }]}
      >
        <Logo />
        <Text style={[S.head, { textAlign: "center" }]}>
          {
            [
              "Welcome to AniDash",
              "Make it yours",
              "Playback",
              "Tracking and sync",
              "Privacy and alerts",
            ][page]
          }
        </Text>
        {page === 0 ? (
          <>
            <Text style={[S.text, { textAlign: "center" }]}>
              Discover anime, follow voice actors and pick up where you left
              off. Start with the built-in sources or install trusted extensions
              later in Settings.
            </Text>
            <Button label="Use defaults" on={finish} />
          </>
        ) : page === 1 ? (
          <>
            <Appearance />
            <Content />
          </>
        ) : page === 2 ? (
          <>
            <Options
              name="audio"
              initial="Auto"
              title="Audio language"
              items={["Auto", "hi", "en", "ja", "ta", "te"]}
            />
            <Options
              name="sub"
              initial="Auto"
              title="Subtitles"
              items={["Auto", "Off", "hi", "en", "ja", "ta", "te"]}
            />
            <PlaybackOptions />
          </>
        ) : page === 3 ? (
          <Tracking />
        ) : (
          <>
            <Security />
            <Reminders />
          </>
        )}
      </ScrollView>
      <View style={[S.row, { padding: 16, justifyContent: "space-between" }]}>
        <Button
          label={page ? "Back" : "Skip"}
          on={() => (page ? step(page - 1) : finish())}
        />
        <Text style={S.muted}>{page + 1} / 5</Text>
        <Button
          active
          label={page === 4 ? "Finish" : "Continue"}
          on={() => (page === 4 ? finish() : step(page + 1))}
        />
      </View>
    </View>
  );
}
