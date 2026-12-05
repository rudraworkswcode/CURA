import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  CheckCircle2,
  ExternalLink,
  PhoneCall,
  RotateCcw,
  Server,
  Wifi,
  X,
} from "lucide-react-native";
import { LIVE_WEB_APP_URL } from "../api/client";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";

export function SettingsModal() {
  const { colors } = useTheme();
  const {
    apiBaseUrl,
    doctorTelegramUsername,
    doctorPhone,
    health,
    settingsOpen,
    setSettingsOpen,
    testAndSaveApiUrl,
    saveApiUrlWithoutTest,
    resetApiUrl,
    updateDoctorContact,
    refreshPatients,
  } = useNurse();

  const [urlInput, setUrlInput] = useState(apiBaseUrl);
  const [testingUrl, setTestingUrl] = useState(false);
  const [urlNotice, setUrlNotice] = useState("");
  const [urlError, setUrlError] = useState("");

  const [tgInput, setTgInput] = useState(doctorTelegramUsername);
  const [phoneInput, setPhoneInput] = useState(doctorPhone);
  const [contactNotice, setContactNotice] = useState("");

  useEffect(() => {
    if (!settingsOpen) return;
    setUrlInput(apiBaseUrl);
    setUrlNotice("");
    setUrlError("");
    setTgInput(doctorTelegramUsername);
    setPhoneInput(doctorPhone);
    setContactNotice("");
  }, [settingsOpen, apiBaseUrl, doctorTelegramUsername, doctorPhone]);

  async function handleTestAndSave() {
    if (!urlInput.trim()) return;
    setTestingUrl(true);
    setUrlError("");
    setUrlNotice("");
    try {
      const { url } = await testAndSaveApiUrl(urlInput);
      setUrlInput(url);
      setUrlNotice("Connected");
      await refreshPatients(null, false);
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : "Failed");
    } finally {
      setTestingUrl(false);
    }
  }

  async function handleSaveAnyway() {
    if (!urlInput.trim()) return;
    setUrlError("");
    const saved = await saveApiUrlWithoutTest(urlInput);
    setUrlInput(saved);
    setUrlNotice("Saved");
  }

  async function handleResetUrl() {
    setUrlError("");
    const def = await resetApiUrl();
    setUrlInput(def);
    setUrlNotice("Reset");
  }

  async function handleSaveContact() {
    await updateDoctorContact({
      telegramUsername: tgInput,
      phone: phoneInput,
    });
    setContactNotice("Saved");
  }

  return (
    <Modal
      visible={settingsOpen}
      transparent
      animationType="slide"
      onRequestClose={() => setSettingsOpen(false)}
    >
      <KeyboardAvoidingView
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setSettingsOpen(false)}
        />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.titleRow}>
              <Server size={16} color={colors.primary} />
              <Text style={[styles.title, { color: colors.ink }]}>Settings</Text>
            </View>
            <View style={styles.headerRight}>
              <Pressable
                onPress={() => Linking.openURL(LIVE_WEB_APP_URL).catch(() => {})}
                style={styles.webLink}
              >
                <Text style={[styles.webLinkText, { color: colors.primary }]}>Web</Text>
                <ExternalLink size={12} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={() => setSettingsOpen(false)}
                style={[
                  styles.closeBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <X size={15} color={colors.muted} />
              </Pressable>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {/* API Server Section */}
            <View
              style={[
                styles.section,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: colors.ink }]}>API Server</Text>

              {health && (
                <View
                  style={[
                    styles.healthStrip,
                    { backgroundColor: colors.safeSoft, borderColor: colors.safeBorder },
                  ]}
                >
                  <Wifi size={13} color={colors.safe} />
                  <Text
                    style={[styles.healthText, { color: colors.safeText }]}
                    numberOfLines={1}
                  >
                    Online · {apiBaseUrl}
                  </Text>
                </View>
              )}

              <TextInput
                value={urlInput}
                onChangeText={setUrlInput}
                placeholder="https://cura-f8uw.onrender.com/api/v1"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.ink,
                  },
                ]}
              />

              {Boolean(urlNotice) && (
                <View
                  style={[
                    styles.feedbackBox,
                    { backgroundColor: colors.safeSoft, borderColor: colors.safeBorder },
                  ]}
                >
                  <CheckCircle2 size={14} color={colors.safe} />
                  <Text style={[styles.feedbackText, { color: colors.safeText }]}>
                    {urlNotice}
                  </Text>
                </View>
              )}

              {Boolean(urlError) && (
                <View
                  style={[
                    styles.feedbackBox,
                    { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
                  ]}
                >
                  <Text style={[styles.feedbackText, { color: colors.dangerText }]}>
                    {urlError}
                  </Text>
                </View>
              )}

              <View style={styles.btnRow}>
                <Pressable
                  onPress={handleTestAndSave}
                  disabled={testingUrl}
                  style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                >
                  {testingUrl ? (
                    <ActivityIndicator size="small" color={colors.white} />
                  ) : (
                    <Wifi size={14} color={colors.white} />
                  )}
                  <Text style={[styles.primaryBtnText, { color: colors.white }]}>
                    {testingUrl ? "Testing..." : "Test & Save"}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleSaveAnyway}
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>Save</Text>
                </Pressable>

                <Pressable
                  onPress={handleResetUrl}
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <RotateCcw size={13} color={colors.muted} />
                  <Text style={[styles.secondaryBtnText, { color: colors.muted }]}>
                    Live
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Emergency SOS Doctor Contact */}
            <View
              style={[
                styles.section,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.titleRow}>
                <PhoneCall size={14} color={colors.danger} />
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                  SOS Doctor Call Target
                </Text>
              </View>

              <TextInput
                value={tgInput}
                onChangeText={setTgInput}
                placeholder="Doctor Telegram username (without @)"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.ink,
                  },
                ]}
              />

              <TextInput
                value={phoneInput}
                onChangeText={setPhoneInput}
                placeholder="Fallback phone (+91...)"
                placeholderTextColor={colors.muted}
                keyboardType="phone-pad"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.ink,
                  },
                ]}
              />

              {Boolean(contactNotice) && (
                <View
                  style={[
                    styles.feedbackBox,
                    { backgroundColor: colors.safeSoft, borderColor: colors.safeBorder },
                  ]}
                >
                  <CheckCircle2 size={14} color={colors.safe} />
                  <Text style={[styles.feedbackText, { color: colors.safeText }]}>
                    {contactNotice}
                  </Text>
                </View>
              )}

              <Pressable
                onPress={handleSaveContact}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.primaryBtnText, { color: colors.white }]}>
                  Save SOS Contact
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "86%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  webLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  webLinkText: {
    fontSize: 12,
    fontWeight: "700",
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    padding: 14,
    gap: 12,
    paddingBottom: 30,
  },
  section: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 12,
    gap: 9,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  healthStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  healthText: {
    flex: 1,
    fontSize: 11,
    fontWeight: "600",
  },
  input: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
  },
  feedbackBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADII.sm,
    borderWidth: 1,
    padding: 9,
  },
  feedbackText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  btnRow: {
    flexDirection: "row",
    gap: 8,
  },
  primaryBtn: {
    flex: 1,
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
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: "600",
  },
});
