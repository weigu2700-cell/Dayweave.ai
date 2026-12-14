import { StyleSheet, Text, View } from 'react-native';

export default function Home() {
  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>DayWeave.ai</Text>
      <View style={styles.status}>
        <View style={styles.indicator} />
        <Text style={styles.caption}>移动端工程已启动</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#f8fafc',
  },
  title: { fontSize: 36, fontWeight: '600', letterSpacing: -0.9, color: '#020617' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  indicator: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#059669' },
  caption: { fontSize: 14, color: '#475569' },
});
