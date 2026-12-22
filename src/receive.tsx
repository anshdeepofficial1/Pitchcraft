import { useEffect, useState } from "react";
import { View, Text, Share } from "react-native";
import { Image } from "expo-image";
import { Button, S } from "./ui";
import { pairRequest } from "./api";
import { acceptPair, scope } from "./store";
export function Receive() {
  const [code, set] = useState<{
    code: string;
    qr: string;
    expiresAt: string;
  }>();
  const [busy, wait] = useState(false),
    [msg, say] = useState("");
  useEffect(() => {
    if (!code) return;
    let alive = true;
    let t: ReturnType<typeof setTimeout>;
    async function check() {
      if (!alive || !code || scope() !== "guest") return;
      if (Date.parse(code.expiresAt) <= Date.now()) {
        set(undefined);
        say("Code expired");
        return;
      }
      try {
        const data = await pairRequest(
          "status?code=" + encodeURIComponent(code.code),
        );
        if (!alive) return;
        if (data.status === "connected") {
          const account = await pairRequest("account");
          if (!alive) return;
          const user = account.accounts?.anilist;
          if (!user?.id) {
            await pairRequest("logout", {});
            throw Error(
              "Use an AniList account for phone pairing. Sign in directly for MAL.",
            );
          }
          await acceptPair(user);
          return;
        }
        t = setTimeout(check, 3500);
      } catch (e) {
        if (alive) {
          set(undefined);
          say(String(e));
        }
      }
    }
    t = setTimeout(check, 3500);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [code]);
  return (
    <View style={S.panel}>
      <Text style={S.h}>Pair with another AniDash phone</Text>
      <Text style={S.muted}>
        On your signed-in phone, open Settings → Devices and enter this private
        code. Only approve your own device. Uses an AniList session through
        AniDash Go.
      </Text>
      {code ? (
        <>
          <Image
            source={code.qr}
            style={{ width: 176, height: 176, alignSelf: "center" }}
          />
          <Text selectable style={S.text}>
            {code.code}
          </Text>
          <Button
            label="Share code privately"
            on={() => Share.share({ message: code.code })}
          />
          <Button label="Stop waiting" on={() => set(undefined)} />
        </>
      ) : (
        <Button
          disabled={busy}
          label="Generate pairing code"
          on={async () => {
            wait(true);
            say("");
            try {
              const data = await pairRequest("create", {});
              if (!data.code) throw Error("Pairing service unavailable");
              set(data);
            } finally {
              wait(false);
            }
          }}
        />
      )}
      {msg && <Text style={S.muted}>{msg}</Text>}
    </View>
  );
}
