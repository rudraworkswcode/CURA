import React, { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, HeartHandshake, Stethoscope, User, X } from "lucide-react";
import ChronicAllergySelector from "./ChronicAllergySelector";
import { CuraWordmark } from "./CuraLogoMark";

const PROFILES_STORAGE_KEY = "cura_registered_profiles";

const ROLES = [
  {
    id: "patient",
    label: "Patient",
    tagline: "Calm read-only daily plan and vitals summary",
    icon: User,
  },
  {
    id: "caregiver",
    label: "Caregiver",
    tagline: "Hire Bengaluru nurses, audit excipients & track vitals",
    icon: HeartHandshake,
  },
  {
    id: "nurse",
    label: "Visiting Nurse",
    tagline: "Confirm incoming requests, log clinical rounds & handoffs",
    icon: Stethoscope,
  },
];

const SEEDED_TEST_PROFILES = [
  {
    id: "seed-caregiver-kamala",
    role: "caregiver",
    name: "Kamala Iyer",
    age: 44,
    gender: "Female",
    phone: "+91 98450 22110",
    city: "Bengaluru",
    pincode: "560011",
    email: "caregiver.kamala@cura-test.in",
    password: "CuraTest@2026!",
    conditions: [],
    allergies: [],
    relation: "Daughter / Primary Caregiver",
    licenseId: null,
    shiftLabel: null,
    patientId: "22222222-2222-2222-2222-222222222222",
    patientIds: ["22222222-2222-2222-2222-222222222222"],
    acceptedPatientIds: [],
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "seed-caregiver-raghav",
    role: "caregiver",
    name: "Raghav Kulkarni",
    age: 46,
    gender: "Male",
    phone: "+91 98220 33445",
    city: "Pune",
    pincode: "411004",
    email: "caregiver.raghav@cura-test.in",
    password: "CuraTest@2026!",
    conditions: [],
    allergies: [],
    relation: "Son / Primary Caregiver",
    licenseId: null,
    shiftLabel: null,
    patientId: "11111111-1111-1111-1111-111111111111",
    patientIds: ["11111111-1111-1111-1111-111111111111"],
    acceptedPatientIds: [],
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "seed-nurse-ananya",
    role: "nurse",
    name: "Nurse Ananya",
    age: 32,
    gender: "Female",
    phone: "+91 98451 66778",
    city: "Bengaluru",
    pincode: "560038",
    email: "nurse.ananya@cura-test.in",
    password: "NurseTest@2026!",
    conditions: [],
    allergies: [],
    relation: null,
    licenseId: "RN-KA-5518",
    shiftLabel: "Morning Shift (08:00-16:00)",
    patientId: null,
    patientIds: [],
    acceptedPatientIds: ["11111111-1111-1111-1111-111111111111"],
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

export function readRegisteredProfiles() {
  let stored = [];
  try {
    const raw = window.localStorage.getItem(PROFILES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    stored = Array.isArray(parsed) ? parsed : [];
  } catch {
    stored = [];
  }
  const merged = [...stored];
  for (const seed of SEEDED_TEST_PROFILES) {
    const exists = merged.some(
      (p) => p.id === seed.id || (p.email === seed.email && p.role === seed.role)
    );
    if (!exists) {
      merged.push(seed);
    }
  }
  return merged;
}

export function updateRegisteredProfile(profileId, patch) {
  try {
    const profiles = readRegisteredProfiles();
    const next = profiles.map((p) => (p.id === profileId ? { ...p, ...patch } : p));
    window.localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function saveProfiles(profiles) {
  try {
    window.localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // ignore storage errors
  }
}

export default function AuthModal({
  isOpen,
  initialMode = "login",
  initialRole = "caregiver",
  onClose,
  onAuthenticate,
}) {
  const [mode, setMode] = useState(initialMode);
  const [role, setRole] = useState(initialRole);

  // Explicit empty defaults — never assume or pre-fill user details
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Role-specific explicit fields
  const [conditions, setConditions] = useState([]);
  const [allergies, setAllergies] = useState([]);
  const [relation, setRelation] = useState("");
  const [licenseId, setLicenseId] = useState("");
  const [shiftLabel, setShiftLabel] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setRole(initialRole);
    setError("");
    setNotice("");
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
  const registeredProfiles = readRegisteredProfiles();

  function handleSignup(e) {
    e.preventDefault();
    setError("");
    setNotice("");

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();
    const cleanCity = city.trim();
    const cleanPincode = pincode.trim();
    const numericAge = Number(age);

    if (!cleanName) {
      setError("Please enter your full name.");
      return;
    }
    if (!numericAge || numericAge < 1 || numericAge > 120) {
      setError("Please enter a valid age.");
      return;
    }
    if (!gender) {
      setError("Please select your gender.");
      return;
    }
    if (cleanPhone.replace(/\D/g, "").length < 10) {
      setError("Please enter a valid 10-digit phone number.");
      return;
    }
    if (!cleanCity) {
      setError("Please enter your city.");
      return;
    }
    if (!cleanPincode || cleanPincode.length < 4) {
      setError("Please enter your pincode.");
      return;
    }
    if (role === "caregiver" && !relation) {
      setError("Please select your relationship to the patient.");
      return;
    }
    if (role === "nurse" && !licenseId.trim()) {
      setError("Please enter your Nursing Registration / License ID.");
      return;
    }
    if (role === "nurse" && !shiftLabel) {
      setError("Please select your shift.");
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.trim().length < 6) {
      setError("Please create a password with at least 6 characters.");
      return;
    }

    const profiles = readRegisteredProfiles();
    const duplicate = profiles.find(
      (p) => p.email === cleanEmail && p.role === role
    );
    if (duplicate) {
      setError("A profile with this email and role already exists. Please sign in instead.");
      return;
    }

    const newProfile = {
      id: `profile-${Date.now()}`,
      role,
      name: cleanName,
      age: numericAge,
      gender,
      phone: cleanPhone,
      city: cleanCity,
      pincode: cleanPincode,
      email: cleanEmail,
      password: password.trim(),
      conditions: role === "patient" ? conditions : [],
      allergies: role === "patient" ? allergies : [],
      relation: role === "caregiver" ? relation : null,
      licenseId: role === "nurse" ? licenseId.trim() : null,
      shiftLabel: role === "nurse" ? shiftLabel : null,
      patientId: null,
      patientIds: [],
      acceptedPatientIds: [],
      createdAt: new Date().toISOString(),
    };

    saveProfiles([...profiles, newProfile]);
    setPassword("");
    setMode("login");
    setNotice(
      `Profile created for ${cleanName} (${activeRole.label}). Enter your password to sign in.`
    );
  }

  function handleLogin(e) {
    e.preventDefault();
    setError("");
    setNotice("");

    const identifier = email.trim().toLowerCase();
    if (!identifier) {
      setError("Please enter your registered email or phone number.");
      return;
    }
    if (!password.trim()) {
      setError("Please enter your password.");
      return;
    }

    const profiles = readRegisteredProfiles();
    const matchedProfile = profiles.find(
      (p) =>
        p.role === role &&
        (p.email === identifier ||
          p.phone.replace(/\D/g, "") === identifier.replace(/\D/g, ""))
    );

    if (!matchedProfile) {
      setError(
        `No ${activeRole.label.toLowerCase()} profile found for this account. Create your profile in Sign up first.`
      );
      return;
    }

    if (matchedProfile.password !== password.trim()) {
      setError("Incorrect password. Please try again.");
      return;
    }

    const { password: _hidden, ...safeSession } = matchedProfile;
    onAuthenticate(safeSession);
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
      <div className="w-full max-w-2xl max-h-[94dvh] overflow-y-auto rounded-3xl border border-border bg-card p-5 sm:p-6 shadow-calm space-y-3.5 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close authentication modal"
          className="absolute top-4 right-4 w-8 h-8 rounded-full border border-border flex items-center justify-center text-muted hover:text-ink hover:border-tiffany transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Brand Header + Mode Switch */}
        <div className="space-y-2.5">
          <div className="flex items-center">
            <CuraWordmark className="h-7 sm:h-8 w-auto text-ink" />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="cura-auth-title" className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
                {mode === "login" ? "Sign in to CURA" : "Create your profile"}
              </h2>
              <p className="text-xs text-muted mt-0.5">
                {mode === "login"
                  ? "Sign in with a profile you created during Sign up."
                  : "Enter your basic information to register as a Patient, Caregiver, or Nurse."}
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
                  setNotice("");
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

        {/* 3-Way Role Selector: Patient / Caregiver / Visiting Nurse */}
        <div className="grid grid-cols-3 gap-2">
          {ROLES.map((item) => {
            const Icon = item.icon;
            const selected = item.id === role;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setRole(item.id);
                  setError("");
                }}
                className={`text-left rounded-2xl border p-2.5 transition-all ${
                  selected
                    ? "border-tiffany bg-tiffany-soft/70"
                    : "border-border bg-surface/50 hover:border-tiffany/60"
                }`}
              >
                <Icon className={`w-4 h-4 mb-1 ${selected ? "text-burnt" : "text-muted"}`} />
                <div className="text-xs font-semibold text-ink">{item.label}</div>
                <div className="text-[11px] text-muted leading-snug mt-0.5 line-clamp-2">
                  {item.tagline}
                </div>
              </button>
            );
          })}
        </div>

        {notice && (
          <div className="rounded-xl border border-[#2F7A6D]/35 bg-[#2F7A6D]/10 px-3.5 py-2 text-xs text-ink flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#2F7A6D] shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {mode === "signup" ? (
          <form onSubmit={handleSignup} className="space-y-2.5">
            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Full name *
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter full name"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">Age *</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="Age"
                    className="w-full rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">
                    Gender *
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full rounded-xl border border-border bg-surface px-2.5 py-1.5 text-sm text-ink focus:outline-none focus:border-tiffany-deep"
                  >
                    <option value="" disabled>
                      Select
                    </option>
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Phone number *
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">City *</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Enter city"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Pincode *
                </label>
                <input
                  type="text"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  placeholder="Enter pincode"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>
            </div>

            {role === "patient" && (
              <ChronicAllergySelector
                conditions={conditions}
                onChangeConditions={setConditions}
                allergies={allergies}
                onChangeAllergies={setAllergies}
              />
            )}

            {role === "caregiver" && (
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Relationship to patient *
                </label>
                <select
                  value={relation}
                  onChange={(e) => setRelation(e.target.value)}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:border-tiffany-deep"
                >
                  <option value="" disabled>
                    Select relationship
                  </option>
                  <option value="Daughter / Son">Daughter / Son</option>
                  <option value="Spouse">Spouse</option>
                  <option value="Family Member">Family Member</option>
                  <option value="Home Care Aide">Home Care Aide</option>
                </select>
              </div>
            )}

            {role === "nurse" && (
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">
                    Nursing Registration / ID *
                  </label>
                  <input
                    type="text"
                    value={licenseId}
                    onChange={(e) => setLicenseId(e.target.value)}
                    placeholder="Enter registration ID"
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">
                    Preferred Shift *
                  </label>
                  <select
                    value={shiftLabel}
                    onChange={(e) => setShiftLabel(e.target.value)}
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:border-tiffany-deep"
                  >
                    <option value="" disabled>
                      Select shift
                    </option>
                    <option value="Morning (08:00–16:00)">Morning (08:00–16:00)</option>
                    <option value="Evening (16:00–22:00)">Evening (16:00–22:00)</option>
                    <option value="Night (22:00–06:00)">Night (22:00–06:00)</option>
                  </select>
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Email address *
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter email address"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Create password * (min 6 chars)
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>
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
              Create {activeRole.label} Profile
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">
                Registered email or phone number
              </label>
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter registered email or mobile"
                className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-burnt/35 bg-burnt-soft px-3 py-2.5 text-xs text-burnt font-medium flex flex-wrap items-center justify-between gap-2">
                <span>{error}</span>
                {error.includes("Sign up") && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signup");
                      setError("");
                    }}
                    className="underline font-semibold text-ink hover:text-burnt"
                  >
                    Create profile →
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-burnt text-white px-5 py-2.5 text-sm font-semibold shadow-burnt hover:opacity-95 transition-opacity"
            >
              Sign in as {activeRole.label}
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>
                {registeredProfiles.length === 0
                  ? "No profile registered on this device yet."
                  : `${registeredProfiles.length} profile(s) registered locally.`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError("");
                }}
                className="font-medium text-primary hover:underline"
              >
                New here? Sign up first →
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
