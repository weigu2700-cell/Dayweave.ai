import { Text } from "react-native";
import { brand } from "../index";

export function Brand() {
  return (
    <Text accessibilityRole="header" style={{ fontSize: 36, fontWeight: "600", letterSpacing: -0.9, color: "#020617" }}>
      {brand.name}<Text style={{ color: brand.accent }}>{brand.suffix}</Text>
    </Text>
  );
}
