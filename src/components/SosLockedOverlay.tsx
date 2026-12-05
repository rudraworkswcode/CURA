import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ArrowRight, Lock, ShieldAlert } from "lucide-react-native";
import { useNurse } from "../context/NurseContext";
import { RADII } from "../theme/tokens";

interface SosLockedOverlayProps {
  onOpenSOS: () => void;
}

export function SosLockedOverlay({ onOpenSOS }: SosLockedOverlayProps) {
  const { selectedPatient } = useNurse();

  return (
    <View style={styles.container}>
      <View style={styles.iconRing}>
        <ShieldAlert size={48} color="#ffffff" />
      </View>

      <Text style={styles.title}>SOS TRIGGERED</Text>

      {selectedPatient && (
        <View style={styles.patientPill}>
          <Lock size={13} color="#ffffff" />
          <Text style={styles.patientText} numberOfLines={1}>
            {selectedPatient.full_name}
            {selectedPatient.dosage_locked ? " · DOSAGE LOCKED" : ""}
          </Text>
        </View>
      )}

      <Pressable
        onPress={onOpenSOS}
        style={({ pressed }) => [
          styles.sosBtn,
          { opacity: pressed ? 0.88 : 1 },
        ]}
      >
        <Text style={styles.sosBtnText}>Unlock in SOS</Text>
        <ArrowRight size={16} color="#b91c1c" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#b91c1c",
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
    gap: 18,
  },
  iconRing: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    borderWidth: 2,
    borderColor: "rgba(255, 255, 255, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: "#ffffff",
    fontSize: 30,
    fontWeight: "900",
    letterSpacing: 1.5,
    textAlign: "center",
  },
  patientPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0, 0, 0, 0.22)",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.pill,
  },
  patientText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
  sosBtn: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#ffffff",
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: RADII.pill,
  },
  sosBtnText: {
    color: "#b91c1c",
    fontSize: 14,
    fontWeight: "800",
  },
});
