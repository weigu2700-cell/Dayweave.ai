import { dark, light } from "@dayweave/design-tokens";
import { Text } from "react-native";
import { brand } from "../index";

export function Brand({ darkMode = false }: { darkMode?: boolean }) {
  const colors = darkMode ? dark : light;
  return (
    <Text
      style={{
        fontSize: 19,
        fontWeight: "600",
        letterSpacing: -0.5,
        color: colors.ink,
      }}
    >
      {brand.name}
      <Text style={{ color: darkMode ? dark["calendar-green"] : brand.accent }}>
        {brand.suffix}
      </Text>
    </Text>
  );
}
