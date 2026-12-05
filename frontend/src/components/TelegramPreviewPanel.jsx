import React, { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Radio, RefreshCw, Send, Trash2 } from "lucide-react";
import { curaApi } from "../api/client";

const ROLE_STYLES = {
  doctor: "bg-red-100 text-red-900",
  caregiver: "bg-[#E4F3F8] text-[#074A63]",
};

export default function TelegramPreviewPanel({ patient, authUser, refreshKey }) {
  const [roleFilter, setRoleFilter] = useState("");
  const [preview, setPreview] = useState({ telegram_mode: "simulated_offline", total: 0, messages: [] });
  const [botStatus, setBotStatus] = useState(null);
  const [pingMessage, setPingMessage] = useState("");
  const [pingBusy, setPingBusy] = useState(false);
  const [pingFeedback, setPingFeedback] = useState(null);
  const [busy, setBusy] = useState(false);

  async function loadMessages() {
    setBusy(true);
    try {
      const [msgRes, statusRes] = await Promise.all([
        curaApi.getTelegramPreview({ recipientRole: roleFilter }),
        curaApi.getTelegramBotStatus().catch(() => null),
      ]);
      setPreview(msgRes);
      if (statusRes) setBotStatus(statusRes);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    loadMessages();
  }, [roleFilter, refreshKey]);

  async function handleClear() {
    await curaApi.clearTelegramPreview();
    await loadMessages();
  }

  async function handleSendPing(e) {
    e.preventDefault();
    const text =
      pingMessage.trim() ||
      `Check-in for ${patient?.full_name || "patient"} from ${authUser?.name || "Caregiver"}.`;
    setPingBusy(true);
    setPingFeedback(null);
    try {
      const res = await curaApi.sendTelegramPing({
        patient_id: patient?.id || null,
        actor_role: authUser?.role || "caregiver",
        actor_name: authUser?.name || "Caregiver",
        message: text,
      });
      setPingMessage("");
      setPingFeedback({
        ok: res.delivery_status === "sent",
        text:
          res.delivery_status === "sent"
            ? `Sent to @${botStatus?.bot_username || "cura1bot"} (${res.connected_subscribers} chat).`
            : res.error_detail || `Logged. Send /start in @${botStatus?.bot_username || "cura1bot"} for live push.`,
      });
      await loadMessages();
    } catch (err) {
      setPingFeedback({ ok: false, text: err.message });
    } finally {
      setPingBusy(false);
    }
  }

  const isLive = (botStatus?.telegram_mode || preview.telegram_mode) === "live";
  const botUsername = botStatus?.bot_username || "cura1bot";
  const botLink = botStatus?.bot_link || `https://t.me/${botUsername}`;
  const connectedCount = botStatus?.connected_subscribers ?? 0;

  return (
    <div className="space-y-5">
      {/* Live @cura1bot Ping Card */}
      <section className="bg-card border-2 border-[#BE5103]/30 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#E4F3F8] border border-[#BE5103]/30 text-[#0B6E8F] flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5" />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold text-ink">@{botUsername}</h2>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-lg ${
                  isLive
                    ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                    : "bg-[#E4F3F8] text-[#074A63] border border-[#BE5103]/30"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${isLive ? "bg-emerald-500 animate-pulse" : "bg-[#0B6E8F]"}`}
                />
                {isLive ? "LIVE" : "PREVIEW"}
              </span>
              <span className="text-xs font-semibold text-muted">{connectedCount} connected</span>
            </div>
          </div>

          <a
            href={botLink}
            target="_blank"
            rel="noreferrer"
            className="cura-btn-secondary"
          >
            Open @{botUsername} <ExternalLink className="w-4 h-4" />
          </a>
        </div>

        {connectedCount === 0 && (
          <div className="rounded-xl border-2 border-[#BE5103]/30 bg-[#E4F3F8] px-4 py-2.5 text-xs font-medium text-ink">
            Send <code>/start</code> to{" "}
            <a href={botLink} target="_blank" rel="noreferrer" className="underline font-bold text-[#0B6E8F]">
              @{botUsername}
            </a>{" "}
            on Telegram to receive live pushes.
          </div>
        )}

        <form onSubmit={handleSendPing} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={pingMessage}
            onChange={(e) => setPingMessage(e.target.value)}
            placeholder={`Message @${botUsername}...`}
            className="cura-input flex-1"
          />
          <button
            type="submit"
            disabled={pingBusy}
            className="cura-btn-primary min-h-[48px] px-6 shrink-0"
          >
            <Send className="w-4 h-4" />
            {pingBusy ? "Sending..." : `Ping @${botUsername} Live`}
          </button>
        </form>

        {pingFeedback && (
          <div
            className={`rounded-xl px-4 py-3 text-sm font-semibold border-2 flex items-center gap-2 ${
              pingFeedback.ok
                ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                : "bg-[#E4F3F8] border-[#BE5103]/35 text-ink"
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{pingFeedback.text}</span>
          </div>
        )}
      </section>

      {/* Outbound Alert Log */}
      <section className="bg-card border-2 border-[#BE5103]/30 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Send className="w-5 h-5 text-[#0B6E8F]" />
            <h3 className="text-lg font-bold text-ink">Alert Log</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="cura-input w-auto min-h-[44px]"
            >
              <option value="">All Recipients</option>
              <option value="doctor">Doctor</option>
              <option value="caregiver">Caregiver</option>
              <option value="volunteer">Volunteer</option>
            </select>
            <button
              type="button"
              onClick={loadMessages}
              disabled={busy}
              className="cura-btn-secondary"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="cura-btn-danger"
            >
              <Trash2 className="w-4 h-4" /> Clear
            </button>
          </div>
        </div>

        {preview.messages.length === 0 ? (
          <p className="text-sm text-muted py-6 text-center border-2 border-dashed border-[#BE5103]/25 rounded-xl">
            No alerts yet.
          </p>
        ) : (
          <div className="space-y-3">
            {preview.messages.map((m) => (
              <div key={m.id} className="rounded-xl border-2 border-[#BE5103]/15 p-4 bg-surface space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-lg font-bold uppercase ${
                        ROLE_STYLES[m.recipient_role] || "bg-stone-200 text-stone-800"
                      }`}
                    >
                      {m.recipient_role}
                    </span>
                    <span className="font-bold text-ink">{m.recipient_name}</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold ${
                        m.delivery_status === "sent"
                          ? "bg-emerald-100 text-emerald-900"
                          : m.delivery_status === "failed"
                          ? "bg-red-100 text-red-900"
                          : "bg-stone-200 text-stone-800"
                      }`}
                    >
                      {m.delivery_status}
                    </span>
                    <span>{new Date(m.created_at).toLocaleTimeString()}</span>
                  </div>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-sm bg-card border border-border rounded-xl p-3.5 leading-relaxed text-ink">
                  {m.message_text}
                </pre>
                {m.error_detail && <p className="text-xs text-[#9A3F02] font-medium">{m.error_detail}</p>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
