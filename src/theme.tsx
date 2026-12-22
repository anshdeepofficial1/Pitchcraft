import { useSyncExternalStore } from "react";
import { View, Text, Pressable } from "react-native";
import { read, write } from "./store";
export const colors = [
  "#ad46ff",
  "#36a3ff",
  "#10c7ac",
  "#fa5578",
  "#f5b831",
  "#eeeeee",
];
const modes = ["Black", "Graphite", "Midnight"];
const backgrounds = ["#000000", "#171719", "#081325"];
const initial = { accent: colors[0], mode: 0 };
let prefs = read("appearance", initial);
const listeners = new Set<() => void>();
export function useTheme() {
  const t = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => prefs,
  );
  return { ...t, background: backgrounds[t.mode] };
}
export function Appearance() {
  const t = useTheme();
  function apply(accent: string, mode: number) {
    write("appearance", { accent, mode });
    prefs = { accent, mode };
    listeners.forEach((f) => f());
  }
  return (
    <View
      style={{
        padding: 16,
        borderRadius: 14,
        gap: 14,
        backgroundColor: "#ffffff0f",
      }}
    >
      <Text style={{ fontSize: 16, color: "white", fontWeight: "600" }}>
        Appearance
      </Text>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {colors.map((c, i) => (
          <Pressable
            key={c}
            accessibilityLabel={
              ["Purple", "Ocean", "Mint", "Rose", "Gold", "White"][i]
            }
            onPress={() => apply(c, t.mode)}
            style={{
              height: 35,
              width: 35,
              borderRadius: 18,
              borderWidth: c === t.accent ? 3 : 0,
              borderColor: "#aaa",
              backgroundColor: c,
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {modes.map((m, i) => (
          <Pressable
            key={m}
            onPress={() => apply(t.accent, i)}
            style={{
              flex: 1,
              paddingVertical: 10,
              alignItems: "center",
              borderWidth: 1,
              borderRadius: 20,
              borderColor: i === t.mode ? t.accent : "#555",
              backgroundColor: backgrounds[i],
            }}
          >
            <Text style={{ color: "white" }}>{m}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={() => apply(colors[0], 0)}>
        <Text style={{ color: t.accent }}>Restore defaults</Text>
      </Pressable>
    </View>
  );
}
