import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ChevronDown,
  Lock,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  WifiOff,
  X,
} from "lucide-react-native";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";
import { CuraWordmark } from "./CuraLogoMark";

export function NurseHeader() {
  const insets = useSafeAreaInsets();
  const { colors, isDark, toggleTheme } = useTheme();
  const {
    activeRole,
    activeNurse,
    activeCaregiver,
    selectedPatient,
    visiblePatients,
    patientsLoading,
    apiError,
    health,
    sosTriggered,
    isEmergencyLocked,
    liveBot,
    liveToast,
    dismissLiveToast,
    setPatientPickerOpen,
    setSettingsOpen,
    setAddingPatient,
    setAssistantOpen,
    notifyDataMutated,
    signOut,
  } = useNurse();

  const isCaregiver = activeRole === "caregiver";
  const displayName = isCaregiver ? activeCaregiver?.name : activeNurse?.name;

  const statusDotColor = apiError
    ? colors.danger
    : health
    ? colors.safe
    : colors.warn;

  const showCaregiverDosageLock =
    isCaregiver && Boolean(selectedPatient?.dosage_locked);

  return (
    <View style={{ backgroundColor: colors.card }}>
      <View
        style={[
          styles.headerContainer,
          {
            paddingTop: Math.max(insets.top, 10) + 6,
            backgroundColor: colors.card,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View style={styles.topRow}>
          <View style={styles.brandGroup}>
            <CuraWordmark height={17} color={colors.ink} />
            {Boolean(displayName) && (
              <View
                style={[
                  styles.rolePill,
                  isCaregiver
                    ? { backgroundColor: colors.burntSoft, borderColor: colors.burnt }
                    : {
                        backgroundColor: colors.tiffanySoft,
                        borderColor: colors.tiffany,
                      },
                ]}
              >
                <Text
                  style={[
                    styles.rolePillText,
                    { color: isCaregiver ? colors.burnt : colors.ink },
                  ]}
                  numberOfLines={1}
                >
                  {displayName}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.actionsGroup}>
            {isCaregiver && (
              <Pressable
                onPress={() => setAssistantOpen(true)}
                accessibilityLabel="CURA AI"
                style={[
                  styles.iconButton,
                  { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                ]}
              >
                <Sparkles size={13} color={colors.primary} />
              </Pressable>
            )}

            <Pressable
              onPress={() => notifyDataMutated()}
              disabled={patientsLoading}
              accessibilityLabel="Sync"
              style={[
                styles.iconButton,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {patientsLoading ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <RefreshCw size={13} color={colors.muted} />
              )}
            </Pressable>

            <Pressable
              onPress={toggleTheme}
              accessibilityLabel="Theme"
              style={[
                styles.iconButton,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {isDark ? (
                <Sun size={14} color={colors.muted} />
              ) : (
                <Moon size={14} color={colors.muted} />
              )}
            </Pressable>

            <Pressable
              onPress={() => setSettingsOpen(true)}
              accessibilityLabel="Server"
              style={[
                styles.iconButton,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <SlidersHorizontal size={14} color={colors.muted} />
              <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
            </Pressable>

            <Pressable
              onPress={signOut}
              accessibilityLabel="Sign out"
              style={[
                styles.signOutBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <LogOut size={13} color={colors.burnt} />
              <Text style={[styles.signOutText, { color: colors.burnt }]}>Out</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.patientRow}>
          <Pressable
            onPress={() => setPatientPickerOpen(true)}
            accessibilityLabel="Select patient"
            style={[
              styles.patientSelector,
              {
                backgroundColor: colors.surface,
                borderColor:
                  isEmergencyLocked || showCaregiverDosageLock
                    ? "#b91c1c"
                    : colors.border,
              },
            ]}
          >
            <Text
              style={[styles.patientSelectorName, { color: colors.ink }]}
              numberOfLines={1}
            >
              {selectedPatient
                ? `${selectedPatient.full_name} · ${selectedPatient.age}`
                : patientsLoading
                ? "Syncing..."
                : `Patients (${visiblePatients.length})`}
            </Text>

            <View style={styles.patientSelectorRight}>
              {selectedPatient && (
                <View
                  style={[
                    styles.careModeBadge,
                    {
                      backgroundColor: selectedPatient.nurse_assisted_mode
                        ? colors.tiffanySoft
                        : colors.slateSoft,
                      borderColor: selectedPatient.nurse_assisted_mode
                        ? colors.tiffany
                        : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.careModeBadgeText,
                      {
                        color: selectedPatient.nurse_assisted_mode
                          ? colors.ink
                          : colors.muted,
                      },
                    ]}
                  >
                    {selectedPatient.nurse_assisted_mode
                      ? "Nurse-Assisted"
                      : "Caregiver-Led"}
                  </Text>
                </View>
              )}
              <ChevronDown size={15} color={colors.muted} />
            </View>
          </Pressable>

          {isCaregiver && (
            <Pressable
              onPress={() => setAddingPatient(true)}
              accessibilityLabel="Add patient"
              style={[
                styles.addPatientBtn,
                { backgroundColor: colors.primarySoft, borderColor: colors.primary },
              ]}
            >
              <Plus size={14} color={colors.primary} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Nurse Emergency / Dosage Lock Banner (SOS-only unlock) */}
      {isEmergencyLocked && (
        <View style={[styles.dosageLockBanner, { backgroundColor: "#b91c1c" }]}>
          <Lock size={13} color={colors.white} />
          <Text style={[styles.dosageLockText, { color: colors.white }]} numberOfLines={1}>
            {sosTriggered
              ? "SOS TRIGGERED · UNLOCK IN SOS ONLY"
              : "DOSAGE LOCKED · UNLOCK IN SOS ONLY"}
          </Text>
        </View>
      )}

      {/* Caregiver Global Dosage Lock Banner (Web Portal Parity) */}
      {showCaregiverDosageLock && selectedPatient && (
        <View style={[styles.dosageLockBanner, { backgroundColor: "#b91c1c" }]}>
          <Lock size={13} color={colors.white} />
          <Text style={[styles.dosageLockText, { color: colors.white }]} numberOfLines={1}>
            DOSAGE LOCKED · {selectedPatient.full_name} · {selectedPatient.doctor_name}
          </Text>
        </View>
      )}

      {/* Caregiver Live @cura1bot Sync Toast */}
      {isCaregiver && liveToast && (
        <View
          style={[
            styles.liveToastBanner,
            {
              backgroundColor:
                liveToast.severity === "critical" ? colors.dangerSoft : colors.primarySoft,
              borderBottomColor:
                liveToast.severity === "critical" ? colors.dangerBorder : colors.tiffany,
            },
          ]}
        >
          <Text
            style={[
              styles.liveToastText,
              {
                color:
                  liveToast.severity === "critical" ? colors.dangerText : colors.ink,
              },
            ]}
            numberOfLines={2}
          >
            {liveToast.source === "telegram_bot" ? `@${liveBot.bot_username}: ` : ""}
            {liveToast.title}
            {liveToast.summary ? ` — ${liveToast.summary}` : ""}
          </Text>
          <Pressable onPress={dismissLiveToast} hitSlop={8}>
            <X
              size={14}
              color={liveToast.severity === "critical" ? colors.dangerText : colors.ink}
            />
          </Pressable>
        </View>
      )}

      {Boolean(apiError) && (
        <View
          style={[
            styles.apiErrorBanner,
            { backgroundColor: colors.burntSoft, borderBottomColor: colors.burnt },
          ]}
        >
          <WifiOff size={13} color={colors.burnt} />
          <Text style={[styles.apiErrorText, { color: colors.burnt }]} numberOfLines={1}>
            Offline
          </Text>
          <Pressable
            onPress={() => notifyDataMutated()}
            style={[styles.retryBtn, { backgroundColor: colors.burnt }]}
          >
            <Text style={[styles.retryBtnText, { color: colors.white }]}>Retry</Text>
          </Pressable>
          <Pressable
            onPress={() => setSettingsOpen(true)}
            style={[
              styles.cfgBtn,
              { borderColor: colors.burnt, backgroundColor: colors.card },
            ]}
          >
            <Text style={[styles.cfgBtnText, { color: colors.burnt }]}>Server</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    paddingHorizontal: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  brandGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flex: 1,
    minWidth: 0,
  },
  rolePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexShrink: 1,
  },
  rolePillText: {
    fontSize: 11,
    fontWeight: "700",
    flexShrink: 1,
  },
  actionsGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  iconButton: {
    width: 31,
    height: 31,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    position: "absolute",
    top: 4,
    right: 4,
  },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 31,
    paddingHorizontal: 9,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  signOutText: {
    fontSize: 11,
    fontWeight: "700",
  },
  patientRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  patientSelector: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADII.lg,
    borderWidth: 1,
    gap: 8,
  },
  addPatientBtn: {
    width: 36,
    height: 36,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  patientSelectorName: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
  },
  patientSelectorRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  careModeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  careModeBadgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
  dosageLockBanner: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 6,
  },
  dosageLockText: {
    flex: 1,
    fontSize: 11,
    fontWeight: "800",
  },
  liveToastBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
    gap: 8,
  },
  liveToastText: {
    flex: 1,
    fontSize: 11,
    fontWeight: "600",
  },
  apiErrorBanner: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderBottomWidth: 1,
    gap: 7,
  },
  apiErrorText: {
    flex: 1,
    fontSize: 11,
    fontWeight: "700",
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  retryBtnText: {
    fontSize: 11,
    fontWeight: "700",
  },
  cfgBtn: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  cfgBtnText: {
    fontSize: 11,
    fontWeight: "700",
  },
});
