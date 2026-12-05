import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ArrowRight, ShieldAlert } from "lucide-react-native";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";

interface PatientContextStripProps {
  showCaregiverLedNotice?: boolean;
  onOpenCareRequests?: () => void;
}

export function PatientContextStrip({
  showCaregiverLedNotice = true,
  onOpenCareRequests,
}: PatientContextStripProps) {
  const { colors } = useTheme();
  const { selectedPatient } = useNurse();

  if (!selectedPatient || !showCaregiverLedNotice || selectedPatient.nurse_assisted_mode) {
    return null;
  }

  return (
    <View
      style={[
        styles.noticeRow,
        { backgroundColor: colors.burntSoft, borderColor: colors.burnt },
      ]}
    >
      <ShieldAlert size={14} color={colors.burnt} />
      <Text style={[styles.noticeText, { color: colors.ink }]} numberOfLines={1}>
        Caregiver-Led
      </Text>
      {onOpenCareRequests && (
        <Pressable
          onPress={onOpenCareRequests}
          style={[styles.noticeBtn, { backgroundColor: colors.burnt }]}
        >
          <Text style={[styles.noticeBtnText, { color: colors.white }]}>Requests</Text>
          <ArrowRight size={12} color={colors.white} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  noticeRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
    gap: 7,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
  },
  noticeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  noticeBtnText: {
    fontSize: 11,
    fontWeight: "700",
  },
});
