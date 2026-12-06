import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowLeft,
  ArrowRight,
  Link2,
  LogOut,
  UserPlus,
} from "lucide-react-native";
import { CuraWordmark } from "../components/CuraLogoMark";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";

const CONDITION_OPTIONS = [
  { label: "Diabetes (T2)", value: "diabetes_t2" },
  { label: "Hypertension", value: "hypertension" },
  { label: "Hypothyroidism", value: "hypothyroidism" },
] as const;

export function PatientOnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const {
    activeCaregiver,
    patients,
    visiblePatients,
    addingPatient,
    setAddingPatient,
    createPatientAndLink,
    linkExistingPatient,
    signOut,
  } = useNurse();

  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [city, setCity] = useState(activeCaregiver?.city || "");
  const [pincode, setPincode] = useState(activeCaregiver?.pincode || "");
  const [conditions, setConditions] = useState<string[]>([]);
  const [allergiesText, setAllergiesText] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [caregiverName, setCaregiverName] = useState(activeCaregiver?.name || "");
  const [sodiumLimit, setSodiumLimit] = useState("50");
  const [showLinkList, setShowLinkList] = useState(false);

  const [busy, setBusy] = useState(false);
  const [linkingId, setLinkingId] = useState("");
  const [error, setError] = useState("");

  const canCancel = addingPatient && visiblePatients.length > 0;
  const linkedSet = new Set(activeCaregiver?.patientIds || []);
  const unlinkedPatients = patients.filter((p) => !linkedSet.has(p.id));

  function toggleCondition(val: string) {
    setConditions((prev) =>
      prev.includes(val) ? prev.filter((c) => c !== val) : [...prev, val]
    );
  }

  async function handleSubmit() {
    setError("");
    const cleanName = fullName.trim();
    const numericAge = Number(age);
    const cleanCity = city.trim();
    const cleanPincode = pincode.trim();
    const cleanDoctor = doctorName.trim();
    const cleanCaregiver = caregiverName.trim();
    const numericSodium = Number(sodiumLimit);

    if (!cleanName) {
      setError("Enter patient full name.");
      return;
    }
    if (!numericAge || numericAge < 1 || numericAge > 129) {
      setError("Enter a valid age (1–129).");
      return;
    }
    if (!cleanCity) {
      setError("Enter city.");
      return;
    }
    if (cleanPincode.length < 4) {
      setError("Enter pincode.");
      return;
    }
    if (!cleanDoctor) {
      setError("Enter supervising doctor name.");
      return;
    }
    if (!cleanCaregiver) {
      setError("Enter caregiver name.");
      return;
    }
    if (!numericSodium || numericSodium <= 0) {
      setError("Enter daily sodium limit (mg).");
      return;
    }

    setBusy(true);
    try {
      const parsedAllergies = allergiesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      await createPatientAndLink({
        full_name: cleanName,
        age: numericAge,
        city: cleanCity,
        pincode: cleanPincode,
        chronic_conditions: conditions,
        allergies: parsedAllergies,
        nurse_assisted_mode: false,
        doctor_name: cleanDoctor,
        caregiver_name: cleanCaregiver,
        daily_sodium_limit_mg: numericSodium,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save patient.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLinkExisting(patientId: string) {
    setLinkingId(patientId);
    setError("");
    try {
      await linkExistingPatient(patientId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to link patient.");
    } finally {
      setLinkingId("");
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.surface }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* Header */}
      <View
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top, 12) + 6,
            backgroundColor: colors.card,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <View style={styles.brandGroup}>
          <CuraWordmark height={18} color={colors.ink} />
          {activeCaregiver && (
            <View
              style={[
                styles.rolePill,
                { backgroundColor: colors.burntSoft, borderColor: colors.burnt },
              ]}
            >
              <Text style={[styles.rolePillText, { color: colors.burnt }]} numberOfLines={1}>
                {activeCaregiver.name}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.topActions}>
          {canCancel && (
            <Pressable
              onPress={() => setAddingPatient(false)}
              style={[
                styles.backBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <ArrowLeft size={13} color={colors.ink} />
              <Text style={[styles.backBtnText, { color: colors.ink }]}>Back</Text>
            </Pressable>
          )}
          <Pressable
            onPress={signOut}
            style={[
              styles.outBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <LogOut size={13} color={colors.burnt} />
            <Text style={[styles.outBtnText, { color: colors.burnt }]}>Out</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 20) + 20 },
        ]}
      >
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={[styles.heroBar, { backgroundColor: colors.burnt }]}>
            <UserPlus size={18} color={colors.white} />
            <Text style={[styles.heroTitle, { color: colors.white }]}>Add Patient</Text>
          </View>

          <View style={styles.formBody}>
            <View style={styles.row}>
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder="Patient full name *"
                placeholderTextColor={colors.muted}
                style={[
                  styles.input,
                  styles.colFlex,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    color: colors.ink,
                  },
                ]}
              />
              <TextInput
                value={age}
                onChangeText={setAge}
                placeholder="Age *"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                style={[
                  styles.input,
                  styles.colSmall,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    color: colors.ink,
                  },
                ]}
              />
            </View>

            <View style={styles.row}>
              <TextInput
                value={city}
                onChangeText={setCity}
                placeholder="City *"
                placeholderTextColor={colors.muted}
                style={[
                  styles.input,
                  styles.colFlex,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    color: colors.ink,
                  },
                ]}
              />
              <TextInput
                value={pincode}
                onChangeText={setPincode}
                placeholder="Pincode *"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                style={[
                  styles.input,
                  styles.colMed,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    color: colors.ink,
                  },
                ]}
              />
            </View>

            <View style={styles.sectionGroup}>
              <Text style={[styles.label, { color: colors.muted }]}>
                Chronic Conditions
              </Text>
              <View style={styles.chipRow}>
                {CONDITION_OPTIONS.map((opt) => {
                  const active = conditions.includes(opt.value);
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => toggleCondition(opt.value)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.surface,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? colors.white : colors.ink },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <TextInput
              value={allergiesText}
              onChangeText={setAllergiesText}
              placeholder="Allergies (comma-separated, optional)"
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

            <TextInput
              value={doctorName}
              onChangeText={setDoctorName}
              placeholder="Supervising doctor *"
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

            <View style={styles.row}>
              <TextInput
                value={caregiverName}
                onChangeText={setCaregiverName}
                placeholder="Caregiver name *"
                placeholderTextColor={colors.muted}
                style={[
                  styles.input,
                  styles.colFlex,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    color: colors.ink,
                  },
                ]}
              />
              <TextInput
                value={sodiumLimit}
                onChangeText={setSodiumLimit}
                placeholder="Na mg *"
                placeholderTextColor={colors.muted}
                keyboardType="decimal-pad"
                style={[
                  styles.input,
                  styles.colMed,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    color: colors.ink,
                  },
                ]}
              />
            </View>

            {Boolean(error) && (
              <View
                style={[
                  styles.errBox,
                  {
                    backgroundColor: colors.dangerSoft,
                    borderColor: colors.dangerBorder,
                  },
                ]}
              >
                <Text style={[styles.errText, { color: colors.dangerText }]}>{error}</Text>
              </View>
            )}

            <Pressable
              onPress={handleSubmit}
              disabled={busy}
              style={[
                styles.submitBtn,
                { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 },
              ]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <>
                  <Text style={[styles.submitText, { color: colors.white }]}>
                    Save & Enter Portal
                  </Text>
                  <ArrowRight size={15} color={colors.white} />
                </>
              )}
            </Pressable>
          </View>
        </View>

        {/* Optional quick-link to an existing patient on the live server */}
        {unlinkedPatients.length > 0 && (
          <View
            style={[
              styles.linkCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Pressable
              onPress={() => setShowLinkList((v) => !v)}
              style={styles.linkHeader}
            >
              <View style={styles.linkTitleRow}>
                <Link2 size={14} color={colors.primary} />
                <Text style={[styles.linkTitle, { color: colors.ink }]}>
                  Link Existing Patient ({unlinkedPatients.length})
                </Text>
              </View>
              <Text style={[styles.linkToggle, { color: colors.primary }]}>
                {showLinkList ? "Hide" : "Show"}
              </Text>
            </Pressable>

            {showLinkList && (
              <View style={styles.linkList}>
                {unlinkedPatients.map((p) => {
                  const isBusy = linkingId === p.id;
                  return (
                    <Pressable
                      key={p.id}
                      disabled={isBusy}
                      onPress={() => handleLinkExisting(p.id)}
                      style={[
                        styles.linkItem,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.linkName, { color: colors.ink }]}>
                          {p.full_name} ({p.age})
                        </Text>
                        <Text style={[styles.linkMeta, { color: colors.muted }]}>
                          {p.city} · {p.doctor_name}
                        </Text>
                      </View>
                      {isBusy ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : (
                        <Text style={[styles.linkAction, { color: colors.primary }]}>
                          Link →
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  brandGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  rolePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    borderWidth: 1,
    flexShrink: 1,
  },
  rolePillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 31,
    paddingHorizontal: 10,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  backBtnText: {
    fontSize: 11,
    fontWeight: "700",
  },
  outBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 31,
    paddingHorizontal: 10,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  outBtnText: {
    fontSize: 11,
    fontWeight: "700",
  },
  content: {
    padding: 14,
    gap: 12,
  },
  card: {
    borderRadius: RADII.xl,
    borderWidth: 1.5,
    overflow: "hidden",
  },
  heroBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 15,
    paddingVertical: 13,
  },
  heroTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  formBody: {
    padding: 14,
    gap: 10,
  },
  row: {
    flexDirection: "row",
    gap: 8,
  },
  colFlex: {
    flex: 1,
  },
  colSmall: {
    width: 80,
  },
  colMed: {
    width: 108,
  },
  input: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
  },
  sectionGroup: {
    gap: 6,
  },
  label: {
    fontSize: 11,
    fontWeight: "700",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 11,
    fontWeight: "700",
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
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 12,
    borderRadius: RADII.md,
    marginTop: 2,
  },
  submitText: {
    fontSize: 14,
    fontWeight: "800",
  },
  linkCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  linkHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  linkTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  linkTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  linkToggle: {
    fontSize: 12,
    fontWeight: "700",
  },
  linkList: {
    gap: 7,
  },
  linkItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
  },
  linkName: {
    fontSize: 13,
    fontWeight: "700",
  },
  linkMeta: {
    fontSize: 11,
    marginTop: 1,
  },
  linkAction: {
    fontSize: 12,
    fontWeight: "800",
  },
});
