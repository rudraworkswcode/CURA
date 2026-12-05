import React, { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, HeartHandshake, Stethoscope, User, X } from "lucide-react";
import ChronicAllergySelector from "./ChronicAllergySelector";
import { CuraWordmark } from "./CuraLogoMark";

const PROFILES_STORAGE_KEY = "cura_registered_profiles";

const ROLES = [
  { id: "patient", label: "Patient", icon: User },
  { id: "caregiver", label: "Caregiver", icon: HeartHandshake },
  { id: "nurse", label: "Visiting Nurse", icon: Stethoscope },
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

  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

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
      setError("Enter full name.");
      return;
    }
    if (!numericAge || numericAge < 1 || numericAge > 120) {
      setError("Enter a valid age.");
      return;
    }
    if (!gender) {
      setError("Select gender.");
      return;
    }
    if (cleanPhone.replace(/\D/g, "").length < 10) {
      setError("Enter a 10-digit phone number.");
      return;
    }
    if (!cleanCity) {
      setError("Enter city.");
      return;
    }
    if (!cleanPincode || cleanPincode.length < 4) {
      setError("Enter pincode.");
      return;
    }
    if (role === "caregiver" && !relation) {
      setError("Select relationship.");
      return;
    }
    if (role === "nurse" && !licenseId.trim()) {
      setError("Enter registration ID.");
      return;
    }
    if (role === "nurse" && !shiftLabel) {
      setError("Select preferred shift.");
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.trim().length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    const profiles = readRegisteredProfiles();
    const duplicate = profiles.find((p) => p.email === cleanEmail && p.role === role);
    if (duplicate) {
      setError("Account already exists. Sign in instead.");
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
    setNotice(`Profile created for ${cleanName} (${activeRole.label}). Enter your password to sign in.`);
  }

  function handleLogin(e) {
    e.preventDefault();
    setError("");
    setNotice("");

    const identifier = email.trim().toLowerCase();
    if (!identifier) {
      setError("Enter registered email or phone.");
      return;
    }
    if (!password.trim()) {
      setError("Enter password.");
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
      setError(`No ${activeRole.label.toLowerCase()} profile found. Sign up first.`);
      return;
    }

    if (matchedProfile.password !== password.trim()) {
      setError("Incorrect password.");
      return;
    }

    const { password: _hidden, ...safeSession } = matchedProfile;
    onAuthenticate(safeSession);
  }

  return (
    <div
      className="cura-portal fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-cura-in"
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
          <X className="w-5 h-5" />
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

            <div className="inline-flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={mode === "login" ? "cura-btn-primary min-h-[42px] px-4" : "cura-btn-secondary min-h-[42px] px-4"}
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
                className={mode === "signup" ? "cura-btn-primary min-h-[42px] px-4" : "cura-btn-secondary min-h-[42px] px-4"}
              >
                Sign up
              </button>
            </div>
          </div>
        </div>

        {/* 3-Way Role Selector */}
        <div className="grid grid-cols-3 gap-2.5">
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
                className={`min-h-[56px] rounded-2xl border-2 px-3 py-2 flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.98] ${
                  selected
                    ? "border-[#0B6E8F] bg-[#0B6E8F] text-white shadow-md"
                    : "border-[#BE5103]/35 bg-surface text-ink hover:border-[#BE5103] hover:bg-[#E4F3F8]"
                }`}
              >
                <Icon className={`w-4 h-4 ${selected ? "text-white" : "text-[#BE5103]"}`} />
                <div className={`text-xs sm:text-sm font-bold text-center ${selected ? "text-white" : "text-ink"}`}>
                  {item.label}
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
                <label className="block text-xs font-bold text-ink mb-1">Full name *</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter full name"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Age *</label>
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
                  <label className="block text-xs font-bold text-ink mb-1">Gender *</label>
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
                <label className="block text-xs font-bold text-ink mb-1">Phone *</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1">City *</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Enter city"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1">Pincode *</label>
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
                <label className="block text-xs font-bold text-ink mb-1">Relationship *</label>
                <select
                  value={relation}
                  onChange={(e) => setRelation(e.target.value)}
                  className="cura-input"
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
                  <label className="block text-xs font-bold text-ink mb-1">Registration ID *</label>
                  <input
                    type="text"
                    value={licenseId}
                    onChange={(e) => setLicenseId(e.target.value)}
                    placeholder="Enter registration ID"
                    className="cura-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-ink mb-1">Shift *</label>
                  <select
                    value={shiftLabel}
                    onChange={(e) => setShiftLabel(e.target.value)}
                    className="cura-input"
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
                <label className="block text-xs font-bold text-ink mb-1">Email *</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter email address"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1">Password * (min 6)</label>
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
              <div className="rounded-xl border-2 border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-danger font-semibold">
                {error}
              </div>
            )}

            <button type="submit" className="cura-btn-primary w-full min-h-[52px] text-base">
              Create {activeRole.label} Profile
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-ink mb-1">Email or phone</label>
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter registered email or mobile"
                className="cura-input"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="cura-input"
              />
            </div>

            {error && (
              <div className="rounded-xl border-2 border-red-300 bg-red-50 px-4 py-3 text-sm text-danger font-semibold flex flex-wrap items-center justify-between gap-2">
                <span>{error}</span>
                {error.includes("Sign up") && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signup");
                      setError("");
                    }}
                    className="underline font-bold text-ink hover:text-[#BE5103]"
                  >
                    Create profile →
                  </button>
                )}
              </div>
            )}

            <button type="submit" className="cura-btn-primary w-full min-h-[52px] text-base">
              Sign in as {activeRole.label}
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
