import React from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Check, Lock, Plus, RefreshCw, ShieldAlert, X } from "lucide-react-native";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";

export function PatientPickerModal() {
  const { colors } = useTheme();
  const {
    activeRole,
    visiblePatients,
    selectedPatientId,
    patientsLoading,
    patientPickerOpen,
    setPatientPickerOpen,
    setAddingPatient,
    selectPatient,
    refreshPatients,
  } = useNurse();

  const isCaregiver = activeRole === "caregiver";

  return (
    <Modal
      visible={patientPickerOpen}
      transparent
      animationType="slide"
      onRequestClose={() => setPatientPickerOpen(false)}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setPatientPickerOpen(false)}
        />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={[styles.sheetHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>
              Patients ({visiblePatients.length})
            </Text>
            <View style={styles.headerActions}>
              {isCaregiver && (
                <Pressable
                  onPress={() => {
                    setPatientPickerOpen(false);
                    setAddingPatient(true);
                  }}
                  style={[
                    styles.smallIconBtn,
                    { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                  ]}
                >
                  <Plus size={15} color={colors.primary} />
                </Pressable>
              )}
              <Pressable
                onPress={() => refreshPatients(selectedPatientId, false)}
                disabled={patientsLoading}
                style={[
                  styles.smallIconBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                {patientsLoading ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <RefreshCw size={15} color={colors.primary} />
                )}
              </Pressable>
              <Pressable
                onPress={() => setPatientPickerOpen(false)}
                style={[
                  styles.smallIconBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <X size={16} color={colors.muted} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
          >
            {visiblePatients.length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                {patientsLoading ? "Syncing..." : "No patients"}
              </Text>
            ) : (
              visiblePatients.map((p) => {
                const selected = p.id === selectedPatientId;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      selectPatient(p.id);
                      setPatientPickerOpen(false);
                    }}
                    style={[
                      styles.patientRow,
                      {
                        backgroundColor: selected ? colors.primarySoft : colors.surface,
                        borderColor: selected
                          ? colors.primary
                          : p.dosage_locked
                          ? colors.burnt
                          : colors.border,
                      },
                    ]}
                  >
                    <View style={styles.rowHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.patientName, { color: colors.ink }]}>
                          {p.full_name}
                        </Text>
                        <Text style={[styles.patientMeta, { color: colors.muted }]}>
                          {p.age} · {p.city}
                        </Text>
                      </View>
                      {selected && (
                        <View
                          style={[
                            styles.selectedCheck,
                            { backgroundColor: colors.primary },
                          ]}
                        >
                          <Check size={12} color={colors.white} />
                        </View>
                      )}
                    </View>

                    <View style={styles.badgeRow}>
                      <View
                        style={[
                          styles.badge,
                          {
                            backgroundColor: p.nurse_assisted_mode
                              ? colors.tiffanySoft
                              : colors.slateSoft,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            {
                              color: p.nurse_assisted_mode
                                ? colors.ink
                                : colors.slateText,
                            },
                          ]}
                        >
                          {p.nurse_assisted_mode ? "Nurse-Assisted" : "Caregiver-Led"}
                        </Text>
                      </View>

                      {p.dosage_locked && (
                        <View
                          style={[
                            styles.badge,
                            styles.badgeWithIcon,
                            { backgroundColor: colors.burnt },
                          ]}
                        >
                          <Lock size={10} color={colors.white} />
                          <Text style={[styles.badgeText, { color: colors.white }]}>
                            LOCKED
                          </Text>
                        </View>
                      )}

                      {p.allergies.length > 0 && (
                        <View
                          style={[
                            styles.badge,
                            styles.badgeWithIcon,
                            { backgroundColor: colors.dangerSoft },
                          ]}
                        >
                          <ShieldAlert size={10} color={colors.danger} />
                          <Text style={[styles.badgeText, { color: colors.dangerText }]}>
                            {p.allergies.join(", ")}
                          </Text>
                        </View>
                      )}
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "78%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    overflow: "hidden",
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  sheetTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  headerActions: {
    flexDirection: "row",
    gap: 8,
  },
  smallIconBtn: {
    width: 32,
    height: 32,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listScroll: {
    flexGrow: 0,
  },
  listContent: {
    padding: 14,
    gap: 8,
    paddingBottom: 28,
  },
  emptyText: {
    fontSize: 13,
    textAlign: "center",
    padding: 20,
  },
  patientRow: {
    borderRadius: RADII.lg,
    borderWidth: 1.5,
    padding: 11,
    gap: 6,
  },
  rowHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  patientName: {
    fontSize: 14,
    fontWeight: "700",
  },
  patientMeta: {
    fontSize: 11,
  },
  selectedCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.pill,
  },
  badgeWithIcon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
  },
});
