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
  async function pair() {
    if (!/^[A-Za-z0-9_-]{6,128}$/.test(code)) throw Error("Invalid code");
    const inspection = await request(
      base + "session?code=" + encodeURIComponent(code),
    );
    const info = inspection.session || inspection;
    const device = info.device || info;
    const accounts = {
      [s.service === "MAL" ? "myanimelist" : "anilist"]: {
        accessToken: s.token,
        userId: s.id,
        username: s.name,
      },
    };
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
                  preferences: {},
                  capabilities: ["tracker_lists", "watch_progress"],
                },
              }),
            })
              .then(() => {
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
      <Field value={code} set={set} placeholder="Pairing code" />
      <Button label="Review device" on={pair} />
    </View>
  );
}
export function More({ downloads }: { downloads: () => void }) {
  const { session: s, cache, busy, message } = useStore();
  const [panel, set] = useState(""),
    [title, t] = useState(""),
    [msg, m] = useState("");
  const [lock, change] = useState(() => read("lock", false));
  async function backup() {
    const f = new File(Paths.cache, "AniDash-list.json");
    const rows = Object.values(cache.list).map(({ notes, ...row }) => row);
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
      if (!list[r.media.id]) list[r.media.id] = { ...r, notes: "" };
    write("guest", { ...cache, list });
    await logout();
    Alert.alert("Missing local entries imported");
  }
  return (
    <ScrollView contentContainerStyle={S.pad}>
      <Bar title="Settings" />
      <Appearance />
      <View style={S.panel}>
        <Text style={S.h}>
          {s ? s.name + " • " + s.service : "Local profile"}
        </Text>
        <Text style={S.muted}>
          {message ||
            "Each tracker keeps its own list. Switch accounts by signing out."}
        </Text>
        {s ? (
          <Button label="Sign out" disabled={busy} on={logout} />
        ) : (
          <>
            <Button
              label="Connect AniList"
              on={() => login("AniList")}
              active
            />
            <Button label="Connect MyAnimeList" on={() => login("MAL")} />
          </>
        )}
      </View>
      <View style={[S.panel, { paddingVertical: 0, gap: 0 }]}>
        {[
          "Downloads",
          "Extensions",
          "Playback",
          "Inbox",
          "News",
          "Feedback",
          "Backup",
          "Security",
          "About",
        ].map((n) => (
          <Row
            key={n}
            style={[
              S.row,
              {
                borderBottomWidth: 0.5,
                borderColor: "#ffffff22",
                paddingVertical: 14,
              },
            ]}
            onPress={() =>
              n === "Downloads" ? downloads() : set(panel === n ? "" : n)
            }
          >
            <Text style={[S.text, { flex: 1 }]}>{n}</Text>
            <Text style={{ color: "#aaa", fontSize: 18 }}>
              {panel === n ? "⌄" : "›"}
            </Text>
          </Row>
        ))}
      </View>
      {panel === "Playback" && <Preferences />}
      {panel === "Extensions" && <Extensions />}
      {panel === "News" && <News />}
      {panel === "Inbox" && (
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
            Exports titles, ratings and episode counts. Credentials, tracker
            notes and files stay on this device. Restore adds missing titles to
            the local profile only.
          </Text>
          <Button label="Export list" on={backup} />
          {!s && <Button label="Import local list" on={restore} />}
        </>
      )}
      {panel === "Security" && (
        <Button
          label={lock ? "Disable startup lock" : "Enable startup lock"}
          on={async () => {
            const r = await Local.authenticateAsync();
            if (r.success) {
              write("lock", !lock);
              change(!lock);
            }
          }}
        />
      )}
      {panel === "About" && (
        <>
          <Text style={S.text}>
            AniDash 5.0.0 • Android preview. Includes Streamyfin components (MPL
            2.0) and AniDash tracking logic (Apache 2.0). Data from AniList,
            MyAnimeList, Jikan and MangaDex.
          </Text>
          <Button
            label="Source and licenses"
            on={() =>
              Linking.openURL("https://github.com/anshdeepofficial1/Pitchcraft")
            }
          />
        </>
      )}
      {s && <Pair session={s} />}
      {s?.service === "AniList" && s.id === 8013267 && <Admin />}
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
