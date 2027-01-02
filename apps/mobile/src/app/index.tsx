import { dark, light } from "@dayweave/design-tokens";
import { resources } from "@dayweave/i18n";
import { resolveLanguage } from "@dayweave/i18n/language";
import { Avatar } from "@dayweave/ui/native/avatar";
import { Brand } from "@dayweave/ui/native/brand";
import { Button } from "@dayweave/ui/native/button";
import { StatusBar } from "expo-status-bar";
import { useState, useSyncExternalStore } from "react";
import {
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const themes = ["system", "light", "dark"] as const;
const languages = ["auto", "zh", "en"] as const;

// 固定示例独立于账号和网络，不会写入真实家庭。
const schedule = [
  { time: "09:00", name: "小雨", item: "picnicFruit", tone: "calendar-green" },
  { time: "09:30", name: "陈晨", item: "picnicChair", tone: "calendar-purple" },
  { time: "10:00", name: "Alex", item: "picnicKite", tone: "calendar-blue" },
] as const;

// 预渲染使用中文；从系统设置切回应用时重新读取设备语言。
function watchLanguage(update: () => void) {
  const subscription = AppState.addEventListener("change", update);
  return () => subscription.remove();
}

export default function Home() {
  const [choice, setChoice] = useState<(typeof languages)[number]>("auto");
  const deviceLanguage = useSyncExternalStore(
    watchLanguage,
    () => Intl.DateTimeFormat().resolvedOptions().locale,
    () => "zh",
  );
  const [theme, setTheme] = useState<(typeof themes)[number]>("system");
  const system = useColorScheme();
  const night = (theme === "system" ? system : theme) === "dark";
  const colors = night ? dark : light;
  const text = resources[resolveLanguage(choice, deviceLanguage)].translation;
  const labels = { auto: text.system, zh: "简体中文", en: "English" };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
      <StatusBar style={night ? "light" : "dark"} />
      <ScrollView contentContainerStyle={styles.page}>
        <Brand darkMode={night} />
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[styles.heading, { color: colors.ink }]}
          >
            {text.calendar}
          </Text>
          <Text style={{ color: colors.muted }}>{text.sampleSchedule}</Text>
        </View>
        <View style={[styles.card, { borderColor: colors.line }]}>
          <Text style={[styles.title, { color: colors.ink }]}>
            {text.sampleOuting}
          </Text>
          {schedule.map(({ time, name, item, tone }) => (
            <View
              key={item}
              accessible
              accessibilityLabel={[time, name, text[item]].join(", ")}
              style={[styles.row, { borderColor: colors.line }]}
            >
              <Avatar name={name} color={colors[tone]} decorative />
              <View style={styles.details}>
                <Text style={{ color: colors[tone] }}>
                  {time} · {name}
                </Text>
                <Text style={[styles.task, { color: colors.ink }]}>
                  {text[item]}
                </Text>
              </View>
            </View>
          ))}
        </View>
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.muted }]}>
            {text.accountSettings}
          </Text>
          <View style={styles.controls}>
            {themes.map((mode) => (
              <Button
                key={mode}
                darkMode={night}
                selected={theme === mode}
                onPress={() => setTheme(mode)}
              >
                {text[mode]}
              </Button>
            ))}
          </View>
        </View>
        <View style={styles.section}>
          <Text style={[styles.label, { color: colors.muted }]}>
            {text.language}
          </Text>
          <View style={styles.controls}>
            {languages.map((lang) => (
              <Button
                key={lang}
                darkMode={night}
                selected={choice === lang}
                onPress={() => setChoice(lang)}
              >
                {labels[lang]}
              </Button>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: {
    padding: 20,
    gap: 24,
    alignSelf: "center",
    width: "100%",
    maxWidth: 540,
  },
  section: { gap: 8 },
  heading: { fontSize: 30, fontWeight: "700" },
  card: { borderRadius: 20, borderWidth: 1, paddingHorizontal: 16 },
  title: { fontSize: 19, fontWeight: "600", paddingVertical: 18 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  details: { flex: 1, gap: 4 },
  task: { fontSize: 16 },
  label: { fontWeight: "600" },
  controls: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
