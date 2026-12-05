import React, { useEffect, useRef, useState } from "react";
import { Loader2, MessageSquare, RotateCcw, Send, ShieldAlert, X } from "lucide-react";
import { curaApi } from "../api/client";
import { CuraLeafMark } from "./CuraLogoMark";

function renderInlineMarkdown(text) {
  const tokens = String(text || "").split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g);
  return tokens.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-tiffany-soft/70 text-primary"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={idx} className="italic text-ink/90">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedAssistantMessage({ content }) {
  const lines = String(content || "").replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let listBuffer = null;
  let paragraphBuffer = [];

  function flushParagraph() {
    if (paragraphBuffer.length > 0) {
      blocks.push({ type: "paragraph", text: paragraphBuffer.join(" ") });
      paragraphBuffer = [];
    }
  }

  function flushList() {
    if (listBuffer) {
      blocks.push(listBuffer);
      listBuffer = null;
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      blocks.push({ type: "heading", level: headingMatch[1].length, text: headingMatch[2] });
      continue;
    }

    const bulletMatch = line.match(/^(?:[-*•])\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      if (!listBuffer || listBuffer.type !== "ul") {
        flushList();
        listBuffer = { type: "ul", items: [] };
      }
      listBuffer.items.push(bulletMatch[1]);
      continue;
    }

    const orderedMatch = line.match(/^(\d+)[.)]\s+(.+)$/);
    if (orderedMatch) {
      flushParagraph();
      if (!listBuffer || listBuffer.type !== "ol") {
        flushList();
        listBuffer = { type: "ol", items: [] };
      }
      listBuffer.items.push({ num: orderedMatch[1], text: orderedMatch[2] });
      continue;
    }

    flushList();
    paragraphBuffer.push(line);
  }

  flushParagraph();
  flushList();

  return (
    <div className="space-y-2.5 text-xs leading-relaxed text-ink">
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          return (
            <div
              key={index}
              className={`font-semibold tracking-tight text-primary ${
                index > 0 ? "pt-1.5 border-t border-border/50" : ""
              } ${block.level === 1 ? "text-[13px]" : "text-xs"}`}
            >
              {renderInlineMarkdown(block.text)}
            </div>
          );
        }

        if (block.type === "ul") {
          return (
            <ul key={index} className="space-y-1.5">
              {block.items.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-tiffany-deep mt-[6px] shrink-0" />
                  <span className="flex-1 text-ink/90">{renderInlineMarkdown(item)}</span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === "ol") {
          return (
            <ol key={index} className="space-y-1.5">
              {block.items.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-mono text-[11px] font-semibold text-burnt mt-[1px] shrink-0">
                    {item.num}.
                  </span>
                  <span className="flex-1 text-ink/90">{renderInlineMarkdown(item.text)}</span>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={index} className="text-ink/95 leading-relaxed">
            {renderInlineMarkdown(block.text)}
          </p>
        );
      })}
    </div>
  );
}

const SUGGESTIONS_BY_ROLE = {
  visitor: [
    "What does CURA check?",
    "How do roles differ?",
    "Why check excipients?",
  ],
  patient: [
    "Explain my medicines",
    "What is a Dosage Lock?",
    "Check my vitals ranges",
  ],
  caregiver: [
    "Summarize excipient risks",
    "When to use Nurse Mode?",
    "How does 10-day drift work?",
  ],
  nurse: [
    "Summarize vitals & allergies",
    "What triggers Dosage Lock?",
    "Shift handoff checklist",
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

  const inPortal = userRole !== "visitor";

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
      setError(err.message || "Assistant unreachable.");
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
      : userRole;

  return (
    <div className={`fixed bottom-5 right-5 z-40 ${inPortal ? "cura-portal" : ""}`}>
      {open && (
        <div
          role="dialog"
          aria-label="CURA AI Assistant"
          className="mb-3 w-[min(92vw,420px)] h-[min(78dvh,560px)] rounded-3xl border-2 border-[#BE5103]/30 bg-card shadow-xl flex flex-col overflow-hidden animate-cura-in"
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-border bg-surface flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 ${
                  inPortal ? "bg-[#0B6E8F]" : "bg-tiffany-deep"
                }`}
              >
                <CuraLeafMark className="w-4 h-4" stroke="currentColor" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-ink">CURA AI</div>
                <div className="text-xs text-muted truncate capitalize">{contextLabel}</div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setError("");
                  }}
                  title="Clear"
                  aria-label="Clear conversation"
                  className="w-10 h-10 rounded-xl border-2 border-[#BE5103]/35 bg-card flex items-center justify-center text-ink hover:border-[#BE5103] hover:bg-[#E4F3F8] transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close CURA Assistant"
                className="w-10 h-10 rounded-xl border-2 border-[#BE5103]/35 bg-card flex items-center justify-center text-ink hover:border-[#BE5103] hover:bg-[#E4F3F8] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 ? (
              <div className="space-y-2.5">
                {suggestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="w-full min-h-[44px] text-left rounded-xl border-2 border-[#BE5103]/30 bg-surface hover:border-[#BE5103] hover:bg-[#E4F3F8] px-4 py-2.5 text-sm font-semibold text-ink transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-3 text-xs leading-relaxed ${
                      m.role === "user"
                        ? inPortal
                          ? "bg-[#0B6E8F] text-white rounded-br-sm whitespace-pre-wrap"
                          : "bg-primary text-white rounded-br-sm whitespace-pre-wrap"
                        : "bg-surface border border-border text-ink rounded-bl-sm"
                    }`}
                  >
                    {m.role === "user" ? (
                      m.content
                    ) : (
                      <FormattedAssistantMessage content={m.content} />
                    )}
                    {m.role === "assistant" && m.modelUsed && (
                      <div className="mt-2 pt-1.5 border-t border-border/60 text-[10px] font-mono text-muted flex items-center justify-between gap-2">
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
                <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-surface px-3.5 py-2.5 text-xs font-medium text-muted">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0B6E8F]" />
                  Thinking...
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border-2 border-red-300 bg-red-50 px-3 py-2.5 text-xs font-semibold text-danger flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="p-3 border-t border-border bg-surface">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask CURA AI..."
                disabled={busy}
                className="flex-1 min-h-[44px] rounded-xl border-2 border-[#BE5103]/30 bg-card px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:outline-none focus:border-[#BE5103] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Send message"
                className="w-11 h-11 rounded-xl bg-[#0B6E8F] hover:bg-[#085570] text-white flex items-center justify-center shrink-0 disabled:opacity-45 transition-colors cursor-pointer border-2 border-[#BE5103]/45"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Large Blue Floating Toggle Button with Orange Outline */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? "Close CURA AI Assistant" : "Open CURA AI Assistant"}
          className={`inline-flex items-center gap-2.5 min-h-[48px] rounded-full text-white px-5 py-3 text-sm font-bold shadow-lg hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer ${
            inPortal
              ? "bg-[#0B6E8F] hover:bg-[#085570] border-2 border-[#BE5103] shadow-[#0B6E8F]/30"
              : "bg-tiffany-deep shadow-tiffany"
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>{open ? "Close AI" : "Ask CURA AI"}</span>
          <span className="w-2 h-2 rounded-full bg-[#FFD2B3]" />
        </button>
      </div>
    </div>
  );
}
