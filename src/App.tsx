import { AppState } from "react-native";
import { Onboard, Logo, protect } from "./setup";
import { setAdult } from "./api";
import { useTheme } from "./theme";
import { Image } from "expo-image";
import { watch } from "./notifications";
import { useEffect, useState } from "react";
import {
  Text,
  View,
  StatusBar,
  Pressable,
  BackHandler,
  Linking,
  ActivityIndicator,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Local from "expo-local-authentication";
import * as N from "expo-notifications";
import { Home, Search, Detail, Library, Favorites } from "./Catalog";
import { Manga } from "./Manga";
import { More } from "./More";
import { Downloads, Player, type Movie } from "./Video";
import { Button, S, Round } from "./ui";
import { init, read, useStore, autoSync, scope } from "./store";
import type { Entry } from "./model";
import { PlatformBlurView } from "../components/PlatformBlurView";
const tabs = [
  ["Home", "home", 0],
  ["Favorites", "heart", 5],
  ["Library", "albums", 2],
] as const;
function Shell() {
  const theme = useTheme();
  const [welcome, showWelcome] = useState(() => !read("welcome-v2", false));
  const [locked, lock] = useState(false);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "background" && read("lock", false)) lock(true);
      if (state === "active") protect();
    });
    return () => listener.remove();
  }, []);
  const [tab, select] = useState(0),
    [stack, set] = useState<Entry[]>([]),
    [file, play] = useState<Movie>(),
    [downloads, show] = useState(false);
  const { ready, session } = useStore(),
    [error, fail] = useState("");
  useEffect(() => {
    if (ready)
      return watch(
        session?.service === "AniList" ? session.id : undefined,
        (route) => {
          const id = route.match(/^\/(?:anime|details)\/(\d+)/)?.[1];
          if (id) open({ id: Number(id), title: "Anime", cover: "" });
          else {
            set([]);
            show(false);
            select(0);
          }
        },
      );
  }, [ready, session?.id, session?.service]);
  function open(e: Entry) {
    set((p) => [...p, e]);
    show(false);
  }
  function back() {
    if (locked || welcome) return false;
    if (file) play(undefined);
    else if (stack.length) set((p) => p.slice(0, -1));
    else if (downloads) show(false);
    else if (tab !== 0) select(0);
    else return false;
    return true;
  }
  useEffect(() => {
    const b = BackHandler.addEventListener("hardwareBackPress", back);
    return () => b.remove();
  }, [tab, file, stack, downloads, locked, welcome]);
  async function start() {
    try {
      protect();
      setAdult(read("adult", false));
      if (read("lock", false) && !(await Local.authenticateAsync()).success)
        throw Error("Unlock AniDash");
      await init();
      lock(false);
    } catch (e) {
      fail(String(e));
    }
  }
  useEffect(() => {
    void start();
    return autoSync();
  }, []);
  useEffect(() => {
    if (!ready) return;
    function go(id: number) {
      if (Number.isSafeInteger(id) && id > 0)
        open({ id, title: "Anime", cover: "" });
    }
    function route(url: string) {
      const found = /^anidash:\/\/(?:anime|details)\/(\d+)/.exec(url);
      if (found) go(Number(found[1]));
    }
    void Linking.getInitialURL().then((url) => {
      if (url) route(url);
    });
    const a = Linking.addEventListener("url", (e) => route(e.url));
    const b = N.addNotificationResponseReceivedListener((e) =>
      go(Number(e.notification.request.content.data?.anime)),
    );
    const last = N.getLastNotificationResponse();
    if (last) {
      go(Number(last.notification.request.content.data?.anime));
      N.clearLastNotificationResponse();
    }
    return () => {
      a.remove();
      b.remove();
    };
  }, [ready]);
  if (!ready)
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 20 }}>
        {error ? (
          <>
            <Text style={S.text}>{error}</Text>
            <Button label="Retry" on={start} />
          </>
        ) : (
          <View style={{ alignItems: "center", gap: 16 }}>
            <Logo />
            <Text style={S.head}>AniDash</Text>
            <ActivityIndicator color={theme.accent} />
          </View>
        )}
      </View>
    );
  if (locked)
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 20, gap: 20 }}>
        <Logo />
        <Button
          label="Unlock AniDash"
          on={async () => {
            if ((await Local.authenticateAsync()).success) lock(false);
          }}
        />
      </View>
    );
  if (welcome) return <Onboard done={() => showWelcome(false)} />;
  const e = stack.at(-1);
  return (
    <View style={[S.body, { backgroundColor: theme.background }]}>
      {(e || file || downloads) && (
        <View style={{ position: "absolute", top: 8, left: 12, zIndex: 10 }}>
          <Round icon="chevron-back" label="Back" on={back} />
        </View>
      )}
      <View style={{ flex: 1, paddingTop: file || downloads ? 54 : 0 }}>
        {file ? (
          <Player key={file.uri + ":" + file.ep} v={file} play={play} />
        ) : e ? (
          <Detail key={e.id} open={open} item={e} play={play} />
        ) : downloads ? (
          <Downloads play={play} />
        ) : tab === 0 ? (
          <Home
            open={open}
            settings={() => select(4)}
            downloads={() => show(true)}
            manga={() => select(3)}
          />
        ) : tab === 1 ? (
          <Search open={open} close={back} />
        ) : tab === 2 ? (
          <Library
            open={open}
            manga={() => select(3)}
            downloads={() => show(true)}
            settings={() => select(4)}
          />
        ) : tab === 5 ? (
          <Favorites open={open} />
        ) : tab === 3 ? (
          <Manga />
        ) : (
          <More key={scope()} downloads={() => show(true)} />
        )}
      </View>
      {!file && (tab !== 1 || e || downloads) && (
        <View
          style={{
            position: "absolute",
            bottom: 10,
            left: 20,
            right: 20,
            flexDirection: "row",
            alignItems: "center",
            gap: 9,
          }}
        >
          <PlatformBlurView
            style={{
              flex: 1,
              flexDirection: "row",
              borderRadius: 40,
              padding: 4,
              borderWidth: 1,
              borderColor: "#ffffff24",
              backgroundColor: "#28282bee",
            }}
          >
            {tabs.map(([name, icon, i]) => (
              <Pressable
                key={name}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === i }}
                onPress={() => {
                  select(i);
                  set([]);
                  show(false);
                }}
                style={{
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2,
                  height: 53,
                  borderRadius: 32,
                  backgroundColor: tab === i ? "#101013" : "transparent",
                }}
              >
                <Ionicons
                  name={icon}
                  size={24}
                  color={tab === i ? theme.accent : "white"}
                />
                <Text
                  style={{
                    fontWeight: "600",
                    color: tab === i ? theme.accent : "white",
                    fontSize: 11,
                  }}
                >
                  {name}
                </Text>
              </Pressable>
            ))}
          </PlatformBlurView>
          <Round
            icon="search"
            label="Search"
            size={62}
            on={() => {
              select(1);
              show(false);
              set([]);
            }}
          />
        </View>
      )}
    </View>
  );
}
export default function App() {
  const theme = useTheme();
  return (
    <SafeAreaProvider>
      <SafeAreaView style={[S.body, { backgroundColor: theme.background }]}>
        <StatusBar barStyle="light-content" />
        <Shell />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
