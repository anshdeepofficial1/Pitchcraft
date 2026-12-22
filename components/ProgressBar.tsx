// Adapted from Streamyfin components/common/ProgressBar.tsx under MPL-2.0.
import { View } from "react-native";
export function ProgressBar({ progress }: { progress: number }) {
  if (!(progress > 0)) return null;
  return (
    <View style={{ height: 4, backgroundColor: "#404040", overflow: "hidden" }}>
      <View
        style={{
          backgroundColor: "#9333ea",
          height: 4,
          width: `${Math.min(100, progress)}%`,
        }}
      />
    </View>
  );
}
