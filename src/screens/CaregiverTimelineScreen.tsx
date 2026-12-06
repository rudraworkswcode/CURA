import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { ClipboardList, Clock } from "lucide-react-native";
import { curaApi } from "../api/client";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";
import { CareEventRecord, ShiftHandoffResponse } from "../types/cura";

export function CaregiverTimelineScreen() {
  const { colors } = useTheme();
  const { selectedPatient, refreshKey, refreshPatients } = useNurse();

  const patientId = selectedPatient?.id || "";
  const nurseAssisted = Boolean(selectedPatient?.nurse_assisted_mode);

  const [view, setView] = useState<"timeline" | "handoffs">("timeline");
  const [events, setEvents] = useState<CareEventRecord[]>([]);
  const [handoff, setHandoff] = useState<ShiftHandoffResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const reqSeqRef = useRef(0);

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
    if (!nurseAssisted && view === "handoffs") {
      setView("timeline");
    }
  }, [nurseAssisted, view]);

  useEffect(() => {
    setEvents([]);
    setHandoff(null);
    loadData();
  }, [patientId, view, refreshKey, loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
      refreshPatients(patientId || null, true);
    }, [loadData, refreshPatients, patientId])
  );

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
      {nurseAssisted && (
        <View
          style={[
            styles.segmented,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Pressable
            onPress={() => setView("timeline")}
            style={[
              styles.segBtn,
              view === "timeline" && { backgroundColor: colors.primary },
            ]}
          >
            <Clock
              size={13}
              color={view === "timeline" ? colors.white : colors.muted}
            />
            <Text
              style={[
                styles.segBtnText,
                { color: view === "timeline" ? colors.white : colors.muted },
              ]}
            >
              Care Timeline
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setView("handoffs")}
            style={[
              styles.segBtn,
              view === "handoffs" && { backgroundColor: colors.primary },
            ]}
          >
            <ClipboardList
              size={13}
              color={view === "handoffs" ? colors.white : colors.muted}
            />
            <Text
              style={[
                styles.segBtnText,
                { color: view === "handoffs" ? colors.white : colors.muted },
              ]}
            >
              Nurse Handoffs
            </Text>
          </Pressable>
        </View>
      )}

      {view === "timeline" ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <Clock size={15} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.ink }]}>
                14-Day Care Timeline ({events.length})
              </Text>
            </View>
            {loading && <ActivityIndicator size="small" color={colors.primary} />}
          </View>

          {Boolean(error) && (
            <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
          )}

          {events.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.muted, textAlign: "center", paddingVertical: 14 }]}>
              {loading ? "Loading..." : "No care events yet"}
            </Text>
          ) : (
            events.map((ev) => {
              const sevBg =
                ev.severity === "critical"
                  ? colors.dangerSoft
                  : ev.severity === "warning"
                  ? colors.warnSoft
                  : colors.primarySoft;
              const sevText =
                ev.severity === "critical"
                  ? colors.dangerText
                  : ev.severity === "warning"
                  ? colors.warnText
                  : colors.primary;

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
                    <Text style={[styles.eventMeta, { color: colors.muted }]}>
                      {ev.actor_role} · {new Date(ev.created_at).toLocaleDateString()}
                    </Text>
                  </View>

                  <Text style={[styles.eventTitle, { color: colors.ink }]}>
                    {ev.title}
                  </Text>
                  {Boolean(ev.summary) && (
                    <Text style={[styles.eventSummary, { color: colors.muted }]}>
                      {ev.summary}
                    </Text>
                  )}
                </View>
              );
            })
          )}
        </View>
      ) : (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={styles.titleRow}>
              <ClipboardList size={15} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.ink }]}>
                Nurse Shift Notes
              </Text>
            </View>
            {loading && <ActivityIndicator size="small" color={colors.primary} />}
          </View>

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
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>Flags</Text>
                <Text style={[styles.kpiVal, { color: colors.ink }]}>
                  {handoff.auto_summary.unresolved_excipient_alerts_count}
                </Text>
              </View>
            </View>
          )}

          {(handoff?.recent_handoffs || []).length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.muted, textAlign: "center", paddingVertical: 14 }]}>
              {loading ? "Loading..." : "No shift notes yet"}
            </Text>
          ) : (
            (handoff?.recent_handoffs || []).map((h) => (
              <View
                key={h.id}
                style={[
                  styles.eventCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.eventTop}>
                  <Text style={[styles.eventTitle, { color: colors.ink, flex: 1 }]}>
                    {h.outgoing_nurse_name} · {h.shift_label}
                  </Text>
                  <Text style={[styles.eventMeta, { color: colors.muted }]}>
                    {new Date(h.created_at).toLocaleDateString()}
                  </Text>
                </View>
                <Text style={[styles.eventSummary, { color: colors.ink }]}>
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
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  errorText: {
    fontSize: 12,
    fontWeight: "600",
  },
  eventCard: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
    gap: 5,
  },
  eventTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: "800",
  },
  eventMeta: {
    fontSize: 10,
    textTransform: "capitalize",
  },
  eventTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  eventSummary: {
    fontSize: 12,
    lineHeight: 17,
  },
  taskText: {
    fontSize: 11,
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
});
