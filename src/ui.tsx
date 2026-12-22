import { CardArt } from "./posters";
import { useTheme } from "./theme";
import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  FlatList,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";

import type { Entry } from "./model";
export const S = StyleSheet.create({
  body: { backgroundColor: "#000", flex: 1 },
  pad: { padding: 16, gap: 15, paddingBottom: 105 },
  head: {
    fontSize: 23,
    color: "white",
    fontWeight: "800",
    letterSpacing: -0.7,
  },
  h: { fontSize: 18, fontWeight: "700", color: "#fafafa" },
  text: { fontSize: 15, color: "#f4f4f6", lineHeight: 21 },
  muted: { color: "#a9a9b5", fontSize: 13, lineHeight: 19 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  panel: { backgroundColor: "#19191f", borderRadius: 13, padding: 14, gap: 12 },
  input: {
    backgroundColor: "#222229",
    color: "white",
    fontSize: 16,
    borderRadius: 14,
    padding: 13,
  },
  btn: {
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 50,
    backgroundColor: "#25252c",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
  },
  purple: { backgroundColor: "#8938db" },
  line: {
    height: 4,
    borderRadius: 3,
    overflow: "hidden",
    backgroundColor: "#555",
  },
});
export const warn = (e: unknown) => Alert.alert("AniDash", String(e));
export function Button({
  label,
  on,
  active,
  icon,
  disabled,
}: {
  label: string;
  on: () => unknown;
  active?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => {
        Promise.resolve().then(on).catch(warn);
      }}
      style={({ pressed }) => [
        S.btn,
        S.row,
        active && { backgroundColor: theme.accent },
        { opacity: disabled || pressed ? 0.55 : 1 },
      ]}
    >
      {icon && (
        <Ionicons color={active ? "#111" : "white"} name={icon} size={17} />
      )}
      <Text style={{ color: active ? "#111" : "white", fontWeight: "600" }}>
        {label}
      </Text>
    </Pressable>
  );
}
export function Field({
  value,
  set,
  placeholder,
  submit,
  secret,
}: {
  value: string;
  set: (s: string) => void;
  placeholder: string;
  submit?: () => void;
  secret?: boolean;
}) {
  return (
    <TextInput
      style={S.input}
      placeholderTextColor="#aaa"
      placeholder={placeholder}
      value={value}
      autoCapitalize="none"
      onChangeText={set}
      onSubmitEditing={submit}
      secureTextEntry={secret}
      autoCorrect={false}
    />
  );
}
export function Choice({
  options,
  value,
  set,
}: {
  options: readonly string[];
  value: string;
  set: (x: string) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8 }}
    >
      {options.map((x) => (
        <Button key={x} active={x === value} label={x} on={() => set(x)} />
      ))}
    </ScrollView>
  );
}
export function Cover({ uri, w = 55 }: { uri?: string; w?: number }) {
  return (
    <Image
      source={uri}
      style={{
        width: w,
        height: w * 1.48,
        borderRadius: 9,
        backgroundColor: "#303035",
      }}
    />
  );
}
export function Shelf({
  title,
  items,
  open,
}: {
  title: string;
  items: Entry[];
  open: (e: Entry) => void;
}) {
  if (!items.length) return null;
  return (
    <View style={{ gap: 10, marginBottom: 8 }}>
      <Text style={S.h}>{title}</Text>
      <FlatList
        data={items}
        style={{ marginHorizontal: -16 }}
        contentContainerStyle={{ paddingHorizontal: 16 }}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(x) => String(x.id)}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => open(item)}
            style={{ width: 112, marginRight: 10, gap: 5 }}
          >
            <CardArt entry={item} recyclingKey={String(item.id)} cachePolicy="memory-disk" transition={180} style={{width:"100%",aspectRatio:2/3,borderRadius:9}} />
            <Text numberOfLines={1} style={S.text}>
              {item.title}
            </Text>
            <Text style={S.muted}>
              {[item.year].filter(Boolean).join("   ")}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const [version, bump] = useState(0),
    [res, set] = useState<{ data?: T; error?: string }>({});
  useEffect(() => {
    let mounted = true;
    set({});
    Promise.resolve()
      .then(load)
      .then((data) => {
        if (mounted) set({ data });
      })
      .catch((e) => {
        if (mounted) set({ error: String(e) });
      });
    return () => {
      mounted = false;
    };
  }, [key, version]);
  return { ...res, reload: () => bump((v) => v + 1) };
}
export function Wait({
  state,
}: {
  state: { error?: string; reload: () => void };
}) {
  return state.error ? (
    <View style={S.panel}>
      <Text style={S.text}>{state.error}</Text>
      <Button label="Retry" on={state.reload} />
    </View>
  ) : (
    <ActivityIndicator color="#b775fc" style={{ margin: 32 }} />
  );
}

export function Round({
  icon,
  label,
  on,
  size = 42,
  active = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  on: () => unknown;
  size?: number;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={() => {
        Promise.resolve().then(on).catch(warn);
      }}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: "#28282bdf",
        borderWidth: 1,
        borderColor: "#ffffff1f",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Ionicons
        name={icon}
        color={active ? "#ae48ff" : "white"}
        size={size > 50 ? 26 : 21}
      />
    </Pressable>
  );
}
export function Bar({
  title,
  left,
  right,
}: {
  title: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <View
      style={{ height: 48, justifyContent: "center", alignItems: "center" }}
    >
      <Text style={{ fontWeight: "600", fontSize: 17, color: "white" }}>
        {title}
      </Text>
      <View style={{ position: "absolute", left: 0 }}>{left}</View>
      <View
        style={{ position: "absolute", right: 0, flexDirection: "row", gap: 5 }}
      >
        {right}
      </View>
    </View>
  );
}
