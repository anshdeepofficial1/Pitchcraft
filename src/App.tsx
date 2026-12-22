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
import { Home, Search, Detail, Library } from "./Catalog";
import { Manga } from "./Manga";
import { More } from "./More";
import { Downloads, Player, type Movie } from "./Video";
import { Button, S } from "./ui";
import { init, read, useStore, autoSync, scope } from "./store";
import type { Entry } from "./model";
import { PlatformBlurView } from "../components/PlatformBlurView";
const tabs = ["Home", "Search", "Library", "Manga", "More"];
const icons = [
  "home",
  "search",
  "bookmarks",
  "book",
  "ellipsis-horizontal-circle",
] as const;
function Shell() {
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
  }, [tab, file, stack, downloads]);
  async function start() {
    try {
      if (read("lock", false) && !(await Local.authenticateAsync()).success)
        throw Error("Unlock AniDash");
      await init();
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
      <View style={S.pad}>
        {error ? (
          <>
            <Text style={S.text}>{error}</Text>
            <Button label="Retry" on={start} />
          </>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  const e = stack.at(-1);
  return (
    <View style={S.body}>
      {(e || file || downloads) && (
        <View style={{ position: "absolute", top: 8, left: 12, zIndex: 10 }}>
          <Button label="Back" icon="chevron-back" on={back} />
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
          <Home open={open} />
        ) : tab === 1 ? (
          <Search open={open} />
        ) : tab === 2 ? (
          <Library open={open} />
        ) : tab === 3 ? (
          <Manga />
        ) : (
          <More key={scope()} downloads={() => show(true)} />
        )}
      </View>
      {!file && (
        <PlatformBlurView
          style={{
            position: "absolute",
            bottom: 9,
            left: 12,
            right: 12,
            borderRadius: 34,
            flexDirection: "row",
            padding: 6,
            borderColor: "#ffffff25",
            borderWidth: 1,
          }}
        >
          {tabs.map((name, i) => {
            const active = i === tab && !e && !downloads;
            return (
              <Pressable
                key={name}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  select(i);
                  set([]);
                  show(false);
                }}
                style={{
                  alignItems: "center",
                  flex: 1,
                  gap: 3,
                  paddingVertical: 7,
                  backgroundColor: active ? "#ffffff15" : "transparent",
                  borderRadius: 27,
                }}
              >
                <Ionicons
                  name={icons[i]}
                  size={22}
                  color={active ? "#bc78ff" : "white"}
                />
                <Text
                  style={{
                    color: active ? "#d8aeff" : "white",
                    fontSize: 11,
                    fontWeight: "600",
                  }}
                >
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </PlatformBlurView>
      )}
    </View>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={S.body}>
        <StatusBar barStyle="light-content" />
        <Shell />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
