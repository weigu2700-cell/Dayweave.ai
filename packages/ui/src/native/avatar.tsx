import { Text, View } from "react-native";
import { avatarInitial } from "../index";

type Props = { name: string; color: string; decorative?: boolean };

export function Avatar({ name, color, decorative = false }: Props) {
  return (
    <View
      accessible={!decorative}
      accessibilityRole="image"
      accessibilityLabel={decorative ? undefined : name}
      accessibilityElementsHidden={decorative}
      importantForAccessibility={decorative ? "no-hide-descendants" : "yes"}
      style={{
        borderColor: color,
        borderWidth: 1,
        borderRadius: 22,
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        accessible={false}
        maxFontSizeMultiplier={1.5}
        style={{ fontWeight: "600", color }}
      >
        {avatarInitial(name)}
      </Text>
    </View>
  );
}
