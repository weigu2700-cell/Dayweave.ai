import { dark, light } from "@dayweave/design-tokens";
import { Pressable, Text } from "react-native";

type Props = {
  children: string;
  onPress: () => void;
  darkMode: boolean;
  selected?: boolean;
  disabled?: boolean;
};

export function Button({
  children,
  onPress,
  selected,
  disabled,
  darkMode,
}: Props) {
  const colors = darkMode ? dark : light;
  const accent = darkMode ? colors["accent-light"] : colors["accent-fill"];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        minWidth: 48,
        maxWidth: "100%",
        paddingHorizontal: 16,
        paddingVertical: 10,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 14,
        borderWidth: 1,
        backgroundColor: selected ? accent : colors.surface,
        borderColor: selected ? accent : colors.line,
        opacity: disabled ? 0.55 : pressed ? 0.8 : 1,
      })}
    >
      <Text
        style={{
          color: selected ? colors.surface : colors.ink,
          fontWeight: "600",
        }}
      >
        {children}
      </Text>
    </Pressable>
  );
}
