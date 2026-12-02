import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "@/lib/theme";

const EMAIL = "josh.zeng.ca@gmail.com";

export default function AboutScreen() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + theme.spacing.xl }]}>
      <Text style={styles.eyebrow}>为什么做这个 App</Text>
      <Text style={styles.title}>别学英语</Text>
      <Text style={styles.tagline}>别学了，来读故事就行。</Text>

      <View style={styles.divider} />

      <Text style={styles.body}>
        大多数英语学习 App，本质上都是把「题目」换了个壳。你刷完一本单词书、跑完一个月 Duolingo，能答对某些填空，但开不了口——因为大脑里存的是一张张孤立的词汇卡片，而不是活在情境里的语言。
      </Text>
      <Text style={styles.body}>
        真正习得一门语言的人，往往不是「学」来的：是沉浸进去的。移民家庭的孩子、追美剧追到停不下来的人，他们的英语，是从故事里读出来的。
      </Text>

      <View style={styles.ruleCard}>
        <Text style={styles.ruleLabel}>我们只有一条设计规则</Text>
        <Text style={styles.ruleText}>
          读完一课，你想不想读下一课。
        </Text>
        <Text style={styles.ruleSubtext}>
          词汇量、语法覆盖、CEFR 进度，都是追故事的副产品，不是课程存在的理由。
        </Text>
      </View>

      <Text style={styles.sectionTitle}>我们承诺做到的三件事</Text>

      <View style={styles.pillars}>
        <View style={styles.pillarCard}>
          <Text style={styles.pillarIcon}>📖</Text>
          <Text style={styles.pillarTitle}>不让你背单词</Text>
          <Text style={styles.pillarDesc}>
            你在故事里已经见过它五次了。用不同的说法、不同的人、不同的场合，它会在你来不及「背」它之前变成直觉。
          </Text>
        </View>
        <View style={styles.pillarCard}>
          <Text style={styles.pillarIcon}>📊</Text>
          <Text style={styles.pillarTitle}>不计虚假进度</Text>
          <Text style={styles.pillarDesc}>
            只统计你真的会用的词，不统计你见过但其实不知道的词。进度条诚实，才是让你有信心继续读下去的理由。
          </Text>
        </View>
        <View style={styles.pillarCard}>
          <Text style={styles.pillarIcon}>🔄</Text>
          <Text style={styles.pillarTitle}>不要你自己复习</Text>
          <Text style={styles.pillarDesc}>
            答错的知识点会被悄悄记下来，几课后换个方式再考你——不用你自己管，故事替你安排好。
          </Text>
        </View>
      </View>

      <View style={styles.divider} />

      <Text style={styles.sectionTitle}>关于我们</Text>
      <Text style={styles.body}>
        我是 Josh，这个 App 的独立开发者。作为曾经也是拿着背单词书当学英语方法的人，我做出了一个自己想用的英语读物。
      </Text>
      <Text style={styles.body}>
        如果你读完觉得有用——或者有什么问题——欢迎发邮件给我。
      </Text>
      <Text style={styles.emailLink} onPress={() => void Linking.openURL(`mailto:${EMAIL}`)}>
        {EMAIL}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  scroll: { padding: theme.spacing.md, paddingTop: theme.spacing.lg },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 2,
    textTransform: "uppercase",
    color: theme.colors.accent,
    fontWeight: "700",
    marginBottom: 6,
  },
  title: {
    fontSize: 32,
    fontWeight: "800",
    color: theme.colors.text,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 17,
    fontWeight: "600",
    color: theme.colors.accent,
    marginTop: 6,
    marginBottom: theme.spacing.md,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginVertical: theme.spacing.lg,
  },
  body: {
    fontSize: 15,
    lineHeight: 26,
    color: theme.colors.text,
    marginBottom: theme.spacing.md,
  },
  ruleCard: {
    backgroundColor: theme.colors.accentSoft,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.accent,
    padding: theme.spacing.md,
    marginVertical: theme.spacing.md,
    gap: 6,
  },
  ruleLabel: {
    fontSize: 11,
    letterSpacing: 1.5,
    textTransform: "uppercase",
    fontWeight: "700",
    color: theme.colors.accentDeep,
  },
  ruleText: {
    fontSize: 18,
    fontWeight: "800",
    color: theme.colors.text,
    lineHeight: 26,
  },
  ruleSubtext: {
    fontSize: 13,
    lineHeight: 20,
    color: theme.colors.textMuted,
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: theme.colors.text,
    marginTop: theme.spacing.lg,
    marginBottom: theme.spacing.sm,
  },
  pillars: { gap: theme.spacing.sm },
  pillarCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.md,
    gap: 4,
  },
  pillarIcon: { fontSize: 22, marginBottom: 2 },
  pillarTitle: { fontSize: 16, fontWeight: "800", color: theme.colors.text },
  pillarDesc: { fontSize: 13, lineHeight: 20, color: theme.colors.textMuted },
  emailLink: {
    fontSize: 14,
    fontWeight: "700",
    color: theme.colors.accent,
    textDecorationLine: "underline",
    marginTop: 4,
  },
});
