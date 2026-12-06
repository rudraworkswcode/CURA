import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  CheckCircle2,
  ExternalLink,
  Radio,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react-native";
import { curaApi } from "../api/client";
import { useNurse } from "../context/NurseContext";
import { useTheme } from "../theme/ThemeContext";
import { RADII } from "../theme/tokens";
import { TelegramBotStatusResponse, TelegramPreviewResponse } from "../types/cura";

const ROLE_FILTERS = [
  { id: "", label: "All" },
  { id: "doctor", label: "Doctor" },
  { id: "caregiver", label: "Caregiver" },
  { id: "volunteer", label: "Volunteer" },
] as const;

export function TelegramAlertsScreen() {
  const { colors } = useTheme();
  const { selectedPatient, activeCaregiver, refreshKey, liveBot } = useNurse();

  const [roleFilter, setRoleFilter] = useState("");
  const [preview, setPreview] = useState<TelegramPreviewResponse>({
    telegram_mode: "live",
    total: 0,
    messages: [],
  });
  const [botStatus, setBotStatus] = useState<TelegramBotStatusResponse | null>(null);
  const [pingMessage, setPingMessage] = useState("");
  const [pingBusy, setPingBusy] = useState(false);
  const [pingFeedback, setPingFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const reqSeqRef = useRef(0);

  const loadMessages = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    setBusy(true);
    try {
      const [msgRes, statusRes] = await Promise.all([
        curaApi.getTelegramPreview({ recipientRole: roleFilter }),
        curaApi.getTelegramBotStatus().catch(() => null),
      ]);
      if (seq !== reqSeqRef.current) return;
      setPreview(msgRes);
      if (statusRes) setBotStatus(statusRes);
    } finally {
      if (seq === reqSeqRef.current) {
        setBusy(false);
      }
    }
  }, [roleFilter]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages, refreshKey]);

  useFocusEffect(
    useCallback(() => {
      loadMessages();
    }, [loadMessages])
  );

  const botUsername = botStatus?.bot_username || liveBot.bot_username || "cura1bot";
  const botLink = botStatus?.bot_link || liveBot.bot_link || `https://t.me/${botUsername}`;
  const isLive = (botStatus?.telegram_mode || preview.telegram_mode) === "live";
  const connectedCount =
    botStatus?.connected_subscribers ?? liveBot.connected_subscribers ?? 0;

  async function openTelegramBot() {
    const tgDeepLink = `tg://resolve?domain=${encodeURIComponent(botUsername)}`;
    try {
      const canOpen = await Linking.canOpenURL(tgDeepLink);
      if (canOpen) {
        await Linking.openURL(tgDeepLink);
        return;
      }
    } catch {
      // fall back to https link
    }
    Linking.openURL(botLink).catch(() => {});
  }

  async function handleSendPing() {
    if (pingBusy) return;
    const text =
      pingMessage.trim() ||
      `Check-in for ${selectedPatient?.full_name || "patient"} from ${
        activeCaregiver?.name || "Caregiver"
      }.`;
    setPingBusy(true);
    setPingFeedback(null);
    try {
      const res = await curaApi.sendTelegramPing({
        patient_id: selectedPatient?.id || null,
        actor_role: "caregiver",
        actor_name: activeCaregiver?.name || "Caregiver",
        message: text,
      });
      setPingMessage("");
      setPingFeedback({
        ok: res.delivery_status === "sent",
        text:
          res.delivery_status === "sent"
            ? `Sent to @${botUsername} (${res.connected_subscribers ?? connectedCount} chat).`
            : res.error_detail ||
              `Logged. Send /start in @${botUsername} for live push.`,
      });
      await loadMessages();
    } catch (err) {
      setPingFeedback({
        ok: false,
        text: err instanceof Error ? err.message : "Send failed",
      });
    } finally {
      setPingBusy(false);
    }
  }

  function confirmClear() {
    Alert.alert("Clear Alert Log", "Remove all logged alerts?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Clear",
        style: "destructive",
        onPress: async () => {
          await curaApi.clearTelegramPreview().catch(() => {});
          await loadMessages();
        },
      },
    ]);
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface }}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={busy}
          onRefresh={loadMessages}
          tintColor={colors.primary}
        />
      }
    >
      {/* Live @cura1bot Ping Card */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.botTopRow}>
          <View style={styles.botIdentity}>
            <View
              style={[
                styles.botIcon,
                { backgroundColor: colors.primarySoft, borderColor: colors.tiffany },
              ]}
            >
              <Radio size={17} color={colors.primary} />
            </View>
            <View style={{ gap: 2 }}>
              <View style={styles.botNameRow}>
                <Text style={[styles.botName, { color: colors.ink }]}>
                  @{botUsername}
                </Text>
                <View
                  style={[
                    styles.modeBadge,
                    {
                      backgroundColor: isLive ? colors.safeSoft : colors.primarySoft,
                      borderColor: isLive ? colors.safeBorder : colors.tiffany,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.liveDot,
                      { backgroundColor: isLive ? colors.safe : colors.primary },
                    ]}
                  />
                  <Text
                    style={[
                      styles.modeBadgeText,
                      { color: isLive ? colors.safeText : colors.primary },
                    ]}
                  >
                    {isLive ? "LIVE" : "PREVIEW"}
                  </Text>
                </View>
              </View>
              <Text style={[styles.subCount, { color: colors.muted }]}>
                {connectedCount} connected chat(s)
              </Text>
            </View>
          </View>

          <Pressable
            onPress={openTelegramBot}
            style={[
              styles.openBotBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.openBotText, { color: colors.primary }]}>Open</Text>
            <ExternalLink size={12} color={colors.primary} />
          </Pressable>
        </View>

        {connectedCount === 0 && (
          <View
            style={[
              styles.hintBox,
              { backgroundColor: colors.primarySoft, borderColor: colors.tiffany },
            ]}
          >
            <Text style={[styles.hintText, { color: colors.ink }]}>
              Send /start to @{botUsername} on Telegram to receive live pushes.
            </Text>
          </View>
        )}

        <View style={styles.pingRow}>
          <TextInput
            value={pingMessage}
            onChangeText={setPingMessage}
            placeholder={`Message @${botUsername}...`}
            placeholderTextColor={colors.muted}
            style={[
              styles.pingInput,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                color: colors.ink,
              },
            ]}
          />
          <Pressable
            onPress={handleSendPing}
            disabled={pingBusy}
            style={[
              styles.pingBtn,
              { backgroundColor: colors.primary, opacity: pingBusy ? 0.6 : 1 },
            ]}
          >
            {pingBusy ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <>
                <Send size={13} color={colors.white} />
                <Text style={[styles.pingBtnText, { color: colors.white }]}>Ping</Text>
              </>
            )}
          </Pressable>
        </View>

        {pingFeedback && (
          <View
            style={[
              styles.feedbackBox,
              {
                backgroundColor: pingFeedback.ok ? colors.safeSoft : colors.primarySoft,
                borderColor: pingFeedback.ok ? colors.safeBorder : colors.tiffany,
              },
            ]}
          >
            <CheckCircle2
              size={14}
              color={pingFeedback.ok ? colors.safe : colors.primary}
            />
            <Text
              style={[
                styles.feedbackText,
                { color: pingFeedback.ok ? colors.safeText : colors.ink },
              ]}
            >
              {pingFeedback.text}
            </Text>
          </View>
        )}
      </View>

      {/* Outbound Alert Log */}
      <View
        style={[
          styles.card,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.logHeader}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>
            Alert Log ({preview.messages.length})
          </Text>
          <View style={styles.logActions}>
            <Pressable
              onPress={loadMessages}
              disabled={busy}
              style={[
                styles.smallBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <RefreshCw size={12} color={colors.primary} />
            </Pressable>
            <Pressable
              onPress={confirmClear}
              style={[
                styles.smallBtn,
                { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
              ]}
            >
              <Trash2 size={12} color={colors.danger} />
            </Pressable>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {ROLE_FILTERS.map((f) => {
            const active = roleFilter === f.id;
            return (
              <Pressable
                key={f.id || "all"}
                onPress={() => setRoleFilter(f.id)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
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
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {preview.messages.length === 0 ? (
          <Text
            style={[
              styles.emptyText,
              { color: colors.muted, textAlign: "center", paddingVertical: 14 },
            ]}
          >
            {busy ? "Loading..." : "No alerts yet"}
          </Text>
        ) : (
          preview.messages.map((m) => {
            const roleBg =
              m.recipient_role === "doctor"
                ? colors.dangerSoft
                : m.recipient_role === "caregiver"
                ? colors.primarySoft
                : colors.slateSoft;
            const roleFg =
              m.recipient_role === "doctor"
                ? colors.dangerText
                : m.recipient_role === "caregiver"
                ? colors.primary
                : colors.slateText;
            const statusBg =
              m.delivery_status === "sent"
                ? colors.safeSoft
                : m.delivery_status === "failed"
                ? colors.dangerSoft
                : colors.slateSoft;
            const statusFg =
              m.delivery_status === "sent"
                ? colors.safeText
                : m.delivery_status === "failed"
                ? colors.dangerText
                : colors.slateText;

            return (
              <View
                key={m.id}
                style={[
                  styles.msgCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.msgTop}>
                  <View style={styles.msgLeft}>
                    <View style={[styles.roleBadge, { backgroundColor: roleBg }]}>
                      <Text style={[styles.roleBadgeText, { color: roleFg }]}>
                        {m.recipient_role.toUpperCase()}
                      </Text>
                    </View>
                    <Text
                      style={[styles.recipientName, { color: colors.ink }]}
                      numberOfLines={1}
                    >
                      {m.recipient_name}
                    </Text>
                  </View>

                  <View style={styles.msgRight}>
                    <View style={[styles.statusPill, { backgroundColor: statusBg }]}>
                      <Text style={[styles.statusText, { color: statusFg }]}>
                        {m.delivery_status}
                      </Text>
                    </View>
                    <Text style={[styles.timeText, { color: colors.muted }]}>
                      {new Date(m.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.msgBodyBox,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.msgBody, { color: colors.ink }]}>
                    {m.message_text}
                  </Text>
                </View>

                {Boolean(m.error_detail) && (
                  <Text style={[styles.errDetail, { color: colors.burnt }]}>
                    {m.error_detail}
                  </Text>
                )}
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 12,
    gap: 10,
    paddingBottom: 24,
  },
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  botTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  botIdentity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    flex: 1,
  },
  botIcon: {
    width: 36,
    height: 36,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  botNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  botName: {
    fontSize: 15,
    fontWeight: "800",
  },
  modeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  modeBadgeText: {
    fontSize: 9,
    fontWeight: "800",
  },
  subCount: {
    fontSize: 11,
    fontWeight: "600",
  },
  openBotBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  openBotText: {
    fontSize: 11,
    fontWeight: "700",
  },
  hintBox: {
    borderRadius: RADII.sm,
    borderWidth: 1,
    padding: 9,
  },
  hintText: {
    fontSize: 11,
    fontWeight: "600",
  },
  pingRow: {
    flexDirection: "row",
    gap: 7,
  },
  pingInput: {
    flex: 1,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
  },
  pingBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 14,
    borderRadius: RADII.md,
  },
  pingBtnText: {
    fontSize: 12,
    fontWeight: "800",
  },
  feedbackBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderRadius: RADII.sm,
    borderWidth: 1,
    padding: 9,
  },
  feedbackText: {
    flex: 1,
    fontSize: 11,
    fontWeight: "600",
  },
  logHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
  },
  logActions: {
    flexDirection: "row",
    gap: 6,
  },
  smallBtn: {
    width: 30,
    height: 30,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  filterRow: {
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 11,
    fontWeight: "700",
  },
  emptyText: {
    fontSize: 12,
  },
  msgCard: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: 10,
    gap: 7,
  },
  msgTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  msgLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  roleBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
  },
  roleBadgeText: {
    fontSize: 9,
    fontWeight: "800",
  },
  recipientName: {
    fontSize: 12,
    fontWeight: "700",
    flexShrink: 1,
  },
  msgRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  statusPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  statusText: {
    fontSize: 9,
    fontWeight: "700",
  },
  timeText: {
    fontSize: 10,
  },
  msgBodyBox: {
    borderRadius: RADII.sm,
    borderWidth: 1,
    padding: 9,
  },
  msgBody: {
    fontSize: 12,
    lineHeight: 17,
  },
  errDetail: {
    fontSize: 11,
    fontWeight: "600",
  },
});
