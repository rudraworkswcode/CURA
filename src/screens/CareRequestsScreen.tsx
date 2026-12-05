import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  ShieldAlert,
  Stethoscope,
  Trash2,
  XCircle,
} from "lucide-react-native";
import { curaApi } from "../api/client";
import { SosLockedOverlay } from "../components/SosLockedOverlay";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";
import { NurseHireRequestRecord, NurseTabParamList } from "../types/cura";

type Props = BottomTabScreenProps<NurseTabParamList, "Requests">;

const DISMISSED_STORAGE_KEY = "cura_nurse_dismissed_declined_requests_v1";

const STATUS_TABS = [
  { id: "active", label: "Active" },
  { id: "pending", label: "Pending" },
  { id: "confirmed", label: "Confirmed" },
  { id: "declined", label: "Declined" },
] as const;

type StatusTabId = (typeof STATUS_TABS)[number]["id"];

export function CareRequestsScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const {
    activeNurse,
    refreshKey,
    isEmergencyLocked,
    selectPatient,
    notifyDataMutated,
    refreshPatients,
  } = useNurse();

  const [allRequests, setAllRequests] = useState<NurseHireRequestRecord[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusTabId>("active");
  const [busyId, setBusyId] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const reqSeqRef = useRef(0);

  useEffect(() => {
    AsyncStorage.getItem(DISMISSED_STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setDismissedIds(parsed.filter((id): id is string => typeof id === "string"));
        }
      })
      .catch(() => {});
  }, []);

  const persistDismissed = useCallback((nextIds: string[]) => {
    setDismissedIds(nextIds);
    AsyncStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(nextIds)).catch(() => {});
  }, []);

  const loadRequests = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    setLoading(true);
    setError("");
    try {
      const res = await curaApi.listNurseRequests({});
      if (seq !== reqSeqRef.current) return;
      setAllRequests(res.requests || []);
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setError(err instanceof Error ? err.message : "Load failed");
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests, refreshKey]);

  useFocusEffect(
    useCallback(() => {
      loadRequests();
      refreshPatients(null, true);
    }, [loadRequests, refreshPatients])
  );

  const dismissedSet = useMemo(() => new Set(dismissedIds), [dismissedIds]);

  const visibleRequests = useMemo(() => {
    return allRequests.filter((req) => {
      if (dismissedSet.has(req.id)) return false;
      if (statusFilter === "active") {
        return req.status === "pending" || req.status === "confirmed";
      }
      return req.status === statusFilter;
    });
  }, [allRequests, dismissedSet, statusFilter]);

  const declinedVisibleIds = useMemo(
    () =>
      allRequests
        .filter((r) => r.status === "declined" && !dismissedSet.has(r.id))
        .map((r) => r.id),
    [allRequests, dismissedSet]
  );

  async function handleRespond(
    req: NurseHireRequestRecord,
    decision: "confirmed" | "declined"
  ) {
    setBusyId(req.id);
    setError("");
    try {
      const responder = activeNurse?.name || req.nurse_name;
      const updated = await curaApi.respondNurseRequest(req.id, {
        status: decision,
        actor_role: "nurse",
        responder_name: responder,
        response_note: decision === "confirmed" ? `Confirmed by ${responder}` : "Declined",
      });
      // Immediately update local state so declined requests vanish from Active/Pending instantly
      setAllRequests((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      await loadRequests();
      notifyDataMutated(updated.patient_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId("");
    }
  }

  function handleDismissDeclined(requestId: string) {
    if (dismissedSet.has(requestId)) return;
    persistDismissed([...dismissedIds, requestId]);
  }

  function handleClearAllDeclined() {
    if (declinedVisibleIds.length === 0) return;
    const merged = Array.from(new Set([...dismissedIds, ...declinedVisibleIds]));
    persistDismissed(merged);
  }

  function openRounds(patientId: string, target: "Vitals" | "Handoff") {
    selectPatient(patientId);
    if (target === "Handoff") {
      navigation.navigate("Handoff", { initialView: "handoff" });
    } else {
      navigation.navigate("Vitals");
    }
  }

  if (isEmergencyLocked) {
    return <SosLockedOverlay onOpenSOS={() => navigation.navigate("SOS")} />;
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => {
            loadRequests();
            refreshPatients(null, true);
          }}
          tintColor={colors.primary}
        />
      }
    >
      {/* Status Filters Only (No Clinic Filter) */}
      <View style={styles.filterBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setStatusFilter(tab.id)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? colors.white : colors.muted },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {statusFilter === "declined" && declinedVisibleIds.length > 0 && (
          <Pressable
            onPress={handleClearAllDeclined}
            style={[
              styles.clearBtn,
              { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
            ]}
          >
            <Trash2 size={12} color={colors.danger} />
            <Text style={[styles.clearText, { color: colors.danger }]}>Clear</Text>
          </Pressable>
        )}
      </View>

      {Boolean(error) && (
        <View
          style={[
            styles.errBox,
            { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
          ]}
        >
          <Text style={[styles.errText, { color: colors.dangerText }]}>{error}</Text>
        </View>
      )}

      {visibleRequests.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Stethoscope size={22} color={colors.muted} />
          <Text style={[styles.emptyText, { color: colors.muted }]}>
            {loading ? "Loading..." : "No requests"}
          </Text>
        </View>
      ) : (
        visibleRequests.map((req) => {
          const isPending = req.status === "pending";
          const isConfirmed = req.status === "confirmed";
          const isDeclined = req.status === "declined";
          const isBusy = busyId === req.id;
          const primaryDoc = req.treating_doctors?.[0];

          return (
            <View
              key={req.id}
              style={[
                styles.card,
                {
                  backgroundColor: colors.card,
                  borderColor: isPending
                    ? colors.warnBorder
                    : isConfirmed
                    ? colors.safeBorder
                    : colors.border,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <View style={styles.statusTitleRow}>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: isPending
                          ? colors.warnSoft
                          : isConfirmed
                          ? colors.safeSoft
                          : colors.slateSoft,
                      },
                    ]}
                  >
                    {isPending ? (
                      <Clock size={11} color={colors.warnText} />
                    ) : isConfirmed ? (
                      <CheckCircle2 size={11} color={colors.safeText} />
                    ) : (
                      <XCircle size={11} color={colors.slateText} />
                    )}
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color: isPending
                            ? colors.warnText
                            : isConfirmed
                            ? colors.safeText
                            : colors.slateText,
                        },
                      ]}
                    >
                      {req.status.toUpperCase()}
                    </Text>
                  </View>
                  <Text style={[styles.patientName, { color: colors.ink }]}>
                    {req.patient_name}
                  </Text>
                </View>

                <Text style={[styles.rate, { color: colors.ink }]}>
                  ₹{req.rate_inr}/{req.rate_unit}
                </Text>
              </View>

              <View style={styles.metaRow}>
                <View style={styles.metaItem}>
                  <MapPin size={12} color={colors.primary} />
                  <Text style={[styles.metaText, { color: colors.muted }]}>
                    {req.locality}
                  </Text>
                </View>
                <View style={styles.metaItem}>
                  <Calendar size={12} color={colors.primary} />
                  <Text style={[styles.metaText, { color: colors.muted }]}>
                    {req.start_date}
                  </Text>
                </View>
                <Text style={[styles.metaText, { color: colors.muted }]}>
                  {req.nurse_name}
                </Text>
              </View>

              {(req.patient_allergies.length > 0 || primaryDoc) && (
                <View style={styles.tagsRow}>
                  {req.patient_allergies.length > 0 && (
                    <View
                      style={[
                        styles.allergyPill,
                        { backgroundColor: colors.dangerSoft },
                      ]}
                    >
                      <ShieldAlert size={11} color={colors.danger} />
                      <Text style={[styles.allergyText, { color: colors.danger }]}>
                        {req.patient_allergies.join(", ")}
                      </Text>
                    </View>
                  )}
                  {primaryDoc && (
                    <Pressable
                      onPress={() =>
                        Linking.openURL(`tel:${primaryDoc.phone}`).catch(() => {})
                      }
                      style={[
                        styles.docPill,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <Phone size={11} color={colors.primary} />
                      <Text style={[styles.docText, { color: colors.primary }]}>
                        {primaryDoc.name}
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}

              {isPending ? (
                <View style={styles.actionRow}>
                  <Pressable
                    disabled={isBusy}
                    onPress={() => handleRespond(req, "declined")}
                    style={[
                      styles.declineBtn,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.dangerBorder,
                        opacity: isBusy ? 0.5 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.declineText, { color: colors.danger }]}>
                      Decline
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={isBusy}
                    onPress={() => handleRespond(req, "confirmed")}
                    style={[
                      styles.confirmBtn,
                      { backgroundColor: colors.primary, opacity: isBusy ? 0.5 : 1 },
                    ]}
                  >
                    {isBusy ? (
                      <ActivityIndicator size="small" color={colors.white} />
                    ) : (
                      <CheckCircle2 size={14} color={colors.white} />
                    )}
                    <Text style={[styles.confirmText, { color: colors.white }]}>
                      Confirm
                    </Text>
                  </Pressable>
                </View>
              ) : isConfirmed ? (
                <View style={styles.actionRow}>
                  <Pressable
                    onPress={() => openRounds(req.patient_id, "Vitals")}
                    style={[styles.jumpBtn, { backgroundColor: colors.tiffanySoft }]}
                  >
                    <Text style={[styles.jumpText, { color: colors.ink }]}>Vitals</Text>
                    <ArrowRight size={13} color={colors.ink} />
                  </Pressable>
                  <Pressable
                    onPress={() => openRounds(req.patient_id, "Handoff")}
                    style={[
                      styles.jumpOutline,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.jumpText, { color: colors.ink }]}>Handoff</Text>
                  </Pressable>
                </View>
              ) : isDeclined ? (
                <Pressable
                  onPress={() => handleDismissDeclined(req.id)}
                  style={[
                    styles.removeDeclinedBtn,
                    {
                      backgroundColor: colors.dangerSoft,
                      borderColor: colors.dangerBorder,
                    },
                  ]}
                >
                  <Trash2 size={13} color={colors.danger} />
                  <Text style={[styles.removeDeclinedText, { color: colors.danger }]}>
                    Remove
                  </Text>
                </Pressable>
              ) : null}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 12,
    gap: 9,
    paddingBottom: 24,
  },
  filterBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  filterRow: {
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 12,
    fontWeight: "700",
  },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  clearText: {
    fontSize: 11,
    fontWeight: "700",
  },
  errBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 9,
  },
  errText: {
    fontSize: 12,
    fontWeight: "600",
  },
  emptyCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderStyle: "dashed",
    padding: 24,
    alignItems: "center",
    gap: 6,
  },
  emptyText: {
    fontSize: 13,
    fontWeight: "600",
  },
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1.5,
    padding: 12,
    gap: 9,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  statusTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADII.pill,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "800",
  },
  patientName: {
    fontSize: 15,
    fontWeight: "700",
    flexShrink: 1,
  },
  rate: {
    fontSize: 13,
    fontWeight: "800",
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    fontSize: 11,
    fontWeight: "500",
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  allergyPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  allergyText: {
    fontSize: 11,
    fontWeight: "700",
  },
  docPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  docText: {
    fontSize: 11,
    fontWeight: "700",
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
  },
  declineBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  declineText: {
    fontSize: 12,
    fontWeight: "700",
  },
  confirmBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: RADII.md,
  },
  confirmText: {
    fontSize: 13,
    fontWeight: "700",
  },
  jumpBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    borderRadius: RADII.md,
  },
  jumpOutline: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  jumpText: {
    fontSize: 12,
    fontWeight: "700",
  },
  removeDeclinedBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  removeDeclinedText: {
    fontSize: 12,
    fontWeight: "700",
  },
});
