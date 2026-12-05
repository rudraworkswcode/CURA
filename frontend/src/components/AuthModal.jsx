import React, { useEffect, useState } from "react";
import { ArrowRight, HeartHandshake, Stethoscope, User, X } from "lucide-react";
import { CuraLeafMark } from "./CuraLogoMark";

const ROLES = [
  {
    id: "patient",
    label: "Patient",
    tagline: "Calm read-only daily plan, vitals summary & refill status",
    icon: User,
    demoName: "Ramesh Kulkarni",
    demoEmail: "ramesh.kulkarni@cura.demo",
    demoPatientId: "11111111-1111-1111-1111-111111111111",
    extraLabel: "City",
    extraPlaceholder: "e.g. Bengaluru",
  },
  {
    id: "caregiver",
    label: "Caregiver",
    tagline: "Hire Bengaluru nurses, audit excipients & dispatch refills",
    icon: HeartHandshake,
    demoName: "Priya Kulkarni",
    demoEmail: "priya.kulkarni@cura.demo",
    demoPatientId: "11111111-1111-1111-1111-111111111111",
    extraLabel: "Care Relation",
    extraPlaceholder: "e.g. Daughter / Primary Caregiver",
  },
  {
    id: "nurse",
    label: "Visiting Nurse",
    tagline: "Confirm incoming requests, log clinical rounds & handoffs",
    icon: Stethoscope,
    demoName: "Nurse Kavita Rao",
    demoEmail: "kavita.rao@cura.demo",
    demoPatientId: "11111111-1111-1111-1111-111111111111",
    extraLabel: "Shift / Nursing ID",
    extraPlaceholder: "e.g. RN-KA-4092 · Morning Shift",
  },
];

export default function AuthModal({
  isOpen,
  initialMode = "login",
  initialRole = "caregiver",
  onClose,
  onAuthenticate,
}) {
  const [mode, setMode] = useState(initialMode);
  const [role, setRole] = useState(initialRole);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [extra, setExtra] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setRole(initialRole);
    setError("");
  }, [isOpen, initialMode, initialRole]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function onKeyDown(e) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeRole = ROLES.find((r) => r.id === role) || ROLES[1];

  function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    const trimmedName = fullName.trim();

    if (!trimmedEmail) {
      setError("Please enter your email or phone identifier.");
      return;
    }
    if (password.trim().length < 4) {
      setError("Please enter a password (at least 4 characters).");
      return;
    }
    if (mode === "signup" && !trimmedName) {
      setError("Please enter your full name to create an account.");
      return;
    }

    onAuthenticate({
      role,
      name:
        trimmedName ||
        trimmedEmail
          .split("@")[0]
          .replace(/[._-]/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase()),
      email: trimmedEmail,
      extra: extra.trim() || null,
      patientId: activeRole.demoPatientId,
      isDemo: false,
    });
  }

  function handleDemoAccess() {
    onAuthenticate({
      role,
      name: activeRole.demoName,
      email: activeRole.demoEmail,
      extra: "Synthetic Demo Profile",
      patientId: activeRole.demoPatientId,
      isDemo: true,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm animate-cura-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cura-auth-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-calm space-y-6 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close authentication modal"
          className="absolute top-5 right-5 w-8 h-8 rounded-full border border-border flex items-center justify-center text-muted hover:text-ink hover:border-tiffany transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Brand Header + Mode Switch */}
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-tiffany-deep text-white flex items-center justify-center">
              <CuraLeafMark className="w-4 h-4" stroke="currentColor" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-ink">cura</span>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="cura-auth-title" className="text-2xl font-semibold tracking-tight text-ink">
                {mode === "login" ? "Welcome back" : "Create your account"}
              </h2>
              <p className="text-xs text-muted mt-1">
                Choose your care role to continue into CURA.
              </p>
            </div>

            <div className="inline-flex rounded-full border border-border bg-surface p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`px-3.5 py-1.5 rounded-full font-medium transition-colors ${
                  mode === "login" ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink"
                }`}
              >
                Log in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError("");
                }}
                className={`px-3.5 py-1.5 rounded-full font-medium transition-colors ${
                  mode === "signup" ? "bg-card text-ink shadow-sm" : "text-muted hover:text-ink"
                }`}
              >
                Sign up
              </button>
            </div>
          </div>
        </div>

        {/* 3-Way Role Selector: Patient / Caregiver / Nurse */}
        <div className="grid grid-cols-3 gap-2">
          {ROLES.map((item) => {
            const Icon = item.icon;
            const selected = item.id === role;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRole(item.id)}
                className={`text-left rounded-2xl border p-3 transition-all ${
                  selected
                    ? "border-tiffany bg-tiffany-soft/70"
                    : "border-border bg-surface/50 hover:border-tiffany/60"
                }`}
              >
                <Icon
                  className={`w-4 h-4 mb-2 ${
                    selected ? "text-burnt" : "text-muted"
                  }`}
                />
                <div className="text-xs font-semibold text-ink">{item.label}</div>
                <div className="text-[11px] text-muted leading-snug mt-0.5 line-clamp-2">
                  {item.tagline}
                </div>
              </button>
            );
          })}
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === "signup" && (
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">Full name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={activeRole.demoName}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  {activeRole.extraLabel}
                </label>
                <input
                  type="text"
                  value={extra}
                  onChange={(e) => setExtra(e.target.value)}
                  placeholder={activeRole.extraPlaceholder}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-muted mb-1">
              Email or mobile ID
            </label>
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={activeRole.demoEmail}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-muted mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-burnt/35 bg-burnt-soft px-3 py-2 text-xs text-burnt font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-burnt text-white px-5 py-2.5 text-sm font-semibold shadow-burnt hover:opacity-95 transition-opacity"
          >
            {mode === "login" ? `Log in as ${activeRole.label}` : `Sign up as ${activeRole.label}`}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Synthetic Demo Quick-Access */}
        <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-muted">
            Exploring locally? Try <strong className="text-ink">{activeRole.demoName}</strong>
          </span>
          <button
            type="button"
            onClick={handleDemoAccess}
            className="inline-flex items-center gap-1 rounded-full border border-tiffany bg-tiffany-soft px-3 py-1 font-medium text-ink hover:bg-tiffany/30 transition-colors"
          >
            Demo {activeRole.label} <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
}
