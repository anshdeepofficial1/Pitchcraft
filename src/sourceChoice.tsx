import { useState } from "react";
import { Text, View } from "react-native";
import { engines, uid } from "./runtime";
import { read, scope, write } from "./store";
import { Button, S } from "./ui";
import type { Entry } from "./model";
import type { Addon } from "./sources";
type Pick = { engine: string; addon: string };
function key(e: Entry) {
  return scope() + "-title-source-" + (e.mal ? "mal" + e.mal : "al" + e.id);
}
export function route(e: Entry): Pick {
  const global = {
    engine: read(scope() + "-source-Anime", ""),
    addon: read(scope() + "-repos-active", ""),
  };
  return read("rememberSource", false)
    ? read<Pick | null>(key(e), null) || global
    : global;
}
export function remember(e: Entry, p: Pick) {
  if (read("rememberSource", false)) write(key(e), p);
}
export function SourceChoice({ media }: { media: Entry }) {
  const [current, set] = useState(() => route(media));
  if (!read("rememberSource", false)) return null;
  const options = [
    { title: "Automatic", engine: "", addon: "" },
    ...engines()
      .filter((s) => s.kind === "Anime")
      .map((s) => ({
        title: s.title + " · " + s.lang,
        engine: uid(s),
        addon: "",
      })),
    ...read<Addon[]>(scope() + "-repos-streams", []).map((a) => ({
      title: a.name,
      engine: "",
      addon: a.url,
    })),
  ];
  return (
    <View style={S.panel}>
      <Text style={S.h}>Source for this anime</Text>
      {options.map((p) => (
        <Button
          key={p.engine + p.addon}
          active={p.engine === current.engine && p.addon === current.addon}
          label={p.title}
          on={() => {
            remember(media, p);
            set(p);
          }}
        />
      ))}
      <Button
        label="Follow global source"
        on={() => {
          write(key(media), null);
          set(route(media));
        }}
      />
    </View>
  );
}
