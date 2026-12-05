import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  ShieldAlert,
} from "lucide-react-native";
import { curaApi } from "../api/client";
import { PatientContextStrip } from "../components/PatientContextStrip";
import { SosLockedOverlay } from "../components/SosLockedOverlay";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";
import {
  CareEventRecord,
  NurseTabParamList,
  ShiftHandoffResponse,
} from "../types/cura";

type Props = BottomTabScreenProps<NurseTabParamList, "Handoff">;

const SHIFT_PRESETS = ["Morning (08:00-16:00)", "Evening (16:00-22:00)", "Night (22:00-06:00)"];

export function HandoffTimelineScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const {
    selectedPatient,
    activeNurse,
    refreshKey,
    isEmergencyLocked,
    notifyDataMutated,
    refreshPatients,
  } = useNurse();
  const patientId = selectedPatient?.id || "";
  const nurseAssisted = Boolean(selectedPatient?.nurse_assisted_mode);

  const [view, setView] = useState<"handoff" | "timeline">(
    route.params?.initialView || "handoff"
  );
  const [events, setEvents] = useState<CareEventRecord[]>([]);
  const [handoff, setHandoff] = useState<ShiftHandoffResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const [shiftLabel, setShiftLabel] = useState(
    activeNurse?.shiftLabel || SHIFT_PRESETS[0]
  );
  const [notes, setNotes] = useState("");
  const [tasksRaw, setTasksRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const reqSeqRef = useRef(0);

  useEffect(() => {
    if (route.params?.initialView) {
      setView(route.params.initialView);
    }
  }, [route.params?.initialView]);

  useEffect(() => {
    if (activeNurse?.shiftLabel) {
      setShiftLabel(activeNurse.shiftLabel);
    }
  }, [activeNurse?.shiftLabel]);

  const loadData = useCallback(async () => {
    if (!patientId) return;
    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError("");
    try {
      if (view === "timeline") {
        const res = await curaApi.getTimeline(patientId, 14);
        if (seq !== reqSeqRef.current) return;
        setEvents(res.events || []);
      } else if (nurseAssisted) {
        const res = await curaApi.getHandoff(patientId);
        if (seq !== reqSeqRef.current) return;
        setHandoff(res);
      } else {
        setHandoff(null);
      }
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setError(err instanceof Error ? err.message : "Load failed");
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [patientId, nurseAssisted, view]);

  useEffect(() => {
    setHandoff(null);
    setEvents([]);
    setNotice("");
    setError("");
    loadData();
  }, [patientId, nurseAssisted, view, loadData]);

  useEffect(() => {
    if (refreshKey > 0) loadData();
  }, [refreshKey, loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
      refreshPatients(patientId || null, true);
    }, [loadData, refreshPatients, patientId])
  );

  async function handleHandoffSubmit() {
    if (!selectedPatient) return;
    if (!notes.trim()) {
      setError("Enter notes");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const pendingTasks = tasksRaw
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      await curaApi.createHandoff(selectedPatient.id, {
        outgoing_nurse_name: activeNurse?.name || "Kavita Rao, RN",
        shift_label: shiftLabel.trim() || SHIFT_PRESETS[0],
        handoff_notes: notes.trim(),
        pending_tasks: pendingTasks,
      });
      setNotes("");
      setTasksRaw("");
      setNotice("Saved");
      await loadData();
      notifyDataMutated(selectedPatient.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submit failed");
    } finally {
      setBusy(false);
    }
  }

  if (isEmergencyLocked) {
    return <SosLockedOverlay onOpenSOS={() => navigation.navigate("SOS")} />;
  }

  if (!selectedPatient) {
    return (
      <View style={[styles.emptyCenter, { backgroundColor: colors.surface }]}>
        <Text style={[styles.emptyText, { color: colors.muted }]}>Select patient</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => {
            loadData();
            refreshPatients(patientId, true);
          }}
          tintColor={colors.primary}
        />
      }
    >
      <PatientContextStrip
        showCaregiverLedNotice={view === "handoff"}
        onOpenCareRequests={() => navigation.navigate("Requests")}
      />

      <View
        style={[
          styles.segmented,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Pressable
          onPress={() => {
            setView("handoff");
            setNotice("");
            setError("");
          }}
          style={[
            styles.segBtn,
            view === "handoff" && { backgroundColor: colors.primary },
          ]}
        >
          <ClipboardList
            size={13}
            color={view === "handoff" ? colors.white : colors.muted}
          />
          <Text
            style={[
              styles.segBtnText,
              { color: view === "handoff" ? colors.white : colors.muted },
            ]}
          >
            Handoff
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setView("timeline");
            setNotice("");
            setError("");
          }}
          style={[
            styles.segBtn,
            view === "timeline" && { backgroundColor: colors.primary },
          ]}
        >
          <Clock size={13} color={view === "timeline" ? colors.white : colors.muted} />
          <Text
            style={[
              styles.segBtnText,
              { color: view === "timeline" ? colors.white : colors.muted },
            ]}
          >
            Timeline
          </Text>
        </Pressable>
      </View>

      {view === "timeline" ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {Boolean(error) && (
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          )}

          {events.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              {loading ? "Loading..." : "No events"}
            </Text>
          ) : (
            events.map((ev) => {
              const sevBg =
                ev.severity === "critical"
                  ? colors.dangerSoft
                  : ev.severity === "warning"
                  ? colors.warnSoft
                  : colors.slateSoft;
              const sevText =
                ev.severity === "critical"
                  ? colors.dangerText
                  : ev.severity === "warning"
                  ? colors.warnText
                  : colors.slateText;

              return (
                <View
                  key={ev.id}
                  style={[
                    styles.eventCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.eventTop}>
                    <View style={[styles.badge, { backgroundColor: sevBg }]}>
                      <Text style={[styles.badgeText, { color: sevText }]}>
                        {ev.event_type.replace(/_/g, " ").toUpperCase()}
                      </Text>
                    </View>
                    <Text style={[styles.eventDate, { color: colors.muted }]}>
                      {new Date(ev.created_at).toLocaleDateString()}
                    </Text>
                  </View>
                  <Text style={[styles.eventTitle, { color: colors.ink }]}>
                    {ev.title}
                  </Text>
                </View>
              );
            })
          )}
        </View>
      ) : !nurseAssisted ? (
        <View
          style={[
            styles.lockedCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <ShieldAlert size={22} color={colors.burnt} />
          <Text style={[styles.lockedTitle, { color: colors.ink }]}>
            Nurse-Assisted Required
          </Text>
          <View style={styles.btnRow}>
            <Pressable
              onPress={() => navigation.navigate("Requests")}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.primaryBtnText, { color: colors.white }]}>
                Requests
              </Text>
              <ArrowRight size={13} color={colors.white} />
            </Pressable>
            <Pressable
              onPress={() => setView("timeline")}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
                Timeline
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            {handoff?.auto_summary && (
              <View style={styles.kpiRow}>
                <View
                  style={[
                    styles.kpiTile,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.kpiLabel, { color: colors.muted }]}>Dosing</Text>
                  <Text
                    style={[
                      styles.kpiVal,
                      {
                        color: handoff.auto_summary.dosage_locked
                          ? colors.danger
                          : colors.safe,
                      },
                    ]}
                  >
                    {handoff.auto_summary.dosage_locked ? "LOCKED" : "Active"}
                  </Text>
                </View>

                <View
                  style={[
                    styles.kpiTile,
                    {
                      flex: 1.5,
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.kpiLabel, { color: colors.muted }]}>Vitals</Text>
                  <Text style={[styles.kpiVal, { color: colors.ink }]}>
                    {handoff.auto_summary.latest_vitals
                      ? `${handoff.auto_summary.latest_vitals.systolic_bp}/${handoff.auto_summary.latest_vitals.diastolic_bp} · ${handoff.auto_summary.latest_vitals.fasting_glucose_mg_dl}`
                      : "None"}
                  </Text>
                </View>

                <View
                  style={[
                    styles.kpiTile,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.kpiLabel, { color: colors.muted }]}>Alerts</Text>
                  <Text style={[styles.kpiVal, { color: colors.ink }]}>
                    {handoff.auto_summary.unresolved_excipient_alerts_count}
                  </Text>
                </View>
              </View>
            )}

            {(handoff?.recent_handoffs || []).length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                {loading ? "Loading..." : "No handoffs"}
              </Text>
            ) : (
              (handoff?.recent_handoffs || []).map((h) => (
                <View
                  key={h.id}
                  style={[
                    styles.noteCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.eventTop}>
                    <Text style={[styles.noteMeta, { color: colors.ink, flex: 1 }]}>
                      {h.outgoing_nurse_name}
                    </Text>
                    <Text style={[styles.eventDate, { color: colors.muted }]}>
                      {new Date(h.created_at).toLocaleDateString()}
                    </Text>
                  </View>
                  <Text style={[styles.noteBody, { color: colors.ink }]}>
                    {h.handoff_notes}
                  </Text>
                  {h.pending_tasks?.map((t, idx) => (
                    <Text key={idx} style={[styles.taskText, { color: colors.muted }]}>
                      • {t}
                    </Text>
                  ))}
                </View>
              ))
            )}
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.presetRow}>
              {SHIFT_PRESETS.map((preset) => {
                const label = preset.split(" ")[0];
                const active = shiftLabel === preset;
                return (
                  <Pressable
                    key={preset}
                    onPress={() => setShiftLabel(preset)}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active ? colors.primary : colors.surface,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        { color: active ? colors.white : colors.muted },
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Handoff notes"
              placeholderTextColor={colors.muted}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              style={[
                styles.textArea,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.ink,
                },
              ]}
            />

            <TextInput
              value={tasksRaw}
              onChangeText={setTasksRaw}
              placeholder="Tasks (one per line)"
              placeholderTextColor={colors.muted}
              multiline
              numberOfLines={2}
              textAlignVertical="top"
              style={[
                styles.textAreaSmall,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.ink,
                },
              ]}
            />

            {Boolean(error) && (
              <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
            )}

            {Boolean(notice) && (
              <View
                style={[
                  styles.noticeBox,
                  { backgroundColor: colors.safeSoft, borderColor: colors.safeBorder },
                ]}
              >
                <CheckCircle2 size={14} color={colors.safe} />
                <Text style={[styles.noticeText, { color: colors.safeText }]}>
                  {notice}
                </Text>
              </View>
            )}

            <Pressable
              onPress={handleHandoffSubmit}
              disabled={busy}
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 },
              ]}
            >
              {busy && <ActivityIndicator size="small" color={colors.white} />}
              <Text style={[styles.primaryBtnText, { color: colors.white }]}>Submit</Text>
            </Pressable>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  emptyCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontSize: 12,
  },
  container: {
    padding: 12,
    gap: 10,
    paddingBottom: 24,
  },
  segmented: {
    flexDirection: "row",
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  segBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 12,
    gap: 9,
  },
  errorText: {
    fontSize: 12,
    fontWeight: "600",
  },
  eventCard: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 9,
    gap: 4,
  },
  eventTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "800",
  },
  eventDate: {
    fontSize: 10,
  },
  eventTitle: {
    fontSize: 12,
    fontWeight: "700",
  },
  lockedCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 18,
    alignItems: "center",
    gap: 10,
  },
  lockedTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  btnRow: {
    flexDirection: "row",
    gap: 8,
  },
  kpiRow: {
    flexDirection: "row",
    gap: 7,
  },
  kpiTile: {
    flex: 1,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 8,
    gap: 2,
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: "600",
  },
  kpiVal: {
    fontSize: 12,
    fontWeight: "800",
  },
  noteCard: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 9,
    gap: 4,
  },
  noteMeta: {
    fontSize: 12,
    fontWeight: "700",
  },
  noteBody: {
    fontSize: 12,
    lineHeight: 16,
  },
  taskText: {
    fontSize: 11,
  },
  presetRow: {
    flexDirection: "row",
    gap: 6,
  },
  presetChip: {
    flex: 1,
    alignItems: "center",
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingVertical: 6,
  },
  presetText: {
    fontSize: 11,
    fontWeight: "700",
  },
  textArea: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    minHeight: 68,
  },
  textAreaSmall: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    minHeight: 50,
  },
  noticeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 8,
  },
  noticeText: {
    fontSize: 12,
    fontWeight: "600",
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.md,
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: "600",
  },
});
