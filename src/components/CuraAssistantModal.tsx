import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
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
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react-native";
import { curaApi } from "../api/client";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

const CAREGIVER_SUGGESTIONS = [
  "Summarize excipient risks",
  "When to use Nurse Mode?",
  "How does 10-day drift work?",
];

export function CuraAssistantModal() {
  const { colors } = useTheme();
  const {
    activeRole,
    selectedPatient,
    assistantOpen,
    setAssistantOpen,
  } = useNurse();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);

  async function sendMessage(rawText?: string) {
    const text = (rawText ?? input).trim();
    if (!text || busy) return;

    const history = messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", content: text },
    ]);
    if (rawText === undefined) setInput("");
    setError("");
    setBusy(true);

    try {
      const res = await curaApi.chatWithAssistant({
        message: text,
        history,
        user_role: activeRole || "caregiver",
        patient_id: selectedPatient?.id || null,
        current_page: "mobile-portal",
      });
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", content: res.reply },
      ]);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Assistant unreachable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      visible={assistantOpen}
      transparent
      animationType="slide"
      onRequestClose={() => setAssistantOpen(false)}
    >
      <KeyboardAvoidingView
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setAssistantOpen(false)}
        />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.logoBadge, { backgroundColor: colors.primary }]}>
                <Sparkles size={15} color={colors.white} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.ink }]}>CURA AI</Text>
                <Text style={[styles.subtitle, { color: colors.muted }]} numberOfLines={1}>
                  {selectedPatient
                    ? `${activeRole || "caregiver"} · ${selectedPatient.full_name}`
                    : activeRole || "caregiver"}
                </Text>
              </View>
            </View>

            <View style={styles.headerActions}>
              {messages.length > 0 && (
                <Pressable
                  onPress={() => {
                    setMessages([]);
                    setError("");
                  }}
                  style={[
                    styles.iconBtn,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <RotateCcw size={14} color={colors.muted} />
                </Pressable>
              )}
              <Pressable
                onPress={() => setAssistantOpen(false)}
                style={[
                  styles.iconBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <X size={15} color={colors.muted} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.msgList}
            contentContainerStyle={styles.msgContent}
            keyboardShouldPersistTaps="handled"
          >
            {messages.length === 0 ? (
              <View style={styles.suggestions}>
                {CAREGIVER_SUGGESTIONS.map((q) => (
                  <Pressable
                    key={q}
                    onPress={() => sendMessage(q)}
                    style={[
                      styles.suggestionChip,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.suggestionText, { color: colors.ink }]}>
                      {q}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              messages.map((m) => {
                const isUser = m.role === "user";
                return (
                  <View
                    key={m.id}
                    style={[
                      styles.bubbleWrap,
                      isUser ? styles.bubbleWrapRight : styles.bubbleWrapLeft,
                    ]}
                  >
                    <View
                      style={[
                        styles.bubble,
                        isUser
                          ? { backgroundColor: colors.primary }
                          : {
                              backgroundColor: colors.surface,
                              borderColor: colors.border,
                              borderWidth: 1,
                            },
                      ]}
                    >
                      <Text
                        style={[
                          styles.bubbleText,
                          { color: isUser ? colors.white : colors.ink },
                        ]}
                      >
                        {m.content}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}

            {busy && (
              <View style={[styles.thinkingPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.thinkingText, { color: colors.muted }]}>
                  Thinking...
                </Text>
              </View>
            )}

            {Boolean(error) && (
              <View
                style={[
                  styles.errBox,
                  { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
                ]}
              >
                <ShieldAlert size={14} color={colors.danger} />
                <Text style={[styles.errText, { color: colors.dangerText }]}>{error}</Text>
              </View>
            )}
          </ScrollView>

          <View
            style={[
              styles.inputBar,
              { backgroundColor: colors.surface, borderTopColor: colors.border },
            ]}
          >
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Ask CURA AI..."
              placeholderTextColor={colors.muted}
              editable={!busy}
              onSubmitEditing={() => sendMessage()}
              style={[
                styles.input,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  color: colors.ink,
                },
              ]}
            />
            <Pressable
              onPress={() => sendMessage()}
              disabled={busy || !input.trim()}
              style={[
                styles.sendBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: busy || !input.trim() ? 0.45 : 1,
                },
              ]}
            >
              <Send size={15} color={colors.white} />
            </Pressable>
          </View>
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
    height: "78%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    flex: 1,
  },
  logoBadge: {
    width: 32,
    height: 32,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 14,
    fontWeight: "800",
  },
  subtitle: {
    fontSize: 11,
    textTransform: "capitalize",
  },
  headerActions: {
    flexDirection: "row",
    gap: 6,
  },
  iconBtn: {
    width: 31,
    height: 31,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  msgList: {
    flex: 1,
  },
  msgContent: {
    padding: 14,
    gap: 10,
  },
  suggestions: {
    gap: 8,
  },
  suggestionChip: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  suggestionText: {
    fontSize: 13,
    fontWeight: "700",
  },
  bubbleWrap: {
    flexDirection: "row",
  },
  bubbleWrapRight: {
    justifyContent: "flex-end",
  },
  bubbleWrapLeft: {
    justifyContent: "flex-start",
  },
  bubble: {
    maxWidth: "85%",
    borderRadius: RADII.lg,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  bubbleText: {
    fontSize: 13,
    lineHeight: 19,
  },
  thinkingPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  thinkingText: {
    fontSize: 11,
    fontWeight: "600",
  },
  errBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
  },
  errText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
  },
});
