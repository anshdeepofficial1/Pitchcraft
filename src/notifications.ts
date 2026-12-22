import { read, write } from "./store";
import * as N from "expo-notifications";
import { AppState } from "react-native";
const appId = process.env.EXPO_PUBLIC_ONESIGNAL_APP_ID;
export const hasPush = !!appId;
type Notice = {
  id: string;
  title: string;
  body: string;
  at: number;
  read: boolean;
  route?: string;
};
export const inbox = () => read<Notice[]>("inbox", []);
function receive(n: Notice) {
  write("inbox", [n, ...inbox().filter((x) => x.id !== n.id)].slice(0, 100));
}
export function enablePush() {
  if (appId)
    return (
      require("react-native-onesignal") as typeof import("react-native-onesignal")
    ).OneSignal.Notifications.requestPermission(true);
}
export function watch(
  userId: number | undefined,
  open: (route: string) => void,
) {
  const listener = N.addNotificationReceivedListener((n) =>
    receive({
      id: n.request.identifier,
      title: n.request.content.title || "AniDash",
      body: n.request.content.body || "",
      read: false,
      at: Date.now(),
    }),
  );
  const cleanup = [() => listener.remove()];
  if (appId) {
    const { OneSignal: o } =
      require("react-native-onesignal") as typeof import("react-native-onesignal");
    o.initialize(appId);
    if (userId) o.login("anilist:" + userId);
    else if (read("had-anilist", false)) o.logout();
    write("had-anilist", !!userId);
    function active() {
      const now = new Date().toISOString(),
        first = read("first-seen", now);
      write("first-seen", first);
      o.User.addTags({
        platform: "android",
        app_version: "5.0.0",
        build_number: "5000001",
        first_seen: first,
        last_seen: now,
        active_day: now.slice(0, 10),
      });
    }
    active();
    const state = AppState.addEventListener("change", (s) => {
      if (s === "active") active();
    });
    function capture({ notification: n }: any) {
      const route = String(n.additionalData?.route || "");
      receive({
        id: n.notificationId,
        title: n.title || "AniDash",
        body: n.body || "",
        at: Date.now(),
        read: false,
        route,
      });
      return route;
    }
    function click(e: any) {
      open(capture(e));
    }
    o.Notifications.addEventListener("click", click);
    o.Notifications.addEventListener("foregroundWillDisplay", capture);
    cleanup.push(() => {
      state.remove();
      o.Notifications.removeEventListener("click", click);
      o.Notifications.removeEventListener("foregroundWillDisplay", capture);
    });
  }
  return () => cleanup.forEach((f) => f());
}
