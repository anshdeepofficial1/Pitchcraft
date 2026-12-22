// Streamyfin components/posters/Poster.tsx • MPL-2.0 • adapted for public cover URLs.
import { View } from "react-native";
import { Image } from "expo-image";
export default function Poster({ id, url }: { id: string; url?: string }) {
  return (
    <View
      style={{
        borderRadius: 9,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: "#202024",
        backgroundColor: "#1c1c20",
      }}
    >
      <Image
        recyclingKey={id}
        source={url ? { uri: url } : null}
        transition={180}
        cachePolicy="memory-disk"
        contentFit="cover"
        style={{ aspectRatio: 10 / 15, width: "100%" }}
      />
    </View>
  );
}
