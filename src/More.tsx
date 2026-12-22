import { Receive } from "./receive";
import {
  Security,
  Content,
  Tracking,
  PlaybackOptions,
  Reminders,
  Logo,
} from "./setup";
import * as Secure from "expo-secure-store";
import { BackHandler } from "react-native";
import { useEffect } from "react";
import { resume, note } from "./model";
import { Appearance } from "./theme";
import { Bar, Round } from "./ui";
import { Pressable as Row } from "react-native";
import { Extensions } from "./Extensions";
import { hasPush, enablePush, inbox } from "./notifications";
import { useState } from "react";
import { View, Text, Alert, Linking, ScrollView } from "react-native";
import { Image } from "expo-image";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";
import * as Picker from "expo-document-picker";
import * as Local from "expo-local-authentication";
import { Button, Field, S, Wait, Choice, useLoad, warn } from "./ui";
import {
  admin,
  login,
  logout,
  useStore,
  scope,
  write,
  read,
  save,
} from "./store";
import { backend, request, type Session } from "./api";
import { statuses, type Mark } from "./model";
function News() {
  const r = useLoad(() => request(backend + "/news"), "news");
  return !r.data ? (
    <Wait state={r} />
  ) : (
    r.data.items.map((article: any) => (
      <View style={S.panel} key={article.url}>
        {article.imageUrl && (
          <Image
            source={article.imageUrl}
            style={{ aspectRatio: 1.9, borderRadius: 12 }}
          />
        )}
        <Text style={S.h}>{article.title}</Text>
        <Text style={S.muted}>{article.excerpt}</Text>
        <Button
          label="Read story"
          on={() => {
            if (/^https:\/\//.test(article.url))
              return Linking.openURL(article.url);
          }}
        />
      </View>
    ))
  );
}
function Admin() {
  const [pin, set] = useState(""),
    [data, show] = useState<any>(),
    [title, t] = useState(""),
    [message, m] = useState("");
  return (
    <View style={S.panel}>
      <Text style={S.h}>Developer</Text>
      <Field
        value={pin}
        set={(v) => {
          set(v);
          show(undefined);
        }}
        secret
        placeholder="Developer PIN"
      />
      <Button
        label="Verify owner"
        on={async () => {
          const a = await admin(pin);
          const issues = await request(
            "https://api.github.com/repos/anshdeepofficial1/AniDash/issues?state=open&per_page=50",
          ).catch(() => []);
          show({ ...a, issues });
        }}
      />
      {data && (
        <>
          <Text style={S.h}>Installations</Text>
          {Object.entries(data.stats).map(([k, v]) => (
            <Text key={k} style={S.text}>
              {k} • {String(v)}
            </Text>
          ))}
          <Text style={S.h}>Feedback</Text>
          {data.reports.map((r: any, i: number) => (
            <Text key={i} style={S.text}>
              {r.title} — {r.description}
            </Text>
          ))}
          <Text style={S.h}>GitHub issues</Text>
          {data.issues
            .filter((i: any) => !i.pull_request)
            .map((i: any) => (
              <Button
                key={i.id}
                label={i.title}
                on={() => Linking.openURL(i.html_url)}
              />
            ))}
          <Field value={title} set={t} placeholder="Announcement title" />
          <Field value={message} set={m} placeholder="Message" />
          <Button
            label="Review broadcast"
            disabled={!title || !message}
            on={() =>
              Alert.alert("Send to subscribers?", title + "\n" + message, [
                { text: "Cancel" },
                {
                  text: "Send",
                  onPress: () =>
                    admin(pin, { title, message })
                      .then(() => {
                        t("");
                        m("");
                        Alert.alert("Sent");
                      })
                      .catch(warn),
                },
              ])
            }
          />
        </>
      )}
    </View>
  );
}
function Pair({ session: s }: { session: Session }) {
  const [code, set] = useState("");
  const base = "https://anidashgo.vercel.app/api/device-pair/";
  const key = "paired." + s.service + "." + s.id;
  const [devices, list] = useState<any[]>([]);
  const accounts = {
    [s.service === "MAL" ? "myanimelist" : "anilist"]: {
      accessToken: s.token,
      userId: s.id,
      username: s.name,
    },
  };
  const client = {
    platform: "android",
    appVersion: "5.0.0",
    buildNumber: "5000001",
  };
  async function management() {
    const old = await Secure.getItemAsync(key);
    if (old) return old;
    const data = await request(base + "management", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accounts, client }),
    });
    const token = data.deviceManagement?.token;
    if (!/^[0-9a-f]{64}$/.test(token))
      throw Error("Management access unavailable");
    await Secure.setItemAsync(key, token);
    return token;
  }
  async function load(id?: string) {
    const token = await management();
    const headers = { Authorization: "Bearer " + token };
    try {
      if (id)
        await request(base + "devices/" + encodeURIComponent(id), {
          method: "DELETE",
          headers,
        });
      list((await request(base + "devices", { headers })).devices || []);
    } catch (err) {
      if (String(err).includes("Sign in again"))
        await Secure.deleteItemAsync(key);
      throw err;
    }
  }
  async function pair() {
    if (!/^[A-Za-z0-9_-]{6,128}$/.test(code)) throw Error("Invalid code");
    const inspection = await request(
      base + "session?code=" + encodeURIComponent(code),
    );
    const info = inspection.session || inspection;
    const device = info.device || info;
    Alert.alert(
      "Connect " + (device.name || device.browser || "this device") + "?",
      "Code " +
        code +
        " • Share " +
        s.name +
        "’s tracker access with this AniDash Go session only if you own the device.",
      [
        { text: "Cancel" },
        {
          text: "Connect",
          onPress: () =>
            request(base + "approve", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                code,
                accounts,
                client: {
                  platform: "android",
                  appVersion: "5.0.0",
                  buildNumber: "5000001",
                },
                sync: {
                  schemaVersion: 1,
                  preferences: {
                    player: {
                      preferredAudioLanguage: (
                        { hi: "hindi", en: "dub", ja: "sub" } as Record<
                          string,
                          string
                        >
                      )[read<string>("audio", "Auto")],
                      autoEnableSubtitles:
                        read<string>("sub", "Auto") !== "Off",
                      subtitleLanguage: read("sub", "Auto"),
                      defaultQuality: String(read("quality", 0)),
                    },
                  },
                  capabilities: ["tracker_lists", "watch_progress"],
                },
              }),
            })
              .then(async (response) => {
                if (response.deviceManagement?.token)
                  await Secure.setItemAsync(
                    key,
                    response.deviceManagement.token,
                  );
                set("");
                Alert.alert("Connected");
              })
              .catch(warn),
        },
      ],
    );
  }
  return (
    <View style={S.panel}>
      <Text style={S.h}>AniDash Go</Text>
      <Field
        value={code}
        set={(x) => set(x.trim())}
        placeholder="Pairing code"
      />
      <Button label="Review device" on={pair} />
      <Button label="Show linked devices" on={() => load()} />
      {devices.map((x) => (
        <View key={x.id} style={S.row}>
          <Text style={[S.text, { flex: 1 }]}>
            {x.name || x.device?.name || x.browser || "Linked device"}
          </Text>
          <Button
            label="Revoke"
            on={() =>
              Alert.alert("Disconnect device?", x.name || "End this session", [
                { text: "Cancel" },
                { text: "Revoke", onPress: () => void load(x.id).catch(warn) },
              ])
            }
          />
        </View>
      ))}
    </View>
  );
}
export function More({ downloads }: { downloads: () => void }) {
  const { session: s, cache, busy, message } = useStore();
  const [panel, set] = useState(""),
    [title, t] = useState(""),
    [msg, m] = useState("");
  const owner = !s?.paired && s?.service === "AniList" && s.id === 8013267;
  useEffect(() => {
    if (!panel) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      set("");
      return true;
    });
    return () => sub.remove();
  }, [panel]);
  const [alias, rename] = useState(() => read<string>(scope() + "-alias", ""));
  async function backup() {
    const f = new File(Paths.cache, "AniDash-list.json");
    const rows = Object.values(cache.list).map((m) => {
      const { notes, ...row } = m;
      const t = resume(m);
      return { ...row, resume: t.sec ? t : undefined };
    });
    f.writeSync(JSON.stringify({ format: "anidash-list-1", rows }));
    await Sharing.shareAsync(f.uri);
  }
  async function restore() {
    const pick = await Picker.getDocumentAsync({ type: "application/json" });
    if (pick.canceled) return;
    const file = new File(pick.assets[0].uri);
    if (file.size > 15000000) throw Error("Backup too large");
    const x = JSON.parse(await file.text());
    if (
      x.format !== "anidash-list-1" ||
      !Array.isArray(x.rows) ||
      x.rows.some(
        (r: Mark) =>
          !Number.isSafeInteger(r?.media?.id) ||
          typeof r.media.title !== "string" ||
          !statuses.includes(r.status) ||
          !Number.isInteger(r.count) ||
          r.count < 0 ||
          !Number.isInteger(r.score) ||
          r.score < 0 ||
          r.score > 10,
      )
    )
      throw Error("Invalid AniDash backup");
    if (scope() !== "guest") throw Error("Sign out to restore locally");
    const list = { ...cache.list };
    for (const r of x.rows)
      if (!list[r.media.id]) {
        const t = r.resume;
        const ok =
          t &&
          [t.ep, t.sec, t.dur].every(Number.isSafeInteger) &&
          t.ep > r.count &&
          t.sec > 0 &&
          t.sec < t.dur;
        list[r.media.id] = {
          ...r,
          notes: ok ? note("", t.ep, t.sec, t.dur) : "",
        };
      }
    write("guest", { ...cache, list });
    await logout();
    Alert.alert("Missing local entries imported");
  }
  return (
    <ScrollView key={panel} contentContainerStyle={S.pad}>
      <Bar
        title={panel || "Settings"}
        left={
          panel ? (
            <Round
              label="Settings menu"
              icon="chevron-back"
              on={() => set("")}
            />
          ) : null
        }
      />
      {!panel && (
        <>
          <Row style={S.row} onPress={() => set("Profile")}>
            <Image
              source={require("../assets/icon.png")}
              style={{ width: 54, height: 54, borderRadius: 16 }}
            />
            <View style={{ flex: 1 }}>
              <Text style={S.h}>{alias || s?.name || "Local profile"}</Text>
              <Text style={S.muted}>
                {s?.service || "Local Sync"} · Profile settings
              </Text>
            </View>
            <Text style={S.text}>›</Text>
          </Row>
          {[
            ["Appearance", "Security & Privacy", "Devices"],
            [
              "Content",
              "Tracking & Sync",
              "Extensions",
              "Video Player",
              "Downloads",
            ],
            [
              "Notifications",
              "News",
              "Backup",
              "Feedback",
              ...(owner ? ["Broadcast & User Stats"] : []),
              "About",
            ],
          ].map((group) => (
            <View
              key={group[0]}
              style={[S.panel, { gap: 0, paddingVertical: 0 }]}
            >
              {group.map((n) => (
                <Row
                  accessibilityRole="button"
                  key={n}
                  onPress={() => (n === "Downloads" ? downloads() : set(n))}
                  style={[
                    S.row,
                    {
                      paddingVertical: 14,
                      borderBottomWidth: 0.5,
                      borderColor: "#ffffff1f",
                    },
                  ]}
                >
                  <Text style={[S.text, { flex: 1 }]}>{n}</Text>
                  <Text style={S.muted}>›</Text>
                </Row>
              ))}
            </View>
          ))}
        </>
      )}
      {panel === "Profile" && (
        <View style={S.panel}>
          <Logo />
          <Text style={S.h}>{s?.name || "Local profile"}</Text>
          <Text style={S.muted}>
            {s ? s.service + " · " + s.id : "On this device"} ·{" "}
            {Object.keys(cache.list).length} titles
          </Text>
          <Field
            placeholder="Display name on this device"
            value={alias}
            set={rename}
          />
          <Button
            label="Save name"
            on={() => {
              write(scope() + "-alias", alias.trim().slice(0, 50));
              set("");
            }}
          />
          <Button label="Tracking accounts" on={() => set("Tracking & Sync")} />
          {s && <Button label="Sign out" on={logout} />}
        </View>
      )}
      {panel === "Appearance" && <Appearance />}
      {panel === "Security & Privacy" && <Security />}
      {panel === "Tracking & Sync" && <Tracking />}
      {panel === "Content" && <Content />}
      {panel === "Video Player" && (
        <>
          <Preferences />
          <PlaybackOptions />
        </>
      )}
      {panel === "Extensions" && <Extensions />}
      {panel === "Devices" && (
        <>
          {s ? (
            s.paired ? (
              <Button label="Disconnect this phone" on={logout} />
            ) : (
              <Pair session={s} />
            )
          ) : (
            <>
              <Receive />
              <Button
                label="Connect a tracker for AniDash Go"
                on={() => set("Tracking & Sync")}
              />
            </>
          )}
          <View style={S.panel}>
            <Text style={S.h}>Another AniDash phone</Text>
            <Text style={S.muted}>
              Sign in to the same tracker on both phones to sync episodes. For
              local profiles, share a progress file and import it on the other
              phone.
            </Text>
            <Button label="Transfer progress" on={() => set("Backup")} />
          </View>
        </>
      )}
      {owner && panel === "Broadcast & User Stats" && <Admin />}
      {panel === "News" && <News />}
      {panel === "Notifications" && <Reminders />}
      {panel === "Notifications" && (
        <View style={S.panel}>
          {hasPush && (
            <Button label="Enable push notifications" on={enablePush} />
          )}
          <Text style={S.h}>Notifications</Text>
          {!inbox().length && (
            <Text style={S.muted}>No notifications yet.</Text>
          )}
          {inbox().map((n) => (
            <View key={n.id}>
              <Text style={S.text}>
                {n.read ? "" : "● "}
                {n.title}
              </Text>
              <Text style={S.muted}>{n.body}</Text>
            </View>
          ))}
          <Button
            label="Mark all read"
            on={() => {
              write(
                "inbox",
                inbox().map((n) => ({ ...n, read: true })),
              );
              set("");
            }}
          />
        </View>
      )}
      {panel === "Feedback" && (
        <View style={S.panel}>
          <Field value={title} set={t} placeholder="Subject" />
          <Field value={msg} set={m} placeholder="Report an issue" />
          <Button
            label="Submit public feedback"
            disabled={!title || !msg}
            on={() =>
              Alert.alert(
                "Share feedback?",
                "Your report may be published on GitHub. Remove personal information first.",
                [
                  { text: "Cancel" },
                  {
                    text: "Send",
                    onPress: () =>
                      request(backend + "/feedback", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          title,
                          description: msg,
                          appVersion: "5.0.0",
                          platform: "Android",
                        }),
                      })
                        .then(() => {
                          m("");
                          t("");
                          Alert.alert("Report sent");
                        })
                        .catch(warn),
                  },
                ],
              )
            }
          />
        </View>
      )}
      {panel === "Backup" && (
        <>
          <Text style={S.muted}>
            Exports titles, ratings, episode counts and resume timestamps.
            Credentials, tracker notes and files stay on this device. Restore
            adds missing titles to the local profile only.
          </Text>
          <Button label="Export list" on={backup} />
          {!s && <Button label="Import local list" on={restore} />}
        </>
      )}
      {panel === "About" && (
        <>
          <Text style={S.text}>
            AniDash 5.0.0 • Android preview. Includes Streamyfin components (MPL
            2.0) and AniDash tracking logic (Apache 2.0). Data from AniList,
            MyAnimeList, Jikan, Ani.zip, Cinemeta, TMDB and MangaDex. TMDB does
            not endorse or certify this app.
          </Text>
          <Button
            label="Source and licenses"
            on={() =>
              Linking.openURL("https://github.com/anshdeepofficial1/Pitchcraft")
            }
          />
        </>
      )}
    </ScrollView>
  );
}

function Preferences() {
  const options = ["Auto", "hi", "en", "ja", "ta", "te", "es", "fr"];
  const [audio, A] = useState(() => read<string>("audio", "Auto")),
    [sub, T] = useState(() => read<string>("sub", "Auto"));
  return (
    <View style={S.panel}>
      <Text style={S.h}>Audio language</Text>
      <Choice
        value={audio}
        options={options}
        set={(v) => {
          write("audio", v);
          A(v);
        }}
      />
      <Text style={S.h}>Subtitle language</Text>
      <Choice
        value={sub}
        options={["Off", ...options]}
        set={(v) => {
          write("sub", v);
          T(v);
        }}
      />
      <Text style={S.muted}>
        Applies to embedded tracks. The player will tell you if the selected
        audio is unavailable.
      </Text>
    </View>
  );
}
