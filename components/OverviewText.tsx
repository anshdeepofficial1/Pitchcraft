// Streamyfin OverviewText • MPL-2.0 • adapted for anime summaries.
import { useState } from "react";
import { Pressable, Text } from "react-native";
export function OverviewText({ text }: { text: string }) {
  const [more, toggle] = useState(false);
  return (
    <Pressable onPress={() => toggle(!more)}>
      <Text
        style={{ color: "#ddd", lineHeight: 21 }}
        numberOfLines={more ? undefined : 4}
      >
        {text}
      </Text>
      {text.length > 165 && (
        <Text style={{ color: "#c084fc" }}>
          {more ? "Show less" : "Show more"}
        </Text>
      )}
    </Pressable>
  );
}
