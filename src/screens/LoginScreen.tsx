import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowRight,
  Moon,
  SlidersHorizontal,
  Stethoscope,
  Sun,
} from "lucide-react-native";
import { CuraWordmark } from "../components/CuraLogoMark";
import { useNurse } from "../context/NurseContext";
import { PREMADE_NURSE_PROFILES } from "../data/nurseProfiles";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";

export function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { colors, isDark, toggleTheme } = useTheme();
  const { signIn, setSettingsOpen, health, apiError } = useNurse();

  const statusDotColor = apiError
    ? colors.danger
    : health
    ? colors.safe
    : colors.warn;

  return (
    <View style={[styles.root, { backgroundColor: colors.surface }]}>
      <View
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top, 12) + 8,
            borderBottomColor: colors.border,
            backgroundColor: colors.card,
          },
        ]}
      >
        <View style={styles.brandRow}>
          <CuraWordmark height={20} color={colors.ink} />
          <View
            style={[
              styles.tagPill,
              { backgroundColor: colors.tiffanySoft, borderColor: colors.tiffany },
            ]}
          >
            <Stethoscope size={11} color={colors.primary} />
            <Text style={[styles.tagText, { color: colors.ink }]}>Nurse</Text>
          </View>
        </View>

        <View style={styles.controlsRow}>
          <Pressable
            onPress={toggleTheme}
            accessibilityLabel="Toggle theme"
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {isDark ? (
              <Sun size={15} color={colors.muted} />
            ) : (
              <Moon size={15} color={colors.muted} />
            )}
          </Pressable>

          <Pressable
            onPress={() => setSettingsOpen(true)}
            accessibilityLabel="Server settings"
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <SlidersHorizontal size={15} color={colors.muted} />
            <View style={[styles.dot, { backgroundColor: statusDotColor }]} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 16 },
        ]}
      >
        <Text style={[styles.heading, { color: colors.ink }]}>Sign In</Text>

        <View style={styles.grid}>
          {PREMADE_NURSE_PROFILES.map((profile) => (
            <Pressable
              key={profile.id}
              onPress={() => signIn(profile)}
              style={({ pressed }) => [
                styles.block,
                {
                  backgroundColor: colors.card,
                  borderColor: pressed ? colors.primary : colors.border,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
            >
              <View style={styles.blockTop}>
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: colors.tiffanySoft, borderColor: colors.tiffany },
                  ]}
                >
                  <Text style={[styles.avatarText, { color: colors.primary }]}>
                    {profile.initials}
                  </Text>
                </View>
                <ArrowRight size={15} color={colors.primary} />
              </View>

              <View style={styles.blockBody}>
                <Text
                  style={[styles.profileName, { color: colors.ink }]}
                  numberOfLines={1}
                >
                  {profile.name}
                </Text>
                <Text
                  style={[styles.profileClinic, { color: colors.muted }]}
                  numberOfLines={1}
                >
                  {profile.clinicName} · {profile.specialty}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  tagPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  tagText: {
    fontSize: 11,
    fontWeight: "700",
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    position: "absolute",
    top: 4,
    right: 4,
  },
  content: {
    padding: 16,
    gap: 14,
  },
  heading: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  block: {
    width: "47.8%",
    flexGrow: 1,
    borderRadius: RADII.xl,
    borderWidth: 1.5,
    padding: 14,
    gap: 14,
    minHeight: 118,
    justifyContent: "space-between",
  },
  blockTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 14,
    fontWeight: "800",
  },
  blockBody: {
    gap: 2,
  },
  profileName: {
    fontSize: 14,
    fontWeight: "700",
  },
  profileClinic: {
    fontSize: 11,
    fontWeight: "500",
  },
});
