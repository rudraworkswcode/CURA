import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import {
  Activity,
  AlertTriangle,
  Lock,
  ShieldCheck,
  TrendingUp,
  Unlock,
} from "lucide-react-native";
import { curaApi, CuraApiError } from "../api/client";
import { PatientContextStrip } from "../components/PatientContextStrip";
import { SosLockedOverlay } from "../components/SosLockedOverlay";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";
import {
  DriftEvaluateResponse,
  VitalsHistoryResponse,
  VitalsLogCreateResponse,
} from "../types/cura";

export function VitalsDriftScreen() {
  const navigation = useNavigation<{ navigate: (name: string) => void }>();
  const { colors } = useTheme();
  const {
    activeRole,
    selectedPatient,
    activeNurse,
    activeCaregiver,
    refreshKey,
    isEmergencyLocked,
    markPatientDosageLocked,
    notifyDataMutated,
    refreshPatients,
  } = useNurse();
  const isCaregiver = activeRole === "caregiver";
  const patientId = selectedPatient?.id || "";

  const [data, setData] = useState<VitalsHistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    systolic_bp: "",
    diastolic_bp: "",
    fasting_glucose_mg_dl: "",
    spo2_percent: "",
    med_stock_days_remaining: "",
    notes: "",
  });
  const [lastResult, setLastResult] = useState<VitalsLogCreateResponse | null>(null);
  const [driftResult, setDriftResult] = useState<DriftEvaluateResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [driftBusy, setDriftBusy] = useState(false);
  const [error, setError] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const reqSeqRef = useRef(0);

  const loadVitals = useCallback(async () => {
    if (!patientId) return;
    const seq = ++reqSeqRef.current;
    setLoading(true);
    try {
      const res = await curaApi.getVitals(patientId, 14);
      if (seq !== reqSeqRef.current) return;
      setData(res);
      if (res.dosage_locked) {
        markPatientDosageLocked(patientId, res.dosage_lock_reason);
      }
      setError("");
      setErrorCode("");
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setError(err instanceof Error ? err.message : "Load failed");
      setErrorCode(err instanceof CuraApiError ? err.errorCode : "");
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [patientId, markPatientDosageLocked]);

  useEffect(() => {
    if (!isEmergencyLocked) {
      setLastResult((prev) => (prev?.dosage_locked ? null : prev));
      setData((prev) =>
        prev?.dosage_locked
          ? { ...prev, dosage_locked: false, dosage_lock_reason: null }
          : prev
      );
    }
  }, [isEmergencyLocked]);

  useEffect(() => {
    setData(null);
    setLastResult(null);
    setDriftResult(null);
    setError("");
    setErrorCode("");
    loadVitals();
  }, [patientId, loadVitals]);

  useEffect(() => {
    if (refreshKey > 0) loadVitals();
  }, [refreshKey, loadVitals]);

  useFocusEffect(
    useCallback(() => {
      loadVitals();
      refreshPatients(patientId || null, true);
    }, [loadVitals, refreshPatients, patientId])
  );

  async function handleLogSubmit() {
    if (!selectedPatient) return;
    const sys = Number(form.systolic_bp);
    const dia = Number(form.diastolic_bp);
    const glu = Number(form.fasting_glucose_mg_dl);
    const spo2 = Number(form.spo2_percent);
    const stock = Number(form.med_stock_days_remaining);

    if (
      !form.systolic_bp.trim() ||
      !form.diastolic_bp.trim() ||
      !form.fasting_glucose_mg_dl.trim() ||
      !form.spo2_percent.trim() ||
      !form.med_stock_days_remaining.trim() ||
      [sys, dia, glu, spo2, stock].some((n) => Number.isNaN(n))
    ) {
      setError("Fill all 5 fields");
      setErrorCode("VALIDATION_ERROR");
      return;
    }

    setBusy(true);
    setError("");
    setErrorCode("");
    try {
      const res = await curaApi.logVitals(selectedPatient.id, {
        logged_by_role: isCaregiver ? "caregiver" : "nurse",
        logged_by_name: isCaregiver
          ? activeCaregiver?.name || selectedPatient.caregiver_name
          : activeNurse?.name || "Kavita Rao, RN",
        systolic_bp: sys,
        diastolic_bp: dia,
        fasting_glucose_mg_dl: glu,
        spo2_percent: spo2,
        med_stock_days_remaining: stock,
        notes: form.notes.trim() || null,
      });
      setLastResult(res);
      if (res.dosage_locked) {
        markPatientDosageLocked(selectedPatient.id, res.dosage_lock_reason);
      }
      await loadVitals();
      await refreshPatients(selectedPatient.id, false);
      notifyDataMutated(selectedPatient.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Log failed");
      setErrorCode(err instanceof CuraApiError ? err.errorCode : "");
    } finally {
      setBusy(false);
    }
  }

  // Caregiver web portal parity: Doctor Override dosage unlock (NEVER rendered in Nurse view)
  function confirmCaregiverDoctorUnlock() {
    if (!isCaregiver || !selectedPatient || !data?.sliding_scale_rules) return;
    Alert.alert(
      "Doctor Override",
      `Clear dosage lock for ${selectedPatient.full_name} per ${selectedPatient.doctor_name}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear Lock",
          style: "destructive",
          onPress: async () => {
            if (!data?.sliding_scale_rules) return;
            setBusy(true);
            setError("");
            try {
              await curaApi.updateSlidingScale(selectedPatient.id, {
                approved_by_doctor:
                  data.sliding_scale_rules.approved_by_doctor || selectedPatient.doctor_name,
                unlock_dosage: true,
                rules_json: data.sliding_scale_rules.rules_json,
              });
              await loadVitals();
              await refreshPatients(selectedPatient.id, false);
              notifyDataMutated(selectedPatient.id);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Unlock failed");
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  }

  async function handleDriftCheck() {
    if (!selectedPatient) return;
    setDriftBusy(true);
    setError("");
    setErrorCode("");
    try {
      const res = await curaApi.evaluateDrift(selectedPatient.id, 10);
      setDriftResult(res);
      notifyDataMutated(selectedPatient.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Drift failed");
      setErrorCode(err instanceof CuraApiError ? err.errorCode : "");
    } finally {
      setDriftBusy(false);
    }
  }

  // Nurse view: lock screen completely whenever SOS is triggered OR dosage safety lock is active
  if (!isCaregiver && (isEmergencyLocked || data?.dosage_locked)) {
    return <SosLockedOverlay onOpenSOS={() => navigation.navigate("SOS")} />;
  }

  if (!selectedPatient) {
    return (
      <View style={[styles.emptyCenter, { backgroundColor: colors.surface }]}>
        <Text style={[styles.emptyText, { color: colors.muted }]}>Select patient</Text>
      </View>
    );
  }

  const danger = data?.sliding_scale_rules?.rules_json?.danger_thresholds;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => {
            loadVitals();
            refreshPatients(patientId, true);
          }}
          tintColor={colors.primary}
        />
      }
    >
      {!isCaregiver && (
        <PatientContextStrip
          showCaregiverLedNotice
          onOpenCareRequests={() => navigation.navigate("Requests")}
        />
      )}

      {/* Vitals Input */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.titleRow}>
          <Activity size={16} color={colors.primary} />
          <Text style={[styles.cardTitle, { color: colors.ink }]}>
            {isCaregiver ? "Home Vitals" : "Vitals"}
          </Text>
        </View>

        <View style={styles.inputGrid}>
          {[
            { key: "systolic_bp" as const, label: "Sys" },
            { key: "diastolic_bp" as const, label: "Dia" },
            { key: "fasting_glucose_mg_dl" as const, label: "Glu" },
            { key: "spo2_percent" as const, label: "SpO2" },
            { key: "med_stock_days_remaining" as const, label: "Stock" },
          ].map((item) => (
            <TextInput
              key={item.key}
              value={form[item.key]}
              onChangeText={(v) => setForm((f) => ({ ...f, [item.key]: v }))}
              placeholder={item.label}
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              style={[
                styles.gridInput,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.ink,
                },
              ]}
            />
          ))}
        </View>

        <TextInput
          value={form.notes}
          onChangeText={(v) => setForm((f) => ({ ...f, notes: v }))}
          placeholder="Notes"
          placeholderTextColor={colors.muted}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.ink,
            },
          ]}
        />

        <View style={styles.btnRow}>
          {!isCaregiver && (
            <Pressable
              onPress={() =>
                setForm({
                  systolic_bp: "186",
                  diastolic_bp: "114",
                  fasting_glucose_mg_dl: "215",
                  spo2_percent: "96",
                  med_stock_days_remaining: "5",
                  notes: "Danger test",
                })
              }
              style={[
                styles.dangerPrefill,
                { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
              ]}
            >
              <AlertTriangle size={13} color={colors.danger} />
              <Text style={[styles.dangerPrefillText, { color: colors.danger }]}>
                Danger
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={handleLogSubmit}
            disabled={busy}
            style={[
              styles.submitBtn,
              { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 },
            ]}
          >
            {busy && <ActivityIndicator size="small" color={colors.white} />}
            <Text style={[styles.submitBtnText, { color: colors.white }]}>
              {isCaregiver ? "Log Home Vitals" : "Log"}
            </Text>
          </Pressable>
        </View>

        {Boolean(error) && (
          <View
            style={[
              styles.errorBox,
              { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
            ]}
          >
            <Text style={[styles.errorText, { color: colors.dangerText }]}>{error}</Text>
            {errorCode === "NURSE_MODE_DISABLED" && (
              <Pressable
                onPress={() => navigation.navigate("Requests")}
                style={[styles.inlineBtn, { backgroundColor: colors.danger }]}
              >
                <Text style={[styles.inlineBtnText, { color: colors.white }]}>
                  Requests
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {lastResult && (
          <View
            style={[
              styles.resultBox,
              {
                backgroundColor: lastResult.dosage_locked
                  ? colors.dangerSoft
                  : colors.safeSoft,
                borderColor: lastResult.dosage_locked
                  ? colors.dangerBorder
                  : colors.safeBorder,
              },
            ]}
          >
            <View style={styles.resultHeader}>
              {lastResult.dosage_locked ? (
                <Lock size={14} color={colors.danger} />
              ) : (
                <ShieldCheck size={14} color={colors.safe} />
              )}
              <Text
                style={[
                  styles.resultTitle,
                  {
                    color: lastResult.dosage_locked
                      ? colors.dangerText
                      : colors.safeText,
                  },
                ]}
              >
                {lastResult.vitals_log.matched_rule_label}
              </Text>
            </View>
            <Text
              style={[
                styles.resultBody,
                {
                  color: lastResult.dosage_locked ? colors.dangerText : colors.safeText,
                },
              ]}
              numberOfLines={2}
            >
              {lastResult.vitals_log.dosage_instruction}
            </Text>
          </View>
        )}
      </View>

      {/* Guardrails & Drift (Nurse unlock removed — SOS page only; Caregiver matches web override) */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        {danger && (
          <View style={styles.chipRow}>
            <View
              style={[
                styles.chip,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.chipText, { color: colors.ink }]}>
                BP ≥{danger.max_systolic_bp}/{danger.max_diastolic_bp}
              </Text>
            </View>
            <View
              style={[
                styles.chip,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.chipText, { color: colors.ink }]}>
                Glu {danger.min_fasting_glucose}–{danger.max_fasting_glucose}
              </Text>
            </View>
            <View
              style={[
                styles.chip,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.chipText, { color: colors.ink }]}>
                SpO2 &lt;{danger.min_spo2_percent}%
              </Text>
            </View>
          </View>
        )}

        {isCaregiver && (data?.dosage_locked || selectedPatient.dosage_locked) && (
          <Pressable
            onPress={confirmCaregiverDoctorUnlock}
            disabled={busy}
            style={[
              styles.submitBtn,
              { backgroundColor: "#b91c1c", opacity: busy ? 0.6 : 1 },
            ]}
          >
            <Unlock size={14} color={colors.white} />
            <Text style={[styles.submitBtnText, { color: colors.white }]}>
              Doctor Override: Clear Dosage Lock
            </Text>
          </Pressable>
        )}

        <Pressable
          onPress={handleDriftCheck}
          disabled={driftBusy}
          style={[
            styles.driftBtn,
            {
              borderColor: colors.primary,
              backgroundColor: colors.primarySoft,
              opacity: driftBusy ? 0.6 : 1,
            },
          ]}
        >
          {driftBusy ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <TrendingUp size={14} color={colors.primary} />
          )}
          <Text style={[styles.driftBtnText, { color: colors.primary }]}>
            10-Day Drift
          </Text>
        </Pressable>

        {driftResult && (
          <View
            style={[
              styles.driftBox,
              {
                backgroundColor: driftResult.upward_drift_detected
                  ? colors.warnSoft
                  : colors.safeSoft,
                borderColor: driftResult.upward_drift_detected
                  ? colors.warnBorder
                  : colors.safeBorder,
              },
            ]}
          >
            <Text
              style={[
                styles.driftStatus,
                {
                  color: driftResult.upward_drift_detected
                    ? colors.warnText
                    : colors.safeText,
                },
              ]}
            >
              {driftResult.status.replace(/_/g, " ").toUpperCase()}
            </Text>
            {driftResult.metrics && (
              <Text
                style={[
                  styles.driftMeta,
                  {
                    color: driftResult.upward_drift_detected
                      ? colors.warnText
                      : colors.safeText,
                  },
                ]}
              >
                BP {driftResult.metrics.systolic_bp_slope_per_day}/d · Glu{" "}
                {driftResult.metrics.fasting_glucose_slope_per_day}/d
              </Text>
            )}
          </View>
        )}
      </View>

      {/* Vitals History */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.headerRow}>
          <Text style={[styles.cardTitle, { color: colors.ink }]}>
            History ({(data?.logs || []).length})
          </Text>
          {loading && <ActivityIndicator size="small" color={colors.primary} />}
        </View>

        {!data && loading ? (
          <ActivityIndicator color={colors.primary} style={{ paddingVertical: 10 }} />
        ) : (data?.logs || []).length === 0 ? (
          <Text style={[styles.emptyText, { color: colors.muted }]}>No readings</Text>
        ) : (
          (data?.logs || []).map((log) => {
            const bg =
              log.evaluation_status === "danger_locked"
                ? colors.dangerSoft
                : log.evaluation_status === "adjust_per_scale"
                ? colors.warnSoft
                : colors.safeSoft;
            const fg =
              log.evaluation_status === "danger_locked"
                ? colors.dangerText
                : log.evaluation_status === "adjust_per_scale"
                ? colors.warnText
                : colors.safeText;

            return (
              <View
                key={log.id}
                style={[
                  styles.logRow,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.logTop}>
                  <Text style={[styles.metricMain, { color: colors.ink }]}>
                    {log.systolic_bp}/{log.diastolic_bp} · {log.fasting_glucose_mg_dl} ·{" "}
                    {log.spo2_percent}% · {log.med_stock_days_remaining}d
                  </Text>
                  <Text style={[styles.logDate, { color: colors.muted }]}>
                    {new Date(log.recorded_at).toLocaleDateString()}
                  </Text>
                </View>

                <Text style={[styles.logDate, { color: colors.muted }]}>
                  {log.logged_by_name} ({log.logged_by_role})
                </Text>

                <View style={[styles.rulePill, { backgroundColor: bg }]}>
                  <Text style={[styles.ruleText, { color: fg }]} numberOfLines={1}>
                    {log.matched_rule_label}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>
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
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 12,
    gap: 9,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  inputGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  gridInput: {
    width: "30%",
    flexGrow: 1,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  input: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  btnRow: {
    flexDirection: "row",
    gap: 8,
  },
  dangerPrefill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  dangerPrefillText: {
    fontSize: 12,
    fontWeight: "700",
  },
  submitBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADII.md,
  },
  submitBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 9,
    gap: 8,
  },
  errorText: {
    fontSize: 12,
    flex: 1,
  },
  inlineBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  inlineBtnText: {
    fontSize: 11,
    fontWeight: "700",
  },
  resultBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
    gap: 4,
  },
  resultHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  resultTitle: {
    fontSize: 12,
    fontWeight: "800",
    flex: 1,
  },
  resultBody: {
    fontSize: 11,
    lineHeight: 16,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 11,
    fontWeight: "600",
  },
  driftBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: RADII.md,
    borderWidth: 1.5,
  },
  driftBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  driftBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 9,
    gap: 8,
  },
  driftStatus: {
    fontSize: 11,
    fontWeight: "800",
  },
  driftMeta: {
    fontSize: 11,
    fontWeight: "600",
  },
  logRow: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 9,
    gap: 5,
  },
  logTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  metricMain: {
    fontSize: 12,
    fontWeight: "700",
  },
  logDate: {
    fontSize: 11,
  },
  rulePill: {
    alignSelf: "flex-start",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  ruleText: {
    fontSize: 10,
    fontWeight: "700",
  },
});
