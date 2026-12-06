import React, { useState } from "react";
import {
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
  ArrowRight,
  CheckCircle2,
  HeartHandshake,
  LogIn,
  Moon,
  SlidersHorizontal,
  Stethoscope,
  Sun,
  UserPlus,
} from "lucide-react-native";
import { CuraWordmark } from "../components/CuraLogoMark";
import { useNurse } from "../context/NurseContext";
import { PREMADE_CAREGIVER_PROFILES } from "../data/caregiverProfiles";
import { PREMADE_NURSE_PROFILES } from "../data/nurseProfiles";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";
import { AppUserRole } from "../types/cura";

const GENDER_OPTIONS = ["Female", "Male", "Other"] as const;
const RELATION_OPTIONS = [
  "Daughter / Son",
  "Spouse",
  "Family Member",
  "Home Care Aide",
] as const;

export function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { colors, isDark, toggleTheme } = useTheme();
  const {
    signIn,
    signInCaregiver,
    registerCustomCaregiver,
    loginCustomCaregiver,
    registeredCaregivers,
    setSettingsOpen,
    health,
    apiError,
  } = useNurse();

  const [role, setRole] = useState<AppUserRole>("caregiver");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");

  // Caregiver login fields
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Caregiver signup fields (mirrors AuthModal.jsx)
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState<string>("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [relation, setRelation] = useState<string>("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const statusDotColor = apiError
    ? colors.danger
    : health
    ? colors.safe
    : colors.warn;

  async function handleCaregiverLogin() {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await loginCustomCaregiver(loginIdentifier, loginPassword);
      if (!res.ok) {
        setError(res.error);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCaregiverSignup() {
    if (busy) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const res = await registerCustomCaregiver({
        name: fullName,
        age: Number(age),
        gender,
        phone,
        city,
        pincode,
        relation,
        email: signupEmail,
        password: signupPassword,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setLoginIdentifier(res.profile.email);
      setLoginPassword("");
      setSignupPassword("");
      setAuthMode("login");
      setNotice(`Profile created for ${res.profile.name}. Enter password to sign in.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.surface }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* Top Bar */}
      <View
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top, 12) + 8,
            borderBottomColor: colors.border,
            backgroundColor: colors.card,
          },
        ]}
      >
        <View style={styles.brandRow}>
          <CuraWordmark height={20} color={colors.ink} />
          <View
            style={[
              styles.tagPill,
              { backgroundColor: colors.tiffanySoft, borderColor: colors.tiffany },
            ]}
          >
            <Text style={[styles.tagText, { color: colors.ink }]}>v2.0</Text>
          </View>
        </View>

        <View style={styles.controlsRow}>
          <Pressable
            onPress={toggleTheme}
            accessibilityLabel="Toggle theme"
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {isDark ? (
              <Sun size={15} color={colors.muted} />
            ) : (
              <Moon size={15} color={colors.muted} />
            )}
          </Pressable>

          <Pressable
            onPress={() => setSettingsOpen(true)}
            accessibilityLabel="Server settings"
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <SlidersHorizontal size={15} color={colors.muted} />
            <View style={[styles.dot, { backgroundColor: statusDotColor }]} />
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
        {/* Role Switcher: Caregiver vs Nurse */}
        <View
          style={[
            styles.roleSwitch,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Pressable
            onPress={() => {
              setRole("caregiver");
              setError("");
            }}
            style={[
              styles.roleBtn,
              role === "caregiver" && { backgroundColor: colors.primary },
            ]}
          >
            <HeartHandshake
              size={16}
              color={role === "caregiver" ? colors.white : colors.muted}
            />
            <Text
              style={[
                styles.roleBtnText,
                { color: role === "caregiver" ? colors.white : colors.muted },
              ]}
            >
              Caregiver
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setRole("nurse");
              setError("");
            }}
            style={[
              styles.roleBtn,
              role === "nurse" && { backgroundColor: colors.primary },
            ]}
          >
            <Stethoscope
              size={16}
              color={role === "nurse" ? colors.white : colors.muted}
            />
            <Text
              style={[
                styles.roleBtnText,
                { color: role === "nurse" ? colors.white : colors.muted },
              ]}
            >
              Visiting Nurse
            </Text>
          </Pressable>
        </View>

        {role === "nurse" ? (
          /* NURSE LOGIN — Sample Profiles Only (Unchanged, No Sign Up) */
          <View style={styles.sectionBlock}>
            <Text style={[styles.heading, { color: colors.ink }]}>Nurse Sign In</Text>

            <View style={styles.grid}>
              {PREMADE_NURSE_PROFILES.map((profile) => (
                <Pressable
                  key={profile.id}
                  onPress={() => signIn(profile)}
                  style={({ pressed }) => [
                    styles.block,
                    {
                      backgroundColor: colors.card,
                      borderColor: pressed ? colors.primary : colors.border,
                      transform: [{ scale: pressed ? 0.98 : 1 }],
                    },
                  ]}
                >
                  <View style={styles.blockTop}>
                    <View
                      style={[
                        styles.avatar,
                        {
                          backgroundColor: colors.tiffanySoft,
                          borderColor: colors.tiffany,
                        },
                      ]}
                    >
                      <Text style={[styles.avatarText, { color: colors.primary }]}>
                        {profile.initials}
                      </Text>
                    </View>
                    <ArrowRight size={15} color={colors.primary} />
                  </View>

                  <View style={styles.blockBody}>
                    <Text
                      style={[styles.profileName, { color: colors.ink }]}
                      numberOfLines={1}
                    >
                      {profile.name}
                    </Text>
                    <Text
                      style={[styles.profileClinic, { color: colors.muted }]}
                      numberOfLines={1}
                    >
                      {profile.clinicName} · {profile.specialty}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          /* CAREGIVER LOGIN: Custom Account Sign In / Sign Up + Sample Profiles */
          <View style={styles.sectionBlock}>
            <View
              style={[
                styles.authCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.authHeaderRow}>
                <Text style={[styles.cardHeading, { color: colors.ink }]}>
                  {authMode === "login" ? "Caregiver Login" : "Caregiver Sign Up"}
                </Text>

                <View
                  style={[
                    styles.modeTabs,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <Pressable
                    onPress={() => {
                      setAuthMode("login");
                      setError("");
                    }}
                    style={[
                      styles.modePill,
                      authMode === "login" && { backgroundColor: colors.primary },
                    ]}
                  >
                    <LogIn
                      size={12}
                      color={authMode === "login" ? colors.white : colors.muted}
                    />
                    <Text
                      style={[
                        styles.modePillText,
                        { color: authMode === "login" ? colors.white : colors.muted },
                      ]}
                    >
                      Log In
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setAuthMode("signup");
                      setError("");
                      setNotice("");
                    }}
                    style={[
                      styles.modePill,
                      authMode === "signup" && { backgroundColor: colors.primary },
                    ]}
                  >
                    <UserPlus
                      size={12}
                      color={authMode === "signup" ? colors.white : colors.muted}
                    />
                    <Text
                      style={[
                        styles.modePillText,
                        { color: authMode === "signup" ? colors.white : colors.muted },
                      ]}
                    >
                      Sign Up
                    </Text>
                  </Pressable>
                </View>
              </View>

              {Boolean(notice) && (
                <View
                  style={[
                    styles.noticeBox,
                    {
                      backgroundColor: colors.safeSoft,
                      borderColor: colors.safeBorder,
                    },
                  ]}
                >
                  <CheckCircle2 size={15} color={colors.safe} />
                  <Text style={[styles.noticeText, { color: colors.safeText }]}>
                    {notice}
                  </Text>
                </View>
              )}

              {authMode === "login" ? (
                <View style={styles.formGap}>
                  <TextInput
                    value={loginIdentifier}
                    onChangeText={setLoginIdentifier}
                    placeholder="Email or mobile"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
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
                    value={loginPassword}
                    onChangeText={setLoginPassword}
                    placeholder="Password"
                    placeholderTextColor={colors.muted}
                    secureTextEntry
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        color: colors.ink,
                      },
                    ]}
                  />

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
                      <Text style={[styles.errText, { color: colors.dangerText }]}>
                        {error}
                      </Text>
                      {error.includes("Sign up") && (
                        <Pressable
                          onPress={() => {
                            setAuthMode("signup");
                            setError("");
                          }}
                        >
                          <Text style={[styles.errAction, { color: colors.primary }]}>
                            Sign up →
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}

                  <Pressable
                    onPress={handleCaregiverLogin}
                    disabled={busy}
                    style={[
                      styles.submitBtn,
                      { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 },
                    ]}
                  >
                    <Text style={[styles.submitText, { color: colors.white }]}>
                      Sign In as Caregiver
                    </Text>
                    <ArrowRight size={15} color={colors.white} />
                  </Pressable>

                  {registeredCaregivers.length > 0 && (
                    <Text style={[styles.savedHint, { color: colors.muted }]}>
                      {registeredCaregivers.length} custom profile(s) saved on this device
                    </Text>
                  )}
                </View>
              ) : (
                <View style={styles.formGap}>
                  <TextInput
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="Full name *"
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

                  <View style={styles.twoCol}>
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
                    <TextInput
                      value={phone}
                      onChangeText={setPhone}
                      placeholder="10-digit mobile *"
                      placeholderTextColor={colors.muted}
                      keyboardType="phone-pad"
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
                  </View>

                  <View style={styles.chipGroup}>
                    {GENDER_OPTIONS.map((g) => {
                      const active = gender === g;
                      return (
                        <Pressable
                          key={g}
                          onPress={() => setGender(g)}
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
                            {g}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.twoCol}>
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
                        styles.colSmall,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                          color: colors.ink,
                        },
                      ]}
                    />
                  </View>

                  <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                    Relationship *
                  </Text>
                  <View style={styles.chipGroup}>
                    {RELATION_OPTIONS.map((rel) => {
                      const active = relation === rel;
                      return (
                        <Pressable
                          key={rel}
                          onPress={() => setRelation(rel)}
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
                            {rel}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <TextInput
                    value={signupEmail}
                    onChangeText={setSignupEmail}
                    placeholder="Email *"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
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
                    value={signupPassword}
                    onChangeText={setSignupPassword}
                    placeholder="Password * (min 6)"
                    placeholderTextColor={colors.muted}
                    secureTextEntry
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        color: colors.ink,
                      },
                    ]}
                  />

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
                      <Text style={[styles.errText, { color: colors.dangerText }]}>
                        {error}
                      </Text>
                    </View>
                  )}

                  <Pressable
                    onPress={handleCaregiverSignup}
                    disabled={busy}
                    style={[
                      styles.submitBtn,
                      { backgroundColor: colors.primary, opacity: busy ? 0.6 : 1 },
                    ]}
                  >
                    <Text style={[styles.submitText, { color: colors.white }]}>
                      Create Caregiver Profile
                    </Text>
                    <ArrowRight size={15} color={colors.white} />
                  </Pressable>
                </View>
              )}
            </View>

            {/* Sample Caregiver Profiles (One-Tap, No Sign Up) */}
            <View style={styles.sampleSection}>
              <Text style={[styles.sampleHeading, { color: colors.muted }]}>
                SAMPLE CAREGIVER PROFILES
              </Text>
              <View style={styles.grid}>
                {PREMADE_CAREGIVER_PROFILES.map((profile) => (
                  <Pressable
                    key={profile.id}
                    onPress={() => signInCaregiver(profile)}
                    style={({ pressed }) => [
                      styles.block,
                      {
                        backgroundColor: colors.card,
                        borderColor: pressed ? colors.burnt : colors.border,
                        transform: [{ scale: pressed ? 0.98 : 1 }],
                      },
                    ]}
                  >
                    <View style={styles.blockTop}>
                      <View
                        style={[
                          styles.avatar,
                          {
                            backgroundColor: colors.burntSoft,
                            borderColor: colors.burnt,
                          },
                        ]}
                      >
                        <Text style={[styles.avatarText, { color: colors.burnt }]}>
                          {profile.initials}
                        </Text>
                      </View>
                      <ArrowRight size={15} color={colors.burnt} />
                    </View>

                    <View style={styles.blockBody}>
                      <Text
                        style={[styles.profileName, { color: colors.ink }]}
                        numberOfLines={1}
                      >
                        {profile.name}
                      </Text>
                      <Text
                        style={[styles.profileClinic, { color: colors.muted }]}
                        numberOfLines={1}
                      >
                        {profile.subtitle || `${profile.relation} · ${profile.city}`}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            </View>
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
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  tagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  tagText: {
    fontSize: 11,
    fontWeight: "800",
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    position: "absolute",
    top: 4,
    right: 4,
  },
  content: {
    padding: 16,
    gap: 14,
  },
  roleSwitch: {
    flexDirection: "row",
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  roleBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  roleBtnText: {
    fontSize: 13,
    fontWeight: "800",
  },
  sectionBlock: {
    gap: 14,
  },
  heading: {
    fontSize: 21,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  authCard: {
    borderRadius: RADII.xl,
    borderWidth: 1.5,
    padding: 15,
    gap: 12,
  },
  authHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardHeading: {
    fontSize: 17,
    fontWeight: "800",
  },
  modeTabs: {
    flexDirection: "row",
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 3,
    gap: 3,
  },
  modePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  modePillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  formGap: {
    gap: 9,
  },
  input: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  twoCol: {
    flexDirection: "row",
    gap: 8,
  },
  colSmall: {
    width: 96,
  },
  colFlex: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "700",
    marginTop: 2,
  },
  chipGroup: {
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
  noticeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  errBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
  },
  errText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  errAction: {
    fontSize: 12,
    fontWeight: "800",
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
  savedHint: {
    fontSize: 11,
    textAlign: "center",
    fontWeight: "600",
  },
  sampleSection: {
    gap: 9,
  },
  sampleHeading: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  block: {
    width: "47.8%",
    flexGrow: 1,
    borderRadius: RADII.xl,
    borderWidth: 1.5,
    padding: 14,
    gap: 12,
    minHeight: 112,
    justifyContent: "space-between",
  },
  blockTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 13,
    fontWeight: "800",
  },
  blockBody: {
    gap: 2,
  },
  profileName: {
    fontSize: 14,
    fontWeight: "700",
  },
  profileClinic: {
    fontSize: 11,
    fontWeight: "500",
  },
});
