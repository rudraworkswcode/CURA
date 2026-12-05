import React, { useEffect, useRef, useState } from "react";
import { Loader2, MessageSquare, RotateCcw, Send, ShieldAlert, X } from "lucide-react";
import { curaApi } from "../api/client";
import { CuraLeafMark } from "./CuraLogoMark";

const SUGGESTIONS_BY_ROLE = {
  visitor: [
    "What is CURA and how does it protect elders?",
    "How do Patient, Caregiver & Nurse roles differ?",
    "Why are inactive excipients checked?",
  ],
  patient: [
    "Explain my active medications and hidden excipients",
    "What happens if my vitals trigger a Dosage Lock?",
    "How do I read my daily vitals ranges?",
  ],
  caregiver: [
    "Summarize the active patient's excipient risks",
    "When should I switch to Nurse-Assisted Mode?",
    "How does 10-day IsolationForest drift detection work?",
  ],
  nurse: [
    "Summarize the confirmed patient's vitals & allergies",
    "What triggers a deterministic Dosage Lock?",
    "What should go into a Shift Handoff note?",
  ],
};

export default function CuraAssistantWidget({
  userRole = "visitor",
  patient = null,
  currentPage = "landing",
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, open, busy]);

  async function sendMessage(rawText) {
    const text = (rawText ?? input).trim();
    if (!text || busy) return;

    const historyPayload = messages
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    const nextMessages = [...messages, { id: `u-${Date.now()}`, role: "user", content: text }];
    setMessages(nextMessages);
    if (rawText === undefined) setInput("");
    setError("");
    setBusy(true);

    try {
      const res = await curaApi.chatWithAssistant({
        message: text,
        history: historyPayload,
        user_role: userRole,
        patient_id: patient?.id || null,
        current_page: currentPage,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: res.reply,
          modelUsed: res.model_used,
          patientGrounded: res.patient_context_loaded,
        },
      ]);
    } catch (err) {
      setError(err.message || "Unable to reach CURA AI Assistant.");
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    sendMessage();
  }

  const suggestions = SUGGESTIONS_BY_ROLE[userRole] || SUGGESTIONS_BY_ROLE.visitor;
  const contextLabel =
    userRole === "visitor"
      ? "Home Guide"
      : patient
      ? `${userRole} · ${patient.full_name}`
      : `${userRole} · Setup`;

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open && (
        <div
          role="dialog"
          aria-label="CURA AI Assistant"
          className="mb-3 w-[min(92vw,380px)] h-[min(74dvh,520px)] rounded-3xl border border-border bg-card shadow-calm flex flex-col overflow-hidden animate-cura-in"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-border bg-surface/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-tiffany-deep text-white flex items-center justify-center shrink-0">
                <CuraLeafMark className="w-4 h-4" stroke="currentColor" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-ink flex items-center gap-1.5">
                  <span>CURA Assistant</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-tiffany-soft text-primary">
                    Gemini
                  </span>
                </div>
                <div className="text-[11px] text-muted truncate capitalize">{contextLabel}</div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setError("");
                  }}
                  title="Clear conversation"
                  aria-label="Clear conversation"
                  className="w-7 h-7 rounded-full border border-border bg-card flex items-center justify-center text-muted hover:text-ink transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close CURA Assistant"
                className="w-7 h-7 rounded-full border border-border bg-card flex items-center justify-center text-muted hover:text-ink transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-border bg-surface/70 p-3.5 text-xs text-muted leading-relaxed">
                  Ask anything about CURA, excipient safety, vitals lock rules, shift handoffs, or
                  {patient ? ` ${patient.full_name}'s active plan.` : " getting started."}
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-muted px-1">
                    Suggested questions
                  </div>
                  {suggestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="w-full text-left rounded-xl border border-border bg-surface/50 hover:border-tiffany hover:bg-tiffany-soft/40 px-3 py-2 text-xs text-ink transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                      m.role === "user"
                        ? "bg-primary text-white rounded-br-sm"
                        : "bg-surface border border-border text-ink rounded-bl-sm"
                    }`}
                  >
                    {m.content}
                    {m.role === "assistant" && m.modelUsed && (
                      <div className="mt-1.5 pt-1 border-t border-border/60 text-[10px] font-mono text-muted flex items-center justify-between gap-2">
                        <span>{m.modelUsed}</span>
                        {m.patientGrounded && <span>Patient context</span>}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {busy && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-surface px-3.5 py-2 text-xs text-muted">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                  Thinking...
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-burnt/35 bg-burnt-soft px-3 py-2 text-xs text-burnt flex items-start gap-2">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Input & Safety Guardrail */}
          <form onSubmit={handleSubmit} className="p-3 border-t border-border bg-surface/60 space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask CURA Assistant..."
                disabled={busy}
                className="flex-1 rounded-full border border-border bg-card px-3.5 py-2 text-xs text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Send message"
                className="w-8 h-8 rounded-full bg-burnt text-white flex items-center justify-center shrink-0 hover:opacity-95 disabled:opacity-45 transition-opacity"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-[10px] text-muted text-center">
              Guidance only · Never calculates dosages or swaps prescriptions
            </div>
          </form>
        </div>
      )}

      {/* Floating Toggle Button */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? "Close CURA AI Assistant" : "Open CURA AI Assistant"}
          className="inline-flex items-center gap-2 rounded-full bg-tiffany-deep text-white px-4 py-2.5 text-xs font-semibold shadow-tiffany hover:opacity-95 transition-all"
        >
          <MessageSquare className="w-4 h-4" />
          <span>{open ? "Close Assistant" : "Ask CURA AI"}</span>
          <span className="w-2 h-2 rounded-full bg-[#CC5500]" />
        </button>
      </div>
    </div>
  );
}
