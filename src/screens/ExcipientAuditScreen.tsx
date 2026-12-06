import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Minus,
  Pill,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from "lucide-react-native";
import { curaApi, CuraApiError } from "../api/client";
import { PatientContextStrip } from "../components/PatientContextStrip";
import { SosLockedOverlay } from "../components/SosLockedOverlay";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { CuraColors, RADII } from "../theme/tokens";
import {
  CatalogMedication,
  ExcipientAnalyzeResponse,
  ExcipientCategory,
  ExcipientProfileResponse,
  PickedImageAsset,
} from "../types/cura";

function getCategoryStyle(category: ExcipientCategory | string, colors: CuraColors) {
  switch (category) {
    case "allergen":
      return { bg: colors.dangerSoft, text: colors.dangerText, border: colors.dangerBorder };
    case "sodium":
      return { bg: colors.warnSoft, text: colors.warnText, border: colors.warnBorder };
    case "sugar":
      return { bg: colors.orangeSoft, text: colors.orangeText, border: colors.orangeBorder };
    case "dye":
      return { bg: colors.purpleSoft, text: colors.purpleText, border: colors.purpleBorder };
    default:
      return { bg: colors.slateSoft, text: colors.slateText, border: colors.slateBorder };
  }
}

export function ExcipientAuditScreen() {
  const navigation = useNavigation<{ navigate: (name: string) => void }>();
  const { colors } = useTheme();
  const {
    activeRole,
    selectedPatient,
    refreshKey,
    isEmergencyLocked,
    notifyDataMutated,
    refreshPatients,
  } = useNurse();
  const isCaregiver = activeRole === "caregiver";
  const actorRole = isCaregiver ? "caregiver" : "nurse";
  const patientId = selectedPatient?.id || "";

  const [profile, setProfile] = useState<ExcipientProfileResponse | null>(null);
  const [catalog, setCatalog] = useState<CatalogMedication[]>([]);
  const [loading, setLoading] = useState(false);

  const [mode, setMode] = useState<"manual" | "ocr">("manual");
  const [brandName, setBrandName] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [showAllOptions, setShowAllOptions] = useState(false);
  const [dosesPerDay, setDosesPerDay] = useState(1);

  const [selectedImage, setSelectedImage] = useState<PickedImageAsset | null>(null);
  const [analysis, setAnalysis] = useState<ExcipientAnalyzeResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [removingId, setRemovingId] = useState("");
  const [errorState, setErrorState] = useState<{ message: string; code?: string } | null>(null);
  const reqSeqRef = useRef(0);

  const loadProfile = useCallback(async () => {
    if (!patientId) return;
    const seq = ++reqSeqRef.current;
    setLoading(true);
    try {
      const [prof, cat] = await Promise.all([
        curaApi.getExcipientProfile(patientId),
        curaApi.searchExcipientCatalog(""),
      ]);
      if (seq !== reqSeqRef.current) return;
      setProfile(prof);
      setCatalog(cat.items || []);
      setErrorState(null);
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setErrorState({
        message: err instanceof Error ? err.message : "Load failed",
        code: err instanceof CuraApiError ? err.errorCode : "LOAD_ERROR",
      });
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [patientId]);

  useEffect(() => {
    setProfile(null);
    setAnalysis(null);
    setErrorState(null);
    setSelectedImage(null);
    loadProfile();
  }, [patientId, loadProfile]);

  useEffect(() => {
    if (refreshKey > 0) loadProfile();
  }, [refreshKey, loadProfile]);

  useFocusEffect(
    useCallback(() => {
      loadProfile();
      refreshPatients(patientId || null, true);
    }, [loadProfile, refreshPatients, patientId])
  );

  const filteredCatalog = useMemo(() => {
    const q = brandName.trim().toLowerCase();
    if (!q || showAllOptions) return catalog;
    return catalog.filter((item) => {
      const haystack = [
        item.brand_name,
        item.active_salt,
        item.dosage_form || "",
        item.strength || "",
        ...(item.aliases || []),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [catalog, brandName, showAllOptions]);

  function handlePickerResult(result: ImagePicker.ImagePickerResult) {
    if (result.canceled || !result.assets || result.assets.length === 0) return;
    const asset = result.assets[0];
    if (!asset.uri) {
      setErrorState({ message: "Image URI unavailable", code: "EMPTY_IMAGE" });
      return;
    }

    const rawMime = (asset.mimeType || "").toLowerCase();
    const mimeType =
      rawMime === "image/png" || rawMime === "image/webp" ? rawMime : "image/jpeg";
    const ext =
      mimeType === "image/png" ? ".png" : mimeType === "image/webp" ? ".webp" : ".jpg";
    const fileName =
      asset.fileName || asset.uri.split("/").pop() || `rx-${Date.now()}${ext}`;

    setErrorState(null);
    setAnalysis(null);
    setSelectedImage({
      uri: asset.uri,
      fileName,
      mimeType,
      fileSize: asset.fileSize,
    });
  }

  async function handleChooseFromGallery() {
    setErrorState(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setErrorState({ message: "Photo permission denied", code: "PERMISSION_DENIED" });
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.65,
        exif: false,
        preferredAssetRepresentationMode:
          ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
      handlePickerResult(result);
    } catch (err) {
      setErrorState({
        message: err instanceof Error ? err.message : "Gallery error",
        code: "PICKER_ERROR",
      });
    }
  }

  async function handleCaptureWithCamera() {
    setErrorState(null);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setErrorState({ message: "Camera permission denied", code: "PERMISSION_DENIED" });
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.65,
        exif: false,
        preferredAssetRepresentationMode:
          ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
      handlePickerResult(result);
    } catch (err) {
      setErrorState({
        message: err instanceof Error ? err.message : "Camera error",
        code: "CAMERA_ERROR",
      });
    }
  }

  async function handleManualSubmit() {
    if (!selectedPatient) return;
    if (!brandName.trim()) {
      setErrorState({ message: "Select a medicine", code: "MISSING_BRAND" });
      return;
    }
    setBusy(true);
    setErrorState(null);
    setDropdownOpen(false);
    setShowAllOptions(false);
    try {
      const res = await curaApi.analyzeExcipientManual(selectedPatient.id, {
        actor_role: actorRole,
        brand_name: brandName.trim(),
        doses_per_day: Math.max(1, Math.min(12, Number(dosesPerDay) || 1)),
        save_to_regimen: true,
      });
      setAnalysis(res);
      await loadProfile();
      notifyDataMutated(selectedPatient.id);
    } catch (err) {
      setErrorState({
        message: err instanceof Error ? err.message : "Analysis failed",
        code: err instanceof CuraApiError ? err.errorCode : "API_ERROR",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleImageSubmit() {
    if (!selectedPatient) return;
    if (!selectedImage) {
      setErrorState({ message: "Pick or capture a photo first", code: "MISSING_IMAGE" });
      return;
    }
    setBusy(true);
    setErrorState(null);
    try {
      const res = await curaApi.analyzeExcipientImage(
        selectedPatient.id,
        selectedImage,
        actorRole,
        true
      );
      setAnalysis(res);
      await loadProfile();
      notifyDataMutated(selectedPatient.id);
    } catch (err) {
      setErrorState({
        message: err instanceof Error ? err.message : "OCR scan failed",
        code: err instanceof CuraApiError ? err.errorCode : "OCR_ERROR",
      });
    } finally {
      setBusy(false);
    }
  }

  function confirmRemove(prescriptionId: string, brandLabel: string) {
    Alert.alert("Remove", brandLabel, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => handleRemovePrescription(prescriptionId),
      },
    ]);
  }

  async function handleRemovePrescription(prescriptionId: string) {
    if (!selectedPatient || !prescriptionId) return;
    setRemovingId(prescriptionId);
    setErrorState(null);
    try {
      const data = await curaApi.removePrescription(selectedPatient.id, prescriptionId);
      setProfile({
        patient_id: data.patient_id,
        allergies: data.allergies,
        chronic_conditions: data.chronic_conditions,
        active_prescriptions: data.active_prescriptions,
        polypharmacy_load: data.polypharmacy_load,
        unresolved_alerts: data.unresolved_alerts,
      });
      setAnalysis((prev) => {
        if (!prev) return null;
        const remaining = (prev.analyzed_medications || []).filter(
          (m) => m.prescription_id !== prescriptionId
        );
        return remaining.length
          ? {
              ...prev,
              analyzed_medications: remaining,
              conflicts: data.unresolved_alerts || [],
              polypharmacy_load: data.polypharmacy_load,
            }
          : null;
      });
      notifyDataMutated(selectedPatient.id);
    } catch (err) {
      setErrorState({
        message: err instanceof Error ? err.message : "Remove failed",
        code: err instanceof CuraApiError ? err.errorCode : "DELETE_FAILED",
      });
    } finally {
      setRemovingId("");
    }
  }

  if (!isCaregiver && isEmergencyLocked) {
    return <SosLockedOverlay onOpenSOS={() => navigation.navigate("SOS")} />;
  }

  if (!selectedPatient) {
    return (
      <View style={[styles.emptyCenter, { backgroundColor: colors.surface }]}>
        <Text style={[styles.emptyText, { color: colors.muted }]}>Select patient</Text>
      </View>
    );
  }

  const poly = profile?.polypharmacy_load;
  const unresolvedAlerts = profile?.unresolved_alerts || [];
  const sodiumPct =
    poly && poly.daily_sodium_limit_mg > 0
      ? Math.min(
          100,
          Math.round((poly.daily_excipient_sodium_mg / poly.daily_sodium_limit_mg) * 100)
        )
      : 0;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={() => {
            loadProfile();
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

      {/* Check Card */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            <FlaskConical size={16} color={colors.primary} />
            <Text style={[styles.cardTitle, { color: colors.ink }]}>Excipients</Text>
          </View>

          <View
            style={[
              styles.modeSwitch,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Pressable
              onPress={() => {
                setMode("manual");
                setErrorState(null);
              }}
              style={[
                styles.modeBtn,
                mode === "manual" && { backgroundColor: colors.primary },
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  { color: mode === "manual" ? colors.white : colors.muted },
                ]}
              >
                Brand
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setMode("ocr");
                setErrorState(null);
              }}
              style={[
                styles.modeBtn,
                mode === "ocr" && { backgroundColor: colors.primary },
              ]}
            >
              <Text
                style={[
                  styles.modeBtnText,
                  { color: mode === "ocr" ? colors.white : colors.muted },
                ]}
              >
                OCR
              </Text>
            </Pressable>
          </View>
        </View>

        {mode === "manual" ? (
          <View style={{ gap: 8 }}>
            <View
              style={[
                styles.searchBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Search size={14} color={colors.muted} />
              <TextInput
                value={brandName}
                onFocus={() => {
                  setDropdownOpen(true);
                  if (!brandName.trim()) setShowAllOptions(true);
                }}
                onChangeText={(val) => {
                  setBrandName(val);
                  setShowAllOptions(false);
                  setDropdownOpen(true);
                }}
                placeholder={`Search (${catalog.length})`}
                placeholderTextColor={colors.muted}
                style={[styles.searchInput, { color: colors.ink }]}
              />
              {Boolean(brandName) && (
                <Pressable
                  onPress={() => {
                    setBrandName("");
                    setShowAllOptions(true);
                    setDropdownOpen(true);
                  }}
                >
                  <X size={14} color={colors.muted} />
                </Pressable>
              )}
              <Pressable
                onPress={() => {
                  const next = !dropdownOpen;
                  setDropdownOpen(next);
                  setShowAllOptions(next);
                }}
              >
                {dropdownOpen ? (
                  <ChevronUp size={15} color={colors.muted} />
                ) : (
                  <ChevronDown size={15} color={colors.muted} />
                )}
              </Pressable>
            </View>

            {dropdownOpen && (
              <View
                style={[
                  styles.dropdown,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <ScrollView
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  style={styles.dropdownScroll}
                >
                  {filteredCatalog.length > 0 ? (
                    filteredCatalog.map((item, idx) => (
                      <Pressable
                        key={item.brand_name}
                        onPress={() => {
                          setBrandName(item.brand_name);
                          setDropdownOpen(false);
                          setShowAllOptions(false);
                        }}
                        style={[
                          styles.dropdownItem,
                          idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                          brandName === item.brand_name && {
                            backgroundColor: colors.primarySoft,
                          },
                        ]}
                      >
                        <Text style={[styles.dropdownBrand, { color: colors.ink }]}>
                          {item.brand_name}
                        </Text>
                        <Text style={[styles.dropdownSub, { color: colors.muted }]}>
                          {item.active_salt} · {item.strength}
                        </Text>
                      </Pressable>
                    ))
                  ) : (
                    <Text style={[styles.noMatch, { color: colors.muted }]}>No match</Text>
                  )}
                </ScrollView>
              </View>
            )}

            <View style={styles.actionRow}>
              <View
                style={[
                  styles.stepper,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Pressable
                  onPress={() => setDosesPerDay((d) => Math.max(1, d - 1))}
                  style={styles.stepperBtn}
                >
                  <Minus size={14} color={colors.ink} />
                </Pressable>
                <Text style={[styles.stepperValue, { color: colors.ink }]}>
                  {dosesPerDay}x
                </Text>
                <Pressable
                  onPress={() => setDosesPerDay((d) => Math.min(12, d + 1))}
                  style={styles.stepperBtn}
                >
                  <Plus size={14} color={colors.ink} />
                </Pressable>
              </View>

              <Pressable
                onPress={handleManualSubmit}
                disabled={busy}
                style={[
                  styles.primaryBtn,
                  { flex: 1, backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 },
                ]}
              >
                {busy && <ActivityIndicator size="small" color={colors.white} />}
                <Text style={[styles.primaryBtnText, { color: colors.white }]}>
                  {busy ? "Checking..." : "Analyze"}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <View style={styles.actionRow}>
              <Pressable
                onPress={handleChooseFromGallery}
                disabled={busy}
                style={[
                  styles.pickerBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Upload size={14} color={colors.primary} />
                <Text style={[styles.pickerBtnText, { color: colors.ink }]}>Gallery</Text>
              </Pressable>

              <Pressable
                onPress={handleCaptureWithCamera}
                disabled={busy}
                style={[
                  styles.pickerBtn,
                  { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                ]}
              >
                <Camera size={14} color={colors.primary} />
                <Text style={[styles.pickerBtnText, { color: colors.primary }]}>
                  Camera
                </Text>
              </Pressable>
            </View>

            {selectedImage && (
              <View
                style={[
                  styles.previewStrip,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Image source={{ uri: selectedImage.uri }} style={styles.previewThumb} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={[styles.previewName, { color: colors.ink }]}
                    numberOfLines={1}
                  >
                    {selectedImage.fileName}
                  </Text>
                  {selectedImage.fileSize ? (
                    <Text style={[styles.previewSize, { color: colors.muted }]}>
                      {(selectedImage.fileSize / 1024).toFixed(0)} KB
                    </Text>
                  ) : null}
                </View>
                <Pressable onPress={() => setSelectedImage(null)} disabled={busy}>
                  <X size={16} color={colors.muted} />
                </Pressable>
              </View>
            )}

            <Pressable
              onPress={handleImageSubmit}
              disabled={busy || !selectedImage}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: busy || !selectedImage ? 0.5 : 1,
                },
              ]}
            >
              {busy && <ActivityIndicator size="small" color={colors.white} />}
              <Text style={[styles.primaryBtnText, { color: colors.white }]}>
                {busy ? "Scanning..." : "Scan Photo"}
              </Text>
            </Pressable>
          </View>
        )}

        {errorState && (
          <View
            style={[
              styles.errBox,
              { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
            ]}
          >
            <Text style={[styles.errText, { color: colors.dangerText }]}>
              {errorState.code ? `[${errorState.code}] ` : ""}
              {errorState.message}
            </Text>
          </View>
        )}

        {analysis && (
          <View style={{ gap: 7 }}>
            <View
              style={[
                styles.analysisBanner,
                {
                  backgroundColor:
                    analysis.conflicts.length > 0 ? colors.dangerSoft : colors.safeSoft,
                  borderColor:
                    analysis.conflicts.length > 0 ? colors.dangerBorder : colors.safeBorder,
                },
              ]}
            >
              {analysis.conflicts.length > 0 ? (
                <ShieldAlert size={15} color={colors.danger} />
              ) : (
                <Pill size={15} color={colors.safe} />
              )}
              <Text
                style={[
                  styles.analysisTitle,
                  {
                    color:
                      analysis.conflicts.length > 0 ? colors.dangerText : colors.safeText,
                  },
                ]}
              >
                {analysis.conflicts.length > 0
                  ? `${analysis.conflicts.length} Conflict(s)${
                      analysis.doctor_escalation_sent ? " · Escalated" : ""
                    }`
                  : `Safe · ${analysis.analyzed_medications.length} Med(s)`}
              </Text>
            </View>

            {analysis.analyzed_medications.map((med, i) => (
              <View
                key={`${med.prescription_id || med.brand_name}-${i}`}
                style={[
                  styles.extractedRow,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.rxBrand, { color: colors.ink }]}>
                  {med.brand_name}
                </Text>
                <Text style={[styles.rxMeta, { color: colors.muted }]}>
                  {med.active_salt} ({med.strength}) · {med.doses_per_day}x/d
                </Text>
              </View>
            ))}

            {analysis.conflicts.map((c) => (
              <View
                key={c.id}
                style={[
                  styles.conflictPillRow,
                  {
                    backgroundColor: colors.dangerSoft,
                    borderColor: colors.dangerBorder,
                  },
                ]}
              >
                <Text style={[styles.conflictName, { color: colors.dangerText }]}>
                  {c.severity.toUpperCase()} · {c.excipient_name} ({c.brand_name})
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Polypharmacy Load */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            <AlertTriangle size={15} color={colors.warn} />
            <Text style={[styles.cardTitle, { color: colors.ink }]}>Load</Text>
          </View>
          {selectedPatient.allergies.length > 0 && (
            <View style={[styles.allergyTag, { backgroundColor: colors.dangerSoft }]}>
              <Text style={[styles.allergyTagText, { color: colors.dangerText }]}>
                {selectedPatient.allergies.join(", ")}
              </Text>
            </View>
          )}
        </View>

        {poly && (
          <View style={{ gap: 8 }}>
            <View style={{ gap: 4 }}>
              <View style={styles.headerRow}>
                <Text style={[styles.metaLabel, { color: colors.muted }]}>Sodium</Text>
                <Text
                  style={[
                    styles.metaVal,
                    { color: poly.sodium_limit_exceeded ? colors.danger : colors.ink },
                  ]}
                >
                  {poly.daily_excipient_sodium_mg}/{poly.daily_sodium_limit_mg} mg
                </Text>
              </View>
              <View style={[styles.track, { backgroundColor: colors.slateBorder }]}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${sodiumPct}%`,
                      backgroundColor: poly.sodium_limit_exceeded
                        ? colors.danger
                        : colors.primary,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={styles.kpiRow}>
              <View
                style={[
                  styles.kpiTile,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>Sugar</Text>
                <Text style={[styles.kpiVal, { color: colors.ink }]}>
                  {poly.daily_excipient_sugar_mg} mg
                </Text>
              </View>
              <View
                style={[
                  styles.kpiTile,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>Meds</Text>
                <Text style={[styles.kpiVal, { color: colors.ink }]}>
                  {poly.total_active_medications}
                </Text>
              </View>
              <View
                style={[
                  styles.kpiTile,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.kpiLabel, { color: colors.muted }]}>Flags</Text>
                <Text
                  style={[
                    styles.kpiVal,
                    { color: unresolvedAlerts.length > 0 ? colors.danger : colors.safe },
                  ]}
                >
                  {unresolvedAlerts.length}
                </Text>
              </View>
            </View>

            {unresolvedAlerts.map((alert) => (
              <View
                key={alert.id}
                style={[
                  styles.conflictPillRow,
                  {
                    backgroundColor: colors.dangerSoft,
                    borderColor: colors.dangerBorder,
                  },
                ]}
              >
                <Text style={[styles.conflictName, { color: colors.dangerText }]}>
                  {alert.excipient_name} · {alert.brand_name}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Active Regimen */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.headerRow}>
          <Text style={[styles.cardTitle, { color: colors.ink }]}>
            Regimen ({(profile?.active_prescriptions || []).length})
          </Text>
          {loading && <ActivityIndicator size="small" color={colors.primary} />}
        </View>

        {!profile && loading ? (
          <ActivityIndicator color={colors.primary} style={{ paddingVertical: 10 }} />
        ) : (profile?.active_prescriptions || []).length === 0 ? (
          <Text style={[styles.emptyText, { color: colors.muted }]}>No medications</Text>
        ) : (
          (profile?.active_prescriptions || []).map((rx) => {
            const isRemoving = removingId === rx.id;
            return (
              <View
                key={rx.id}
                style={[
                  styles.rxBox,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.rxTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rxBrand, { color: colors.ink }]}>
                      {rx.brand_name}
                    </Text>
                    <Text style={[styles.rxMeta, { color: colors.muted }]}>
                      {rx.active_salt} ({rx.strength}) · {rx.doses_per_day}x/d
                    </Text>
                  </View>

                  <Pressable
                    disabled={isRemoving}
                    onPress={() => confirmRemove(rx.id, rx.brand_name)}
                    style={[
                      styles.removeBtn,
                      {
                        backgroundColor: colors.card,
                        borderColor: colors.dangerBorder,
                        opacity: isRemoving ? 0.5 : 1,
                      },
                    ]}
                  >
                    {isRemoving ? (
                      <ActivityIndicator size="small" color={colors.danger} />
                    ) : (
                      <Trash2 size={13} color={colors.danger} />
                    )}
                    <Text style={[styles.removeText, { color: colors.danger }]}>
                      Remove
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.chipWrap}>
                  {rx.excipients.map((exc) => {
                    const style = getCategoryStyle(exc.category, colors);
                    return (
                      <View
                        key={`${rx.id}-${exc.name}`}
                        style={[
                          styles.excChip,
                          { backgroundColor: style.bg, borderColor: style.border },
                        ]}
                      >
                        <Text style={[styles.excText, { color: style.text }]}>
                          {exc.name} {exc.mg_per_unit}mg
                        </Text>
                      </View>
                    );
                  })}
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
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  modeSwitch: {
    flexDirection: "row",
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  modeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  modeBtnText: {
    fontSize: 11,
    fontWeight: "700",
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    gap: 6,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 8,
    fontSize: 13,
  },
  dropdown: {
    borderRadius: RADII.md,
    borderWidth: 1,
    overflow: "hidden",
  },
  dropdownScroll: {
    maxHeight: 200,
  },
  dropdownItem: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 2,
  },
  dropdownBrand: {
    fontSize: 13,
    fontWeight: "700",
  },
  dropdownSub: {
    fontSize: 11,
  },
  noMatch: {
    padding: 10,
    fontSize: 12,
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  stepperBtn: {
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  stepperValue: {
    minWidth: 28,
    textAlign: "center",
    fontSize: 13,
    fontWeight: "700",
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
    fontWeight: "700",
  },
  pickerBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  pickerBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  previewStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 7,
  },
  previewThumb: {
    width: 42,
    height: 42,
    borderRadius: RADII.sm,
  },
  previewName: {
    fontSize: 12,
    fontWeight: "600",
  },
  previewSize: {
    fontSize: 10,
  },
  errBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 9,
  },
  errText: {
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
  },
  analysisBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 9,
  },
  analysisTitle: {
    fontSize: 12,
    fontWeight: "700",
  },
  extractedRow: {
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 2,
  },
  allergyTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADII.pill,
  },
  allergyTagText: {
    fontSize: 10,
    fontWeight: "700",
  },
  metaLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  metaVal: {
    fontSize: 12,
    fontWeight: "800",
  },
  track: {
    height: 7,
    borderRadius: RADII.pill,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: RADII.pill,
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
    fontSize: 14,
    fontWeight: "800",
  },
  conflictPillRow: {
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  conflictName: {
    fontSize: 11,
    fontWeight: "700",
  },
  rxBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
    gap: 7,
  },
  rxTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  rxBrand: {
    fontSize: 13,
    fontWeight: "700",
  },
  rxMeta: {
    fontSize: 11,
  },
  removeBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  removeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
  },
  excChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  excText: {
    fontSize: 10,
    fontWeight: "600",
  },
});
