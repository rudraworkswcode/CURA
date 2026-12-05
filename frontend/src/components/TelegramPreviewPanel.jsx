import React, { useEffect, useState } from "react";
import { RefreshCw, Send, Trash2 } from "lucide-react";
import { curaApi } from "../api/client";

const ROLE_STYLES = {
  doctor: "bg-red-100 text-red-800",
  caregiver: "bg-amber-100 text-amber-900",
  volunteer: "bg-teal-100 text-teal-800",
};

export default function TelegramPreviewPanel({ refreshKey }) {
  const [roleFilter, setRoleFilter] = useState("");
  const [preview, setPreview] = useState({ telegram_mode: "simulated_offline", total: 0, messages: [] });
  const [busy, setBusy] = useState(false);

  async function loadMessages() {
    setBusy(true);
    try {
      const res = await curaApi.getTelegramPreview({ recipientRole: roleFilter });
      setPreview(res);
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

  return (
    <section className="bg-card border border-border rounded-xl p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Send className="w-5 h-5 text-primary" />
          <div>
            <h2 className="text-lg font-semibold">Local Telegram Message Preview (Offline Demo Fallback)</h2>
            <p className="text-xs text-muted">
              Mode: <span className="font-semibold">{preview.telegram_mode}</span> · Every alert is stored locally for reliable offline demos.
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
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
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
        <p className="text-sm text-muted py-6 text-center border border-dashed border-border rounded-lg">
          No Telegram alerts logged yet. Trigger an excipient conflict, danger vitals breach, 10-day drift analysis, or refill dispatch to preview messages here.
        </p>
      ) : (
        <div className="space-y-3">
          {preview.messages.map((m) => (
            <div key={m.id} className="rounded-lg border border-border p-4 bg-surface/60 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded font-semibold uppercase ${ROLE_STYLES[m.recipient_role]}`}>
                    {m.recipient_role}
                  </span>
                  <span className="font-semibold">{m.recipient_name}</span>
                  <span className="text-muted">({m.chat_id})</span>
                </div>
                <div className="flex items-center gap-2 text-muted">
                  <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-medium">
                    {m.delivery_status}
                  </span>
                  <span>{new Date(m.created_at).toLocaleTimeString()}</span>
                </div>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs bg-card border border-border rounded-lg p-3 leading-relaxed text-ink">
                {m.message_text}
              </pre>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
