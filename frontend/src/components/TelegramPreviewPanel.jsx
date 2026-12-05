import React, { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Radio, RefreshCw, Send, Trash2 } from "lucide-react";
import { curaApi } from "../api/client";

const ROLE_STYLES = {
  doctor: "bg-red-100 text-red-800",
  caregiver: "bg-amber-100 text-amber-900",
  volunteer: "bg-teal-100 text-teal-800",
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
      `Live check-in for ${patient?.full_name || "patient"} from ${authUser?.name || "CURA Caregiver"}.`;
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
            ? `Delivered LIVE to @${botStatus?.bot_username || "cura1bot"} (${res.connected_subscribers} connected chat${res.connected_subscribers === 1 ? "" : "s"}).`
            : res.error_detail ||
              "Logged to feed. Tap /start in @cura1bot on Telegram once so your chat receives live push pings.",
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
      {/* Live @cura1bot Connection & Ping Card */}
      <section className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-tiffany-soft text-primary flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-ink">Live Telegram Co-Pilot (@{botUsername})</h2>
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                    isLive
                      ? "bg-emerald-100 text-emerald-900 border border-emerald-200"
                      : "bg-amber-100 text-amber-900 border border-amber-200"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${isLive ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`}
                  />
                  {isLive ? "LIVE PUSH ENABLED" : "OFFLINE PREVIEW"}
                </span>
              </div>
              <p className="text-xs text-muted mt-1">
                Webhook: <strong className="text-ink">{botStatus?.webhook_active ? "Active (24/7)" : "Standby"}</strong>{" "}
                · Connected Telegram Chats: <strong className="text-ink">{connectedCount}</strong> · Commands like{" "}
                <code>/vitals</code>, <code>/checkdrug</code>, <code>/requests</code>, and photo OCR sync live into
                Patient, Caregiver &amp; Nurse portals.
              </p>
            </div>
          </div>

          <a
            href={botLink}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:opacity-95"
          >
            Open @{botUsername} in Telegram <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {connectedCount === 0 && (
          <div className="rounded-xl border border-tiffany/60 bg-tiffany-soft/60 px-4 py-3 text-xs text-ink">
            <strong>Connect your Telegram in 1 tap:</strong> Open{" "}
            <a href={botLink} target="_blank" rel="noreferrer" className="underline font-semibold text-primary">
              @{botUsername}
            </a>{" "}
            and send <code>/start</code>. Your Telegram chat registers automatically and will immediately receive live
            pings for vitals, excipient conflicts, nurse requests, handoffs, and refills.
          </div>
        )}

        <form onSubmit={handleSendPing} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={pingMessage}
            onChange={(e) => setPingMessage(e.target.value)}
            placeholder={`Send a live care update or test ping to @${botUsername}...`}
            className="flex-1 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink"
          />
          <button
            type="submit"
            disabled={pingBusy}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-burnt text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            {pingBusy ? "Pinging..." : `Ping @${botUsername} Live`}
          </button>
        </form>

        {pingFeedback && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs border flex items-center gap-2 ${
              pingFeedback.ok
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-amber-50 border-amber-200 text-amber-950"
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{pingFeedback.text}</span>
          </div>
        )}
      </section>

      {/* Outbound & Synced Telegram Alert Log */}
      <section className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Send className="w-5 h-5 text-primary" />
            <div>
              <h3 className="text-base font-semibold text-ink">Live Telegram Alert &amp; Sync Log</h3>
              <p className="text-xs text-muted">
                Every excipient escalation, danger vitals lock, nurse request, shift handoff, and refill ping.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-lg border border-border px-2.5 py-1.5 text-xs bg-card text-ink"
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
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs hover:bg-surface"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs text-danger hover:bg-red-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          </div>
        </div>

        {preview.messages.length === 0 ? (
          <p className="text-sm text-muted py-6 text-center border border-dashed border-border rounded-xl">
            No Telegram pings logged yet. Click &ldquo;Ping @{botUsername} Live&rdquo; above or trigger any vitals,
            excipient, refill, or nurse hiring action.
          </p>
        ) : (
          <div className="space-y-3">
            {preview.messages.map((m) => (
              <div key={m.id} className="rounded-xl border border-border p-4 bg-surface/60 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold uppercase ${
                        ROLE_STYLES[m.recipient_role] || "bg-slate-200 text-slate-800"
                      }`}
                    >
                      {m.recipient_role}
                    </span>
                    <span className="font-semibold text-ink">{m.recipient_name}</span>
                    <span className="text-muted">({m.chat_id})</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted">
                    <span
                      className={`px-2 py-0.5 rounded font-medium ${
                        m.delivery_status === "sent"
                          ? "bg-emerald-100 text-emerald-800"
                          : m.delivery_status === "failed"
                          ? "bg-red-100 text-red-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {m.delivery_status}
                    </span>
                    <span>{new Date(m.created_at).toLocaleTimeString()}</span>
                  </div>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs bg-card border border-border rounded-lg p-3 leading-relaxed text-ink">
                  {m.message_text}
                </pre>
                {m.error_detail && <p className="text-[11px] text-amber-800">{m.error_detail}</p>}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
