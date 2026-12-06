import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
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
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Star,
  Stethoscope,
  X,
  XCircle,
} from "lucide-react-native";
import { curaApi } from "../api/client";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";
import {
  CaregiverTabParamList,
  NurseClinic,
  NurseHireRequestRecord,
  TreatingDoctorContact,
} from "../types/cura";

type Props = BottomTabScreenProps<CaregiverTabParamList, "HireNurse">;

const SPECIALIZATIONS = [
  "Elderly Care",
  "Chronic Care",
  "Post-Op Recovery",
  "Palliative Care",
] as const;
const SHIFT_TYPES = [
  "Scheduled Visiting Nurse",
  "24/7 Live-In Nurse",
] as const;
const LOCALITIES = [
  "Indiranagar",
  "Koramangala",
  "Jayanagar",
  "HSR Layout",
  "Malleswaram",
] as const;

export function HireNurseScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const {
    selectedPatient,
    activeCaregiver,
    refreshKey,
    notifyDataMutated,
    refreshPatients,
  } = useNurse();

  const patientId = selectedPatient?.id || "";

  const [clinics, setClinics] = useState<NurseClinic[]>([]);
  const [requests, setRequests] = useState<NurseHireRequestRecord[]>([]);
  const [searchText, setSearchText] = useState("");
  const [specFilter, setSpecFilter] = useState("");
  const [shiftFilter, setShiftFilter] = useState("");
  const [localityFilter, setLocalityFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [modeBusy, setModeBusy] = useState(false);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  // Request Modal state
  const [activeClinic, setActiveClinic] = useState<NurseClinic | null>(null);
  const [selectedNurseId, setSelectedNurseId] = useState("");
  const [specialization, setSpecialization] = useState<string>("Elderly Care");
  const [shiftType, setShiftType] = useState<
    "Scheduled Visiting Nurse" | "24/7 Live-In Nurse"
  >("Scheduled Visiting Nurse");
  const [locality, setLocality] = useState<string>("Indiranagar");
  const [startDate, setStartDate] = useState(
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  const [careNotes, setCareNotes] = useState("");
  const [doctors, setDoctors] = useState<TreatingDoctorContact[]>([]);
  const [newDocName, setNewDocName] = useState("");
  const [newDocSpec, setNewDocSpec] = useState("");
  const [newDocPhone, setNewDocPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState("");

  const reqSeqRef = useRef(0);

  const loadClinics = useCallback(async () => {
    try {
      const res = await curaApi.listBengaluruClinics({
        q: searchText,
        specialization: specFilter,
        shiftType: shiftFilter,
        locality: localityFilter,
      });
      setClinics(res.clinics || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load clinics");
    }
  }, [searchText, specFilter, shiftFilter, localityFilter]);

  const loadRequests = useCallback(async () => {
    if (!patientId) return;
    const seq = ++reqSeqRef.current;
    setLoading(true);
    try {
      const res = await curaApi.listNurseRequests({ patientId });
      if (seq !== reqSeqRef.current) return;
      setRequests(res.requests || []);
      setError("");
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to load requests");
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [patientId]);

  useEffect(() => {
    loadClinics();
  }, [loadClinics]);

  useEffect(() => {
    setError("");
    loadRequests();
  }, [patientId, refreshKey, loadRequests]);

  useFocusEffect(
    useCallback(() => {
      loadClinics();
      loadRequests();
      refreshPatients(patientId || null, true);
    }, [loadClinics, loadRequests, refreshPatients, patientId])
  );

  function openBookingModal(clinic: NurseClinic) {
    if (!selectedPatient) return;
    setActiveClinic(clinic);
    setSelectedNurseId(clinic.nurses[0]?.id || "");
    setSpecialization(clinic.specializations[0] || "Elderly Care");
    const firstShift =
      clinic.shift_types[0] === "24/7 Live-In Nurse"
        ? "24/7 Live-In Nurse"
        : "Scheduled Visiting Nurse";
    setShiftType(firstShift);
    setLocality(clinic.localities[0] || "Indiranagar");
    setStartDate(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    setCareNotes(
      `BP & glucose checks for ${selectedPatient.full_name}; allergies: ${
        selectedPatient.allergies.join(", ") || "none"
      }.`
    );
    setDoctors([
      {
        name: selectedPatient.doctor_name,
        specialty: "Supervising Physician",
        phone: "+91 98450 44110",
      },
    ]);
    setNewDocName("");
    setNewDocSpec("");
    setNewDocPhone("");
    setError("");
  }

  function handleAddDoctor() {
    if (!newDocName.trim() || !newDocSpec.trim() || !newDocPhone.trim()) return;
    setDoctors((prev) => [
      ...prev,
      {
        name: newDocName.trim(),
        specialty: newDocSpec.trim(),
        phone: newDocPhone.trim(),
      },
    ]);
    setNewDocName("");
    setNewDocSpec("");
    setNewDocPhone("");
  }

  async function handleSubmitRequest() {
    if (!selectedPatient || !activeClinic || !selectedNurseId || submitting) return;
    setSubmitting(true);
    setError("");
    setBanner("");
    try {
      const created = await curaApi.createNurseRequest({
        patient_id: selectedPatient.id,
        clinic_id: activeClinic.id,
        nurse_id: selectedNurseId,
        caregiver_name: activeCaregiver?.name || selectedPatient.caregiver_name,
        specialization,
        shift_type: shiftType,
        locality,
        start_date: startDate.trim() || new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        care_notes: careNotes.trim(),
        treating_doctors: doctors,
      });
      setActiveClinic(null);
      setBanner(`Request sent to ${created.clinic_name} (${created.nurse_name}).`);
      await loadRequests();
      notifyDataMutated(selectedPatient.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelRequest(requestId: string) {
    if (!selectedPatient) return;
    setCancellingId(requestId);
    setError("");
    try {
      await curaApi.respondNurseRequest(requestId, {
        status: "cancelled",
        actor_role: "caregiver",
        responder_name: activeCaregiver?.name || selectedPatient.caregiver_name,
        response_note: "Cancelled by caregiver.",
      });
      await loadRequests();
      notifyDataMutated(selectedPatient.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cancel failed");
    } finally {
      setCancellingId("");
    }
  }

  async function handleToggleCareMode() {
    if (!selectedPatient || modeBusy) return;
    setModeBusy(true);
    setError("");
    try {
      await curaApi.updateCareMode(
        selectedPatient.id,
        !selectedPatient.nurse_assisted_mode,
        "caregiver"
      );
      await refreshPatients(selectedPatient.id, false);
      notifyDataMutated(selectedPatient.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Care mode update failed");
    } finally {
      setModeBusy(false);
    }
  }

  if (!selectedPatient) {
    return (
      <View style={[styles.emptyCenter, { backgroundColor: colors.surface }]}>
        <Text style={[styles.emptyText, { color: colors.muted }]}>Select patient</Text>
      </View>
    );
  }

  const confirmedRequest = requests.find((r) => r.status === "confirmed") || null;
  const pendingRequest = requests.find((r) => r.status === "pending") || null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => {
              loadClinics();
              loadRequests();
              refreshPatients(patientId, true);
            }}
            tintColor={colors.primary}
          />
        }
      >
        {/* Active Assignment & Care Mode Banner */}
        <View style={[styles.heroBanner, { backgroundColor: colors.burnt }]}>
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.heroKickerRow}>
                <MapPin size={12} color="#FFD2B3" />
                <Text style={styles.heroKicker}>BENGALURU CLINICS</Text>
              </View>
              <Text style={styles.heroTitle}>Hire a Visiting Nurse</Text>
            </View>

            <Pressable
              onPress={handleToggleCareMode}
              disabled={modeBusy}
              style={styles.careModeChip}
            >
              {modeBusy ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text style={styles.careModeChipText}>
                  {selectedPatient.nurse_assisted_mode ? "Nurse-Assisted" : "Caregiver-Led"}
                </Text>
              )}
            </Pressable>
          </View>

          <View style={styles.assignmentBox}>
            {confirmedRequest ? (
              <>
                <View style={styles.assignRow}>
                  <Text style={styles.assignName}>{confirmedRequest.nurse_name}</Text>
                  <View style={styles.assignBadgeConfirmed}>
                    <CheckCircle2 size={11} color="#ffffff" />
                    <Text style={styles.assignBadgeText}>Confirmed</Text>
                  </View>
                </View>
                <Text style={styles.assignSub}>
                  {confirmedRequest.clinic_name} · {confirmedRequest.locality}
                </Text>
                <Pressable
                  onPress={() => navigation.navigate("Excipients")}
                  style={styles.heroCtaBtn}
                >
                  <Text style={styles.heroCtaText}>Open Excipient Engine →</Text>
                </Pressable>
              </>
            ) : pendingRequest ? (
              <>
                <View style={styles.assignRow}>
                  <Text style={styles.assignName}>{pendingRequest.nurse_name}</Text>
                  <View style={styles.assignBadgePending}>
                    <Clock size={11} color="#ffffff" />
                    <Text style={styles.assignBadgeText}>Pending</Text>
                  </View>
                </View>
                <Text style={styles.assignSub}>
                  {pendingRequest.clinic_name} · {pendingRequest.locality}
                </Text>
              </>
            ) : (
              <Text style={styles.assignEmpty}>No active nurse assigned</Text>
            )}
          </View>
        </View>

        {Boolean(banner) && (
          <View
            style={[
              styles.bannerBox,
              { backgroundColor: colors.safeSoft, borderColor: colors.safeBorder },
            ]}
          >
            <CheckCircle2 size={15} color={colors.safe} />
            <Text style={[styles.bannerText, { color: colors.safeText }]}>{banner}</Text>
            <Pressable onPress={() => setBanner("")}>
              <X size={15} color={colors.safeText} />
            </Pressable>
          </View>
        )}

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

        {/* Search & Filter Controls */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View
            style={[
              styles.searchRow,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Search size={14} color={colors.primary} />
            <TextInput
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Search Nightingales, Portea, Anvayaa..."
              placeholderTextColor={colors.muted}
              style={[styles.searchInput, { color: colors.ink }]}
            />
            {Boolean(searchText) && (
              <Pressable onPress={() => setSearchText("")}>
                <X size={14} color={colors.muted} />
              </Pressable>
            )}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            <Pressable
              onPress={() => setSpecFilter("")}
              style={[
                styles.filterChip,
                {
                  backgroundColor: !specFilter ? colors.primary : colors.surface,
                  borderColor: !specFilter ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  { color: !specFilter ? colors.white : colors.muted },
                ]}
              >
                All Care
              </Text>
            </Pressable>
            {SPECIALIZATIONS.map((s) => {
              const active = specFilter === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => setSpecFilter(active ? "" : s)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.primary : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      { color: active ? colors.white : colors.muted },
                    ]}
                  >
                    {s}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {SHIFT_TYPES.map((st) => {
              const active = shiftFilter === st;
              return (
                <Pressable
                  key={st}
                  onPress={() => setShiftFilter(active ? "" : st)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.burnt : colors.surface,
                      borderColor: active ? colors.burnt : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      { color: active ? colors.white : colors.muted },
                    ]}
                  >
                    {st === "24/7 Live-In Nurse" ? "24/7 Live-In" : "Visiting"}
                  </Text>
                </Pressable>
              );
            })}
            {LOCALITIES.map((loc) => {
              const active = localityFilter === loc;
              return (
                <Pressable
                  key={loc}
                  onPress={() => setLocalityFilter(active ? "" : loc)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active ? colors.tiffanyDeep : colors.surface,
                      borderColor: active ? colors.tiffanyDeep : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      { color: active ? colors.white : colors.muted },
                    ]}
                  >
                    {loc}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Clinic Cards */}
        {clinics.map((clinic) => {
          const isConfirmedProvider = confirmedRequest?.clinic_id === clinic.id;
          const hasPendingForClinic = pendingRequest?.clinic_id === clinic.id;
          return (
            <View
              key={clinic.id}
              style={[
                styles.card,
                {
                  backgroundColor: colors.card,
                  borderColor: isConfirmedProvider ? colors.burnt : colors.border,
                  borderWidth: isConfirmedProvider ? 1.5 : 1,
                },
              ]}
            >
              <View style={styles.clinicHeader}>
                <Text style={[styles.clinicName, { color: colors.ink }]}>
                  {clinic.name}
                </Text>
                <View
                  style={[styles.ratingPill, { backgroundColor: colors.primarySoft }]}
                >
                  <Star size={11} color={colors.burnt} fill={colors.burnt} />
                  <Text style={[styles.ratingText, { color: colors.ink }]}>
                    {clinic.rating}
                  </Text>
                </View>
              </View>

              <View style={styles.specTags}>
                {clinic.specializations.map((spec) => (
                  <View
                    key={spec}
                    style={[styles.specPill, { backgroundColor: colors.tiffanySoft }]}
                  >
                    <Text style={[styles.specText, { color: colors.ink }]}>{spec}</Text>
                  </View>
                ))}
              </View>

              <Text style={[styles.metaLine, { color: colors.muted }]}>
                Areas: <Text style={{ color: colors.ink }}>{clinic.localities.join(", ")}</Text>
              </Text>
              <Text style={[styles.metaLine, { color: colors.muted }]}>
                Lead: <Text style={{ color: colors.ink }}>{clinic.nurses[0]?.name}</Text>
              </Text>

              <View style={[styles.rateRow, { borderTopColor: colors.border }]}>
                <Text style={[styles.rateText, { color: colors.muted }]}>
                  Visit <Text style={{ color: colors.ink, fontWeight: "800" }}>₹{clinic.visiting_rate_inr}</Text>
                </Text>
                <Text style={[styles.rateText, { color: colors.muted }]}>
                  24/7 <Text style={{ color: colors.ink, fontWeight: "800" }}>₹{clinic.live_in_rate_inr}/d</Text>
                </Text>
              </View>

              <Pressable
                onPress={() => openBookingModal(clinic)}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.primaryBtnText, { color: colors.white }]}>
                  {isConfirmedProvider
                    ? "Active · Book Another Slot"
                    : hasPendingForClinic
                    ? "Pending · Book Another Slot"
                    : "Configure Request"}
                </Text>
                <ArrowRight size={14} color={colors.white} />
              </Pressable>
            </View>
          );
        })}

        {/* Sent Requests Section */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.sentHeader}>
            <View style={styles.sentTitleRow}>
              <Stethoscope size={15} color={colors.primary} />
              <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                Sent Requests ({requests.length})
              </Text>
            </View>
            <Pressable
              onPress={loadRequests}
              disabled={loading}
              style={[
                styles.refreshBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <RefreshCw size={12} color={colors.primary} />
              <Text style={[styles.refreshBtnText, { color: colors.ink }]}>Refresh</Text>
            </Pressable>
          </View>

          {requests.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.muted, textAlign: "center", paddingVertical: 12 }]}>
              No requests sent yet
            </Text>
          ) : (
            requests.map((req) => {
              const isPending = req.status === "pending";
              const isConfirmed = req.status === "confirmed";
              const isDeclined = req.status === "declined";
              const badgeBg = isConfirmed
                ? colors.safeSoft
                : isPending
                ? colors.warnSoft
                : isDeclined
                ? colors.dangerSoft
                : colors.slateSoft;
              const badgeFg = isConfirmed
                ? colors.safeText
                : isPending
                ? colors.warnText
                : isDeclined
                ? colors.dangerText
                : colors.slateText;

              return (
                <View
                  key={req.id}
                  style={[
                    styles.reqRow,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.reqTop}>
                    <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
                      {isConfirmed ? (
                        <CheckCircle2 size={11} color={badgeFg} />
                      ) : isPending ? (
                        <Clock size={11} color={badgeFg} />
                      ) : (
                        <XCircle size={11} color={badgeFg} />
                      )}
                      <Text style={[styles.statusBadgeText, { color: badgeFg }]}>
                        {req.status.toUpperCase()}
                      </Text>
                    </View>
                    <Text style={[styles.reqRate, { color: colors.ink }]}>
                      ₹{req.rate_inr}/{req.rate_unit}
                    </Text>
                  </View>

                  <Text style={[styles.reqNurse, { color: colors.ink }]}>
                    {req.nurse_name} · {req.clinic_name}
                  </Text>

                  <View style={styles.reqMetaRow}>
                    <View style={styles.reqMetaItem}>
                      <MapPin size={11} color={colors.primary} />
                      <Text style={[styles.reqMetaText, { color: colors.muted }]}>
                        {req.locality}
                      </Text>
                    </View>
                    <View style={styles.reqMetaItem}>
                      <Calendar size={11} color={colors.primary} />
                      <Text style={[styles.reqMetaText, { color: colors.muted }]}>
                        {req.start_date}
                      </Text>
                    </View>
                    <Text style={[styles.reqMetaText, { color: colors.muted }]}>
                      {req.shift_type}
                    </Text>
                  </View>

                  {Boolean(req.response_note) && (
                    <Text
                      style={[
                        styles.noteReply,
                        { color: isDeclined ? colors.dangerText : colors.safeText },
                      ]}
                    >
                      {req.responded_by || req.nurse_name}: {req.response_note}
                    </Text>
                  )}

                  {isPending && (
                    <Pressable
                      disabled={cancellingId === req.id}
                      onPress={() => handleCancelRequest(req.id)}
                      style={[
                        styles.cancelBtn,
                        {
                          backgroundColor: colors.dangerSoft,
                          borderColor: colors.dangerBorder,
                          opacity: cancellingId === req.id ? 0.5 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.cancelBtnText, { color: colors.danger }]}>
                        {cancellingId === req.id ? "Cancelling..." : "Cancel Request"}
                      </Text>
                    </Pressable>
                  )}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Configure Nurse Request Modal */}
      <Modal
        visible={Boolean(activeClinic)}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveClinic(null)}
      >
        <KeyboardAvoidingView
          style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setActiveClinic(null)}
          />
          {activeClinic && (
            <View
              style={[
                styles.modalSheet,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={[styles.modalHeader, { backgroundColor: colors.burnt }]}>
                <View style={styles.modalHeaderLeft}>
                  <Building2 size={17} color={colors.white} />
                  <Text style={styles.modalTitle} numberOfLines={1}>
                    {activeClinic.name}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setActiveClinic(null)}
                  style={styles.modalCloseBtn}
                >
                  <X size={16} color={colors.white} />
                </Pressable>
              </View>

              <ScrollView
                contentContainerStyle={styles.modalBody}
                keyboardShouldPersistTaps="handled"
              >
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>Nurse</Text>
                <View style={styles.optionList}>
                  {activeClinic.nurses.map((n) => {
                    const active = selectedNurseId === n.id;
                    return (
                      <Pressable
                        key={n.id}
                        onPress={() => setSelectedNurseId(n.id)}
                        style={[
                          styles.optionRow,
                          {
                            backgroundColor: active ? colors.primarySoft : colors.surface,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text style={[styles.optionMain, { color: colors.ink }]}>
                          {n.name}
                        </Text>
                        <Text style={[styles.optionSub, { color: colors.muted }]}>
                          {n.credentials}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                  Specialization
                </Text>
                <View style={styles.chipWrap}>
                  {activeClinic.specializations.map((spec) => {
                    const active = specialization === spec;
                    return (
                      <Pressable
                        key={spec}
                        onPress={() => setSpecialization(spec)}
                        style={[
                          styles.filterChip,
                          {
                            backgroundColor: active ? colors.primary : colors.surface,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            { color: active ? colors.white : colors.ink },
                          ]}
                        >
                          {spec}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.fieldLabel, { color: colors.muted }]}>Shift Type</Text>
                <View style={styles.chipWrap}>
                  {activeClinic.shift_types.map((st) => {
                    const typed =
                      st === "24/7 Live-In Nurse"
                        ? "24/7 Live-In Nurse"
                        : "Scheduled Visiting Nurse";
                    const active = shiftType === typed;
                    return (
                      <Pressable
                        key={st}
                        onPress={() => setShiftType(typed)}
                        style={[
                          styles.filterChip,
                          {
                            backgroundColor: active ? colors.primary : colors.surface,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            { color: active ? colors.white : colors.ink },
                          ]}
                        >
                          {st}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.fieldLabel, { color: colors.muted }]}>Locality</Text>
                <View style={styles.chipWrap}>
                  {activeClinic.localities.map((loc) => {
                    const active = locality === loc;
                    return (
                      <Pressable
                        key={loc}
                        onPress={() => setLocality(loc)}
                        style={[
                          styles.filterChip,
                          {
                            backgroundColor: active ? colors.primary : colors.surface,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterChipText,
                            { color: active ? colors.white : colors.ink },
                          ]}
                        >
                          {loc}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                  Start Date (YYYY-MM-DD)
                </Text>
                <TextInput
                  value={startDate}
                  onChangeText={setStartDate}
                  placeholder="2026-12-07"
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

                <Text style={[styles.fieldLabel, { color: colors.muted }]}>Care Notes</Text>
                <TextInput
                  value={careNotes}
                  onChangeText={setCareNotes}
                  placeholder="Care notes for visiting nurse"
                  placeholderTextColor={colors.muted}
                  multiline
                  numberOfLines={2}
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

                {/* Linked Treating Doctors */}
                <View
                  style={[
                    styles.docBox,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.fieldLabel, { color: colors.ink }]}>
                    Linked Doctors ({doctors.length})
                  </Text>
                  {doctors.map((doc, idx) => (
                    <View
                      key={`${doc.name}-${idx}`}
                      style={[
                        styles.docItem,
                        { backgroundColor: colors.card, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.docName, { color: colors.ink }]}>
                        {doc.name}
                      </Text>
                      <Text style={[styles.docMeta, { color: colors.muted }]}>
                        {doc.specialty} · {doc.phone}
                      </Text>
                    </View>
                  ))}

                  <View style={styles.docAddGrid}>
                    <TextInput
                      value={newDocName}
                      onChangeText={setNewDocName}
                      placeholder="Dr. Name"
                      placeholderTextColor={colors.muted}
                      style={[
                        styles.docInput,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                          color: colors.ink,
                        },
                      ]}
                    />
                    <TextInput
                      value={newDocSpec}
                      onChangeText={setNewDocSpec}
                      placeholder="Specialty"
                      placeholderTextColor={colors.muted}
                      style={[
                        styles.docInput,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                          color: colors.ink,
                        },
                      ]}
                    />
                    <TextInput
                      value={newDocPhone}
                      onChangeText={setNewDocPhone}
                      placeholder="+91..."
                      placeholderTextColor={colors.muted}
                      keyboardType="phone-pad"
                      style={[
                        styles.docInput,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                          color: colors.ink,
                        },
                      ]}
                    />
                    <Pressable
                      onPress={handleAddDoctor}
                      style={[
                        styles.addDocBtn,
                        { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                      ]}
                    >
                      <Plus size={13} color={colors.primary} />
                      <Text style={[styles.addDocText, { color: colors.primary }]}>
                        Add Doctor
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View style={[styles.modalFooter, { borderTopColor: colors.border }]}>
                  <Text style={[styles.modalRate, { color: colors.ink }]}>
                    {shiftType.includes("Live-In")
                      ? `₹${activeClinic.live_in_rate_inr}/day`
                      : `₹${activeClinic.visiting_rate_inr}/visit`}
                  </Text>
                  <Pressable
                    onPress={handleSubmitRequest}
                    disabled={submitting}
                    style={[
                      styles.sendReqBtn,
                      { backgroundColor: colors.primary, opacity: submitting ? 0.6 : 1 },
                    ]}
                  >
                    {submitting ? (
                      <ActivityIndicator size="small" color={colors.white} />
                    ) : (
                      <Text style={[styles.primaryBtnText, { color: colors.white }]}>
                        Send Request →
                      </Text>
                    )}
                  </Pressable>
                </View>
              </ScrollView>
            </View>
          )}
        </KeyboardAvoidingView>
      </Modal>
    </View>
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
    paddingBottom: 26,
  },
  heroBanner: {
    borderRadius: RADII.lg,
    padding: 14,
    gap: 10,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  heroKickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  heroKicker: {
    color: "#FFD2B3",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  heroTitle: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "800",
    marginTop: 2,
  },
  careModeChip: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.35)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  careModeChipText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "800",
  },
  assignmentBox: {
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.25)",
    padding: 10,
    gap: 6,
  },
  assignRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  assignName: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "800",
    flex: 1,
  },
  assignBadgeConfirmed: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(22, 163, 74, 0.45)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  assignBadgePending: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255, 255, 255, 0.22)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  assignBadgeText: {
    color: "#ffffff",
    fontSize: 10,
    fontWeight: "800",
  },
  assignSub: {
    color: "#FFE5D1",
    fontSize: 11,
  },
  assignEmpty: {
    color: "#FFE5D1",
    fontSize: 12,
    fontWeight: "600",
  },
  heroCtaBtn: {
    backgroundColor: "#ffffff",
    borderRadius: RADII.sm,
    paddingVertical: 8,
    alignItems: "center",
    marginTop: 2,
  },
  heroCtaText: {
    color: "#074A63",
    fontSize: 12,
    fontWeight: "800",
  },
  bannerBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
  },
  bannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  errBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
  },
  errText: {
    fontSize: 12,
    fontWeight: "600",
  },
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 12,
    gap: 9,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    padding: 0,
  },
  filterRow: {
    gap: 6,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 11,
    fontWeight: "700",
  },
  clinicHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  clinicName: {
    fontSize: 15,
    fontWeight: "800",
    flex: 1,
  },
  ratingPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  ratingText: {
    fontSize: 11,
    fontWeight: "800",
  },
  specTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
  },
  specPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  specText: {
    fontSize: 10,
    fontWeight: "700",
  },
  metaLine: {
    fontSize: 12,
  },
  rateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 8,
    borderTopWidth: 1,
  },
  rateText: {
    fontSize: 12,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADII.md,
  },
  primaryBtnText: {
    fontSize: 13,
    fontWeight: "800",
  },
  sentHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sentTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  refreshBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  refreshBtnText: {
    fontSize: 11,
    fontWeight: "700",
  },
  reqRow: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
    gap: 6,
  },
  reqTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: "800",
  },
  reqRate: {
    fontSize: 12,
    fontWeight: "800",
  },
  reqNurse: {
    fontSize: 13,
    fontWeight: "700",
  },
  reqMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
  },
  reqMetaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  reqMetaText: {
    fontSize: 11,
  },
  noteReply: {
    fontSize: 11,
    fontWeight: "600",
  },
  cancelBtn: {
    alignItems: "center",
    paddingVertical: 7,
    borderRadius: RADII.sm,
    borderWidth: 1,
    marginTop: 2,
  },
  cancelBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  modalSheet: {
    maxHeight: "90%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    overflow: "hidden",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 8,
  },
  modalHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  modalTitle: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800",
    flex: 1,
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  modalBody: {
    padding: 14,
    gap: 10,
    paddingBottom: 30,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "700",
    marginTop: 2,
  },
  optionList: {
    gap: 6,
  },
  optionRow: {
    borderRadius: RADII.md,
    borderWidth: 1.5,
    padding: 10,
    gap: 2,
  },
  optionMain: {
    fontSize: 13,
    fontWeight: "700",
  },
  optionSub: {
    fontSize: 11,
  },
  input: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
  },
  textArea: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
    minHeight: 62,
  },
  docBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
    gap: 7,
  },
  docItem: {
    borderRadius: RADII.sm,
    borderWidth: 1,
    padding: 8,
  },
  docName: {
    fontSize: 12,
    fontWeight: "700",
  },
  docMeta: {
    fontSize: 11,
  },
  docAddGrid: {
    gap: 6,
    marginTop: 2,
  },
  docInput: {
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 7,
    fontSize: 12,
  },
  addDocBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  addDocText: {
    fontSize: 12,
    fontWeight: "700",
  },
  modalFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 10,
  },
  modalRate: {
    fontSize: 15,
    fontWeight: "800",
  },
  sendReqBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: RADII.md,
  },
});
