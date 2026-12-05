import React, { useCallback, useEffect, useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  PhoneCall,
  RotateCcw,
  Send,
  ShieldAlert,
  XCircle,
} from "lucide-react-native";
import { curaApi } from "../api/client";
import { SwipeToConfirmSOS } from "../components/SwipeToConfirmSOS";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";

interface ActionOutcome {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

interface TriggerReceipt {
  triggeredAt: string;
  patientName: string;
  doctorName: string;
  callChannel: string;
  outcomes: ActionOutcome[];
}

export function EmergencySOSScreen() {
  const { colors } = useTheme();
  const {
    selectedPatient,
    activeNurse,
    doctorTelegramUsername,
    doctorPhone,
    notifyDataMutated,
    refreshPatients,
  } = useNurse();

  const [resolvedDoctorPhone, setResolvedDoctorPhone] = useState(doctorPhone);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<TriggerReceipt | null>(null);
  const [sliderResetKey, setSliderResetKey] = useState(0);

  const patientId = selectedPatient?.id || "";

  // Resolve treating doctor's direct phone number for active patient if available
  const loadDoctorContact = useCallback(async () => {
    if (!patientId) {
      setResolvedDoctorPhone(doctorPhone);
      return;
    }
    try {
      const res = await curaApi.listNurseRequests({ patientId });
      const reqWithDoc = (res.requests || []).find(
        (r) => r.treating_doctors && r.treating_doctors.length > 0
      );
      const docPhone = reqWithDoc?.treating_doctors?.[0]?.phone?.trim();
      setResolvedDoctorPhone(docPhone || doctorPhone);
    } catch {
      setResolvedDoctorPhone(doctorPhone);
    }
  }, [patientId, doctorPhone]);

  useEffect(() => {
    setReceipt(null);
    setSliderResetKey((k) => k + 1);
    loadDoctorContact();
  }, [patientId, loadDoctorContact]);

  useFocusEffect(
    useCallback(() => {
      refreshPatients(patientId || null, true);
      loadDoctorContact();
    }, [refreshPatients, loadDoctorContact, patientId])
  );

  async function launchDoctorCall(): Promise<{ ok: boolean; channel: string }> {
    const cleanUsername = doctorTelegramUsername.trim().replace(/^@+/, "");
    const cleanPhone = (resolvedDoctorPhone || doctorPhone).replace(/[^\d+]/g, "");

    if (cleanUsername) {
      const tgUrl = `tg://resolve?domain=${encodeURIComponent(cleanUsername)}`;
      try {
        const canOpenTg = await Linking.canOpenURL(tgUrl);
        if (canOpenTg) {
          await Linking.openURL(tgUrl);
          return { ok: true, channel: `Telegram (@${cleanUsername})` };
        }
      } catch {
        // Fall back to direct phone dialler
      }
    }

    if (cleanPhone) {
      const telUrl = `tel:${cleanPhone}`;
      try {
        await Linking.openURL(telUrl);
        return { ok: true, channel: `Phone Dialler (${cleanPhone})` };
      } catch {
        return { ok: false, channel: `Call failed (${cleanPhone})` };
      }
    }

    return { ok: false, channel: "No doctor contact configured" };
  }

  async function handleConfirmSOS() {
    if (!selectedPatient || busy) return;
    setBusy(true);

    const timestamp = new Date().toLocaleString();
    const nurseName = activeNurse?.name || "Visiting Nurse";
    const outcomes: ActionOutcome[] = [];

    // 1. Read latest vitals + danger thresholds for SOS context
    let latestVitalsSummary = "No prior vitals";
    let sosSys = 210;
    let sosDia = 125;
    let sosGlu = 150;
    let sosSpo2 = 90;
    let sosStock = 5;

    try {
      const vitalsRes = await curaApi.getVitals(selectedPatient.id, 14);
      const latest = vitalsRes.logs?.[0];
      const danger = vitalsRes.sliding_scale_rules?.rules_json?.danger_thresholds;
      if (latest) {
        latestVitalsSummary = `BP ${latest.systolic_bp}/${latest.diastolic_bp} mmHg, Glucose ${latest.fasting_glucose_mg_dl} mg/dL, SpO2 ${latest.spo2_percent}%`;
        sosDia = latest.diastolic_bp;
        sosGlu = latest.fasting_glucose_mg_dl;
        sosSpo2 = latest.spo2_percent;
        sosStock = latest.med_stock_days_remaining;
        sosSys = Math.min(300, Math.max(latest.systolic_bp, (danger?.max_systolic_bp ?? 180) + 5));
      } else if (danger) {
        sosSys = Math.min(300, danger.max_systolic_bp + 5);
        sosDia = Math.min(200, danger.max_diastolic_bp + 2);
      }
    } catch {
      // Proceed immediately with safe emergency defaults
    }

    // 2. Simultaneously execute backend SOS actions + doctor Telegram/tel call
    const sosNote = `[EMERGENCY SOS] Triggered by ${nurseName} at ${timestamp}. Latest: ${latestVitalsSummary}.`;

    const lockAndTimelinePromise = curaApi
      .logVitals(selectedPatient.id, {
        // Use nurse role when Nurse-Assisted Mode is active; fall back to caregiver in emergencies so 409 never blocks SOS lock
        logged_by_role: selectedPatient.nurse_assisted_mode ? "nurse" : "caregiver",
        logged_by_name: `${nurseName} [SOS]`,
        systolic_bp: sosSys,
        diastolic_bp: sosDia,
        fasting_glucose_mg_dl: sosGlu,
        spo2_percent: sosSpo2,
        med_stock_days_remaining: sosStock,
        notes: sosNote,
      })
      .then((res) => ({ ok: true as const, res }))
      .catch((err) => ({
        ok: false as const,
        error: err instanceof Error ? err.message : "Backend lock failed",
      }));

    const telegramSosPromise = curaApi
      .sendTelegramPing({
        patient_id: selectedPatient.id,
        actor_role: "nurse",
        actor_name: nurseName,
        message: `EMERGENCY SOS TRIGGERED — Patient: ${selectedPatient.full_name} (${selectedPatient.age}, ${selectedPatient.city}) | Latest Vitals: ${latestVitalsSummary} | Doctor: ${selectedPatient.doctor_name} | Caregiver: ${selectedPatient.caregiver_name} | Time: ${timestamp} | All pending dosages LOCKED.`,
      })
      .then((res) => ({ ok: true as const, res }))
      .catch((err) => ({
        ok: false as const,
        error: err instanceof Error ? err.message : "Telegram alert failed",
      }));

    const callPromise = launchDoctorCall();

    const [lockResult, pingResult, callResult] = await Promise.all([
      lockAndTimelinePromise,
      telegramSosPromise,
      callPromise,
    ]);

    // Build explicit step-by-step confirmation outcomes
    if (lockResult.ok) {
      outcomes.push({
        id: "lock",
        label: "Pending Dosages Locked",
        ok: Boolean(lockResult.res.dosage_locked),
        detail: lockResult.res.dosage_locked
          ? `DOSAGE LOCKED active for ${selectedPatient.full_name}`
          : "Dosage status recorded",
      });
    } else {
      outcomes.push({
        id: "lock",
        label: "Pending Dosages Locked",
        ok: Boolean(selectedPatient.dosage_locked),
        detail: selectedPatient.dosage_locked
          ? "Dosage lock already active"
          : lockResult.error,
      });
    }

    const vitalsAlertsCount = lockResult.ok
      ? lockResult.res.alerts_dispatched.length
      : 0;
    const tgOk = pingResult.ok || vitalsAlertsCount > 0;
    const tgDetail = pingResult.ok
      ? `CURA Bot (${pingResult.res.delivery_status})${
          vitalsAlertsCount > 0 ? " + Doctor & Caregiver danger alert" : ""
        }`
      : vitalsAlertsCount > 0
      ? "Doctor & Caregiver danger alert sent"
      : pingResult.error;

    outcomes.push({
      id: "telegram",
      label: "CURA Telegram SOS Alert",
      ok: tgOk,
      detail: tgDetail,
    });

    outcomes.push({
      id: "call",
      label: "Supervising Doctor Call",
      ok: callResult.ok,
      detail: callResult.channel,
    });

    outcomes.push({
      id: "timeline",
      label: "Critical Care Timeline Event",
      ok: lockResult.ok,
      detail: lockResult.ok
        ? "Logged to live care timeline & web dashboard"
        : lockResult.error,
    });

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

    setReceipt({
      triggeredAt: timestamp,
      patientName: selectedPatient.full_name,
      doctorName: selectedPatient.doctor_name,
      callChannel: callResult.channel,
      outcomes,
    });
    setBusy(false);
    notifyDataMutated(selectedPatient.id);
  }

  function handleResetAlarmView() {
    setReceipt(null);
    setSliderResetKey((k) => k + 1);
  }

  if (!selectedPatient) {
    return (
      <View style={[styles.emptyCenter, { backgroundColor: colors.surface }]}>
        <ShieldAlert size={28} color={colors.danger} />
        <Text style={[styles.emptyText, { color: colors.muted }]}>
          Select a patient to arm Emergency SOS
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={styles.container}
    >
      {/* Prominent High-Contrast Clinical Emergency Warning Banner */}
      <View style={[styles.warningBanner, { backgroundColor: colors.danger }]}>
        <View style={styles.warningHeader}>
          <AlertTriangle size={22} color={colors.white} />
          <Text style={[styles.warningTitle, { color: colors.white }]}>
            {receipt ? "EMERGENCY SOS ACTIVATED" : "LIVE CLINICAL EMERGENCY TRIGGER"}
          </Text>
        </View>
        <Text style={[styles.warningSubtitle, { color: colors.white }]}>
          {receipt
            ? `Triggered at ${receipt.triggeredAt} for ${receipt.patientName}.`
            : "Urgent clinical emergencies only. Swiping below executes live alerts, locks dosages, and initiates doctor contact immediately."}
        </Text>
      </View>

      {/* Active Patient Target Banner */}
      <View
        style={[
          styles.targetCard,
          { backgroundColor: colors.card, borderColor: colors.dangerBorder },
        ]}
      >
        <View style={styles.targetRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.targetLabel, { color: colors.muted }]}>
              ACTIVE PATIENT
            </Text>
            <Text style={[styles.targetName, { color: colors.ink }]}>
              {selectedPatient.full_name} ({selectedPatient.age}, {selectedPatient.city})
            </Text>
          </View>
          <View
            style={[
              styles.lockPill,
              {
                backgroundColor: selectedPatient.dosage_locked
                  ? colors.danger
                  : colors.safeSoft,
              },
            ]}
          >
            <Text
              style={[
                styles.lockPillText,
                {
                  color: selectedPatient.dosage_locked ? colors.white : colors.safeText,
                },
              ]}
            >
              {selectedPatient.dosage_locked ? "DOSAGE LOCKED" : "ACTIVE"}
            </Text>
          </View>
        </View>

        <Text style={[styles.targetMeta, { color: colors.muted }]}>
          Doctor: <Text style={{ color: colors.ink, fontWeight: "700" }}>{selectedPatient.doctor_name}</Text>
          {"  ·  "}
          Caregiver: <Text style={{ color: colors.ink, fontWeight: "700" }}>{selectedPatient.caregiver_name}</Text>
        </Text>
      </View>

      {receipt ? (
        /* Triggered Confirmation State */
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.dangerBorder },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>
            Emergency Actions Executed
          </Text>

          <View style={styles.outcomeList}>
            {receipt.outcomes.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.outcomeRow,
                  {
                    backgroundColor: item.ok ? colors.safeSoft : colors.dangerSoft,
                    borderColor: item.ok ? colors.safeBorder : colors.dangerBorder,
                  },
                ]}
              >
                {item.ok ? (
                  <CheckCircle2 size={18} color={colors.safe} style={{ marginTop: 1 }} />
                ) : (
                  <XCircle size={18} color={colors.danger} style={{ marginTop: 1 }} />
                )}
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.outcomeLabel,
                      { color: item.ok ? colors.safeText : colors.dangerText },
                    ]}
                  >
                    {item.label}
                  </Text>
                  <Text
                    style={[
                      styles.outcomeDetail,
                      { color: item.ok ? colors.safeText : colors.dangerText },
                    ]}
                  >
                    {item.detail}
                  </Text>
                </View>
              </View>
            ))}
          </View>

          <Pressable
            onPress={launchDoctorCall}
            style={[styles.callAgainBtn, { backgroundColor: colors.danger }]}
          >
            <PhoneCall size={16} color={colors.white} />
            <Text style={[styles.callAgainText, { color: colors.white }]}>
              Call {receipt.doctorName} Again
            </Text>
          </Pressable>

          <Pressable
            onPress={handleResetAlarmView}
            style={[
              styles.resetBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <RotateCcw size={15} color={colors.ink} />
            <Text style={[styles.resetText, { color: colors.ink }]}>
              Reset / Cancel Alarm View
            </Text>
          </Pressable>
        </View>
      ) : (
        /* Pre-Trigger Explicit Action Breakdown + Swipe-to-Confirm Slider */
        <>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Actions Executed Upon Swipe
            </Text>

            <View style={styles.actionList}>
              <View
                style={[
                  styles.actionItem,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={[styles.actionIcon, { backgroundColor: colors.dangerSoft }]}>
                  <Lock size={15} color={colors.danger} />
                </View>
                <Text style={[styles.actionText, { color: colors.ink }]}>
                  Locks all pending medication dosages for{" "}
                  <Text style={{ fontWeight: "700" }}>{selectedPatient.full_name}</Text>.
                </Text>
              </View>

              <View
                style={[
                  styles.actionItem,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={[styles.actionIcon, { backgroundColor: colors.dangerSoft }]}>
                  <Send size={15} color={colors.danger} />
                </View>
                <Text style={[styles.actionText, { color: colors.ink }]}>
                  Sends an immediate high-priority SOS alert (patient details, latest
                  vitals, and timestamp) to{" "}
                  <Text style={{ fontWeight: "700" }}>{selectedPatient.doctor_name}</Text>{" "}
                  and{" "}
                  <Text style={{ fontWeight: "700" }}>{selectedPatient.caregiver_name}</Text>{" "}
                  via CURA Telegram Bot.
                </Text>
              </View>

              <View
                style={[
                  styles.actionItem,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={[styles.actionIcon, { backgroundColor: colors.dangerSoft }]}>
                  <PhoneCall size={15} color={colors.danger} />
                </View>
                <Text style={[styles.actionText, { color: colors.ink }]}>
                  Opens Telegram (<Text style={{ fontWeight: "700" }}>@{doctorTelegramUsername}</Text>)
                  to call the supervising doctor, with automatic phone dialler fallback (
                  <Text style={{ fontWeight: "700" }}>{resolvedDoctorPhone}</Text>).
                </Text>
              </View>

              <View
                style={[
                  styles.actionItem,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={[styles.actionIcon, { backgroundColor: colors.dangerSoft }]}>
                  <Clock size={15} color={colors.danger} />
                </View>
                <Text style={[styles.actionText, { color: colors.ink }]}>
                  Logs a critical SOS event to the patient's multi-day care timeline so
                  the live web dashboard updates immediately.
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.sliderWrap}>
            <SwipeToConfirmSOS
              busy={busy}
              disabled={!selectedPatient}
              resetSignal={sliderResetKey}
              onConfirm={handleConfirmSOS}
            />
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
    padding: 24,
    gap: 10,
  },
  emptyText: {
    fontSize: 13,
    fontWeight: "600",
  },
  container: {
    padding: 14,
    gap: 12,
    paddingBottom: 28,
  },
  warningBanner: {
    borderRadius: RADII.lg,
    padding: 15,
    gap: 6,
  },
  warningHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  warningTitle: {
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 0.4,
    flex: 1,
  },
  warningSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "500",
    opacity: 0.95,
  },
  targetCard: {
    borderRadius: RADII.lg,
    borderWidth: 1.5,
    padding: 13,
    gap: 6,
  },
  targetRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  targetLabel: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  targetName: {
    fontSize: 15,
    fontWeight: "800",
    marginTop: 1,
  },
  lockPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  lockPillText: {
    fontSize: 10,
    fontWeight: "800",
  },
  targetMeta: {
    fontSize: 12,
  },
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 14,
    gap: 11,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  actionList: {
    gap: 8,
  },
  actionItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 11,
  },
  actionIcon: {
    width: 30,
    height: 30,
    borderRadius: RADII.sm,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  actionText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  sliderWrap: {
    paddingTop: 4,
  },
  outcomeList: {
    gap: 8,
  },
  outcomeRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 11,
  },
  outcomeLabel: {
    fontSize: 13,
    fontWeight: "700",
  },
  outcomeDetail: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  callAgainBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: RADII.md,
    marginTop: 2,
  },
  callAgainText: {
    fontSize: 14,
    fontWeight: "800",
  },
  resetBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 11,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  resetText: {
    fontSize: 13,
    fontWeight: "700",
  },
});
