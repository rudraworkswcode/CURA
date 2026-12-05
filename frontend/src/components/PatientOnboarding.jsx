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

  // Explicit empty state — never assume or pre-fill arbitrary values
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
  const [careModeChoice, setCareModeChoice] = useState(""); // "" | "caregiver" | "nurse"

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
      setError("Please enter the patient's full name.");
      return;
    }
    if (!numericAge || numericAge < 1 || numericAge > 129) {
      setError("Please enter a valid patient age.");
      return;
    }
    if (!cleanCity) {
      setError("Please enter the patient's city.");
      return;
    }
    if (!cleanPincode || cleanPincode.length < 4) {
      setError("Please enter the patient's pincode.");
      return;
    }
    if (!cleanDoctor) {
      setError("Please enter the supervising doctor's name.");
      return;
    }
    if (!cleanCaregiver) {
      setError("Please enter the primary caregiver's name.");
      return;
    }
    if (!numericSodium || numericSodium <= 0) {
      setError("Please enter the daily excipient sodium limit (in mg).");
      return;
    }
    if (!careModeChoice) {
      setError("Please select a care plan mode (Caregiver-Led or Nurse-Assisted).");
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
    <div className="min-h-screen bg-surface text-ink flex flex-col">
      <header className="bg-card/85 backdrop-blur-md border-b border-border">
        <div className="max-w-4xl mx-auto px-5 sm:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CuraWordmark className="h-[20px] w-auto text-ink" />
            <span className="rounded-full border border-tiffany/60 bg-tiffany-soft px-2.5 py-0.5 text-[11px] font-medium text-ink">
              {isPatientRole ? "Patient" : "Caregiver"} · {authUser.name}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="rounded-full border border-border bg-surface px-3 py-1.5 font-medium text-ink hover:border-tiffany transition-colors"
              >
                Back to portal
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 font-medium text-muted hover:text-burnt hover:border-burnt/40 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-2xl rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-calm space-y-6 animate-cura-in">
          <div className="space-y-1.5 border-b border-border pb-4">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C86D4B]">
              <UserPlus className="w-3.5 h-3.5" />
              {isPatientRole ? "Complete Clinical Profile" : "Patient Intake"}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              {isPatientRole
                ? "Add your supervising care details"
                : "Enter your patient's details"}
            </h1>
            <p className="text-xs sm:text-sm text-muted">
              {isPatientRole
                ? "Provide your doctor, caregiver, and daily sodium limit before entering your personal portal."
                : "Your workspace starts blank—no pre-filled medications or vitals are assumed. Enter the patient you are caring for to open the portal."}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isPatientRole && (
              <>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-muted mb-1">
                      Patient full name *
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter patient's full name"
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">
                      Patient age *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={129}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      placeholder="Age"
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">City *</label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Enter city"
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">Pincode *</label>
                    <input
                      type="text"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="Enter pincode"
                      className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                    />
                  </div>
                </div>

                <div className="rounded-2xl border border-border bg-surface/60 p-4 space-y-3">
                  <div>
                    <span className="block text-xs font-medium text-muted mb-1.5">
                      Chronic conditions (select all that apply, if any)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {CONDITION_OPTIONS.map((opt) => {
                        const active = conditions.includes(opt.value);
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => toggleCondition(opt.value)}
                            className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                              active
                                ? "border-tiffany bg-tiffany-soft text-ink"
                                : "border-border bg-card text-muted hover:text-ink"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-muted mb-1">
                      Known allergies / excipient sensitivities (optional, comma-separated)
                    </label>
                    <input
                      type="text"
                      value={allergiesText}
                      onChange={(e) => setAllergiesText(e.target.value)}
                      placeholder="Leave blank if none"
                      className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Supervising doctor *
                </label>
                <input
                  type="text"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  placeholder="Enter doctor name"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Primary caregiver *
                </label>
                <input
                  type="text"
                  value={caregiverName}
                  onChange={(e) => setCaregiverName(e.target.value)}
                  placeholder="Enter caregiver name"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Daily sodium limit (mg) *
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={sodiumLimit}
                  onChange={(e) => setSodiumLimit(e.target.value)}
                  placeholder="e.g. 50"
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-muted mb-1.5">
                Care plan mode *
              </span>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setCareModeChoice("caregiver")}
                  className={`text-left rounded-2xl border p-3.5 transition-colors flex items-start gap-3 ${
                    careModeChoice === "caregiver"
                      ? "border-tiffany bg-tiffany-soft/70"
                      : "border-border bg-surface/60 hover:border-tiffany/60"
                  }`}
                >
                  <HeartHandshake className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-ink">Caregiver-Led Mode</div>
                    <div className="text-[11px] text-muted mt-0.5">
                      Family-managed vitals, excipients, and refill tracking.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setCareModeChoice("nurse")}
                  className={`text-left rounded-2xl border p-3.5 transition-colors flex items-start gap-3 ${
                    careModeChoice === "nurse"
                      ? "border-tiffany bg-tiffany-soft/70"
                      : "border-border bg-surface/60 hover:border-tiffany/60"
                  }`}
                >
                  <Stethoscope className="w-4 h-4 text-[#C86D4B] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-semibold text-ink">Nurse-Assisted Mode</div>
                    <div className="text-[11px] text-muted mt-0.5">
                      Enables visiting nurse vitals logging &amp; shift handoffs.
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-burnt/35 bg-burnt-soft px-3.5 py-2.5 text-xs text-burnt font-medium">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-burnt text-white px-5 py-3 text-sm font-semibold shadow-burnt hover:opacity-95 transition-opacity disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating patient record...
                </>
              ) : (
                <>
                  Save &amp; Enter CURA Portal
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
