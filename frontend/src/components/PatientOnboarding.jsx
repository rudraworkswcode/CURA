import React, { useState } from "react";
import { ArrowRight, HeartHandshake, Loader2, LogOut, Stethoscope, UserPlus } from "lucide-react";
import { curaApi } from "../api/client";
import { CuraWordmark } from "./CuraLogoMark";

const CONDITION_OPTIONS = [
  { label: "Diabetes (Type 2)", value: "diabetes_t2" },
  { label: "Hypertension", value: "hypertension" },
  { label: "Hypothyroidism", value: "hypothyroidism" },
];

export default function PatientOnboarding({
  authUser,
  onPatientCreated,
  onSignOut,
  onCancel,
}) {
  const isPatientRole = authUser.role === "patient";

  const [fullName, setFullName] = useState(isPatientRole ? authUser.name || "" : "");
  const [age, setAge] = useState(isPatientRole && authUser.age ? String(authUser.age) : "");
  const [city, setCity] = useState(isPatientRole ? authUser.city || "" : "");
  const [pincode, setPincode] = useState(isPatientRole ? authUser.pincode || "" : "");
  const [conditions, setConditions] = useState(
    isPatientRole && Array.isArray(authUser.conditions) ? authUser.conditions : []
  );
  const [allergiesText, setAllergiesText] = useState(
    isPatientRole && Array.isArray(authUser.allergies) ? authUser.allergies.join(", ") : ""
  );
  const [doctorName, setDoctorName] = useState("");
  const [caregiverName, setCaregiverName] = useState(
    isPatientRole ? "" : authUser.name || ""
  );
  const [sodiumLimit, setSodiumLimit] = useState("");
  const [careModeChoice, setCareModeChoice] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function toggleCondition(val) {
    setConditions((prev) =>
      prev.includes(val) ? prev.filter((c) => c !== val) : [...prev, val]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const cleanName = fullName.trim();
    const numericAge = Number(age);
    const cleanCity = city.trim();
    const cleanPincode = pincode.trim();
    const cleanDoctor = doctorName.trim();
    const cleanCaregiver = caregiverName.trim();
    const numericSodium = Number(sodiumLimit);

    if (!cleanName) {
      setError("Enter patient full name.");
      return;
    }
    if (!numericAge || numericAge < 1 || numericAge > 129) {
      setError("Enter a valid age.");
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
    if (!cleanDoctor) {
      setError("Enter doctor name.");
      return;
    }
    if (!cleanCaregiver) {
      setError("Enter caregiver name.");
      return;
    }
    if (!numericSodium || numericSodium <= 0) {
      setError("Enter daily sodium limit (mg).");
      return;
    }
    if (!careModeChoice) {
      setError("Select a care plan mode.");
      return;
    }

    setBusy(true);
    try {
      const parsedAllergies = allergiesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const created = await curaApi.createPatient({
        full_name: cleanName,
        age: numericAge,
        city: cleanCity,
        pincode: cleanPincode,
        chronic_conditions: conditions,
        allergies: parsedAllergies,
        nurse_assisted_mode: careModeChoice === "nurse",
        doctor_name: cleanDoctor,
        caregiver_name: cleanCaregiver,
        daily_sodium_limit_mg: numericSodium,
      });
      onPatientCreated(created);
    } catch (err) {
      setError(err.message || "Unable to save patient details.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cura-portal min-h-screen bg-surface text-ink flex flex-col">
      <header className="bg-card/95 backdrop-blur-md border-b-2 border-[#BE5103]/20 shadow-sm">
        <div className="max-w-4xl mx-auto px-5 sm:px-8 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CuraWordmark className="h-[22px] w-auto text-ink" />
            <span className="rounded-xl border border-[#BE5103]/35 bg-[#FFF0E4] px-3 py-1.5 text-xs sm:text-sm font-semibold text-[#9A3F02]">
              {isPatientRole ? "Patient" : "Caregiver"} · {authUser.name}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {onCancel && (
              <button type="button" onClick={onCancel} className="cura-btn-secondary">
                Back to portal
              </button>
            )}
            <button type="button" onClick={onSignOut} className="cura-btn-danger">
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-8">
        <div className="w-full max-w-2xl rounded-3xl border-2 border-[#BE5103]/25 bg-card p-6 sm:p-8 shadow-md space-y-6 animate-cura-in">
          <div className="flex items-center gap-2.5 border-b border-border pb-4">
            <div className="w-10 h-10 rounded-xl bg-[#FFF0E4] text-[#BE5103] flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              {isPatientRole ? "Care Details" : "Add Patient"}
            </h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {!isPatientRole && (
              <>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-semibold text-ink mb-1.5">
                      Patient full name *
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter patient's full name"
                      className="cura-input"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-ink mb-1.5">Age *</label>
                    <input
                      type="number"
                      min={1}
                      max={129}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      placeholder="Age"
                      className="cura-input"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-ink mb-1.5">City *</label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Enter city"
                      className="cura-input"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-ink mb-1.5">Pincode *</label>
                    <input
                      type="text"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="Enter pincode"
                      className="cura-input"
                    />
                  </div>
                </div>

                <div className="rounded-2xl border-2 border-[#BE5103]/20 bg-surface p-4 space-y-4">
                  <div>
                    <span className="block text-sm font-semibold text-ink mb-2">
                      Chronic conditions
                    </span>
                    <div className="flex flex-wrap gap-2.5">
                      {CONDITION_OPTIONS.map((opt) => {
                        const active = conditions.includes(opt.value);
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => toggleCondition(opt.value)}
                            className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold border-2 transition-all active:scale-[0.98] ${
                              active
                                ? "border-[#BE5103] bg-[#BE5103] text-white shadow-sm"
                                : "border-[#BE5103]/30 bg-card text-ink hover:border-[#BE5103] hover:bg-[#FFF0E4]"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-ink mb-1.5">
                      Allergies (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={allergiesText}
                      onChange={(e) => setAllergiesText(e.target.value)}
                      placeholder="Leave blank if none"
                      className="cura-input"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5">Doctor *</label>
                <input
                  type="text"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  placeholder="Enter doctor name"
                  className="cura-input"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5">Caregiver *</label>
                <input
                  type="text"
                  value={caregiverName}
                  onChange={(e) => setCaregiverName(e.target.value)}
                  placeholder="Enter caregiver name"
                  className="cura-input"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5">
                  Sodium limit (mg) *
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={sodiumLimit}
                  onChange={(e) => setSodiumLimit(e.target.value)}
                  placeholder="e.g. 50"
                  className="cura-input"
                />
              </div>
            </div>

            <div>
              <span className="block text-sm font-semibold text-ink mb-2">Care mode *</span>
              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCareModeChoice("caregiver")}
                  className={`min-h-[56px] text-left rounded-2xl border-2 px-4 py-3.5 transition-all flex items-center gap-3 active:scale-[0.98] ${
                    careModeChoice === "caregiver"
                      ? "border-[#BE5103] bg-[#BE5103] text-white shadow-md"
                      : "border-[#BE5103]/30 bg-card text-ink hover:border-[#BE5103] hover:bg-[#FFF0E4]"
                  }`}
                >
                  <HeartHandshake className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-bold">Caregiver-Led Mode</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCareModeChoice("nurse")}
                  className={`min-h-[56px] text-left rounded-2xl border-2 px-4 py-3.5 transition-all flex items-center gap-3 active:scale-[0.98] ${
                    careModeChoice === "nurse"
                      ? "border-[#BE5103] bg-[#BE5103] text-white shadow-md"
                      : "border-[#BE5103]/30 bg-card text-ink hover:border-[#BE5103] hover:bg-[#FFF0E4]"
                  }`}
                >
                  <Stethoscope className="w-5 h-5 shrink-0" />
                  <span className="text-sm font-bold">Nurse-Assisted Mode</span>
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border-2 border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 font-semibold">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="cura-btn-primary w-full min-h-[52px] text-base"
            >
              {busy ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  Save &amp; Enter CURA Portal
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
