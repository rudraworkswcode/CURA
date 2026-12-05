# CURA — Product Requirements Document (PRD)

> **Product:** CURA — Excipient-First Elder Care & Vitals-Driven Medication Co-Pilot
> **Target Market:** Indian seniors (60+) managing Type 2 Diabetes and Hypertension, their family caregivers, and optional visiting home nurses
> **Status:** Draft v1.0 (Pending Approval)

---

## 1. Problem Statement

Indian seniors managing chronic diabetes and hypertension routinely take 4 to 8 daily tablets across branded and generic formulations (including Pradhan Mantri Bhartiya Jan Aushadhi Kendra generics). While Indian pharmacy apps and elder-care tools track active salts or send pill reminders, **none inspect inactive excipients**—binders, hidden sugars, sodium disintegrants, synthetic azo dyes (e.g., tartrazine), or allergens (e.g., lactose)—even though:

1. Switching between commercial brands and Jan Aushadhi generics preserves the active salt (API) while silently changing inactive excipients, risking allergic reactions, glycemic/sodium load accumulation, or absorption shifts in narrow-therapeutic-index (NTI) drugs like **Levothyroxine**.
2. Polypharmacy causes cumulative excipient burden (e.g., hidden sodium across multiple antihypertensive/antidiabetic tablets in salt-sensitive hypertension).
3. Families split care responsibilities between family caregivers and visiting nurses without a unified vitals log, deterministic doctor-pre-approved dosage guardrails, or structured shift handoffs.
4. Gradual multi-day upward drift in blood pressure or fasting blood glucose goes unnoticed between quarterly clinic visits until an acute spike occurs.

**CURA** solves this by placing a **Universal Excipient Tracking Engine** at the center of daily elder care, paired with a **deterministic sliding-scale vitals engine**, **dual-mode Caregiver/Nurse coordination**, **10-day upward drift detection**, and **Telegram-native escalations and Jan Aushadhi volunteer refills**.

---

## 2. Target Users & Roles

| Role | Primary Goal | Primary Interface |
| :--- | :--- | :--- |
| **Caregiver** (Senior Patient or Family Member) | Check prescriptions for hidden excipient risks, log daily vitals and medicine stock, review multi-day care timeline, toggle visiting nurse support. | CURA Web App + Telegram Alerts |
| **Visiting Nurse** (Optional, per care plan) | Run excipient checks during visits, log vitals/stock into the shared record, read and submit shift handoff summaries. | CURA Web App (Nurse-Assisted Mode) |
| **Supervising Doctor** | Pre-approve sliding-scale rules; receive immediate Telegram escalations for excipient conflicts, danger-threshold vitals locks, and async 10-day drift reviews. | Telegram (no separate web portal in MVP) |
| **Verified Community Volunteer** | Receive low-stock refill dispatches via Telegram to pick up Jan Aushadhi Kendra refills for nearby seniors. | Telegram |

---

## 3. Competitive Landscape & Differentiation (`founder-competitors`)

All facts below are drawn from public sources accessed on 2026-12-05.

### 3.1 Competitor Matrix

| Competitor | Type | Public Source | Comparable Pricing (India) | Core Offering | Positioning / Focus |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Emoha Elder Care** | Direct (Elder Care) | [emoha.com](https://www.emoha.com/) / Play Store | Starts at ₹1,999/month (annual/tiered plans; extra for extended nursing) | 24/7 emergency helpdesk, "Emoha Daughter" check-ins, prescription tracking, home nurse add-ons | Subscription safety net and remote family peace of mind |
| **Portea Medical** | Direct (Home Nursing) | [portea.com](https://www.portea.com/) | Health Prime ~₹5,000/year; doctor visits ~₹2,000/visit; nursing variable per shift | Certified home nursing (12/24h), attendants, vitals/med administration, equipment rentals | Full-stack clinical home healthcare bridging hospital to home |
| **Khyaal** | Indirect (Senior App) | [khyaal.com](https://www.khyaal.com/) / [The Better India](https://www.thebetterindia.com/) | Free app; Club ₹999–₹1,499/year | Senior community sessions, digital literacy, prepaid card, simple WhatsApp reminders | Age-tech social engagement and safe digital utility |
| **BeatO** | Indirect (Diabetes/BP) | [beatoapp.com](https://www.beatoapp.com/) | Free app; smart glucometers/BP monitors ₹500–₹4,300; care programs ₹4,000–₹12,000+ | Glucometer/BP syncing, coach-led diabetes & hypertension tracking | Hardware-bundled chronic disease reversal & coaching |
| **Tata 1mg** | Indirect (Pharmacy) | [1mg.com](https://www.1mg.com/) | Free reminders; Care Plan ₹299–₹999 (6–12 months) | E-pharmacy, diagnostics, basic pill reminders, digital vault | Discounted online pharmacy & lab aggregator |
| **Medisafe** | Indirect (Med Tracker) | [medisafe.com](https://www.medisafe.com/) | ~₹400–₹450/month or ~₹3,300–₹3,500/year outside US | Complex dosing alarms, drug-drug interaction alerts, Medfriend caregiver alerts | Global medication adherence reminder app |
| **OpenFDA / DailyMed / Manual Leaflets** | Substitute | [dailymed.nlm.nih.gov](https://dailymed.nlm.nih.gov/) / [open.fda.gov](https://open.fda.gov/) | Free | US FDA structured product labels listing inactive ingredients (no Indian brand coverage; NIH Pillbox retired 2021) | Manual regulatory lookup; Indian buyers rely on physical cartons or pharmacist inquiries |

**Comparable Price Range:** ₹0/year (free pharmacy reminders / manual leaflets) | Median ~₹2,000–₹5,000/year (digital memberships) | Highest ₹24,000+/year (Emoha/Portea managed care & nursing).

### 3.2 Positioning Map

```text
                  HIGH CLINICAL / EXCIPIENT PRECISION
                                  ▲
                                  │
                                  │          ★ CURA (Target Gap)
                                  │   (Excipient-First + Deterministic
                                  │    Rules + Dual Caregiver/Nurse Mode)
                                  │
           DailyMed/OpenFDA ●     │
          (US-only, manual)       │
  LOW CARE ◄──────────────────────┼──────────────────────► HIGH CARE
  COORDINATION                    │                        COORDINATION
             Medisafe ●           │              ● Portea
             Tata 1mg ●           │              ● Emoha
             BeatO ●              │
                                  │    ● Khyaal
                                  ▼
                  LOW CLINICAL / EXCIPIENT PRECISION
```

### 3.3 Ranked Public Customer Complaints

1. **Inconsistent home attendant quality & handoff friction (Emoha, Portea):** Reddit and Justdial users report high attendant turnover, uneven training among General Duty Assistants (GDAs), and coordination delays during escalations.
2. **Missing/wrong orders & bot-locked support (Tata 1mg):** Reddit and Trustpilot complaints cite incomplete medicine deliveries and automated chat loops blocking human help.
3. **Aggressive upsell calls & hardware friction (BeatO):** Play Store and Reddit reviewers flag repeated sales calls from coaches after logging readings and occasional strip/sensor inconsistencies.
4. **Paywalls & silenced background alarms (Medisafe):** Non-US users cite strict subscription paywalls for multi-drug/family tracking and Android battery killers suppressing reminders.
5. **Zero centralized Indian excipient visibility (CDSCO / Market-wide):** Unlike US DailyMed, India lacks a searchable public excipient database for commercial and Jan Aushadhi formulations, forcing patients with lactose, sodium, sugar, or azo-dye sensitivities to inspect physical inserts manually.

### 3.4 The Gap CURA Owns

No Indian elder-care or chronic-care platform combines:
1. **Excipient-first Indian prescription screening** (active salt + inactive binders, sugars, sodium, dyes, allergens, and cumulative polypharmacy load) that flags generic/brand excipient shifts without making unsafe autonomous drug swaps.
2. **Deterministic, doctor-pre-approved sliding-scale vitals safety** (zero LLM math, hard dosage locks on danger breaches) paired with **10-day ML drift detection**.
3. **Toggleable Caregiver-Led vs. Nurse-Assisted workflows** with structured shift handoffs that eliminate attendant handoff amnesia, plus **Jan Aushadhi volunteer refill dispatch** via zero-friction Telegram alerts.

### 3.5 Primary Competitive Threat

**Tata 1mg** (fastest to copy excipient tagging on their existing SKU catalog) and **Emoha / Portea** (could add structured handoff checklists to existing caregiver apps). CURA's moat is clinical safety neutrality: unlike pharmacies (incentivized to upsell brands) or coaching apps (incentivized to upsell plans), CURA strictly protects patients across Jan Aushadhi generics and commercial brands while keeping the supervising doctor in control via Telegram.

---

## 4. Core Functional Requirements

| ID | Requirement | Description & Behavior |
| :--- | :--- | :--- |
| **FR-1** | **Universal Excipient Tracking Engine** | Primary workspace accessible to both Caregivers and Visiting Nurses to inspect every active medication's inactive ingredients. |
| **FR-2** | **OCR & Excipient Extraction** | Accept an uploaded prescription image (processed via Gemini Vision OCR) or manual drug entry. Map extracted Indian brand/salt names against a local JSON excipient dataset seeded from OpenFDA/DailyMed to return drug name, active salt, and categorized excipients (binders, sugars, sodium, dyes, allergens). |
| **FR-3** | **Patient & Polypharmacy Cross-Check** | Cross-check extracted excipients against the patient's known allergies, chronic conditions (e.g., diabetes -> hidden sugars; hypertension -> sodium), NTI drug switch warnings (e.g., Levothyroxine), and cumulative daily polypharmacy excipient load across all active medications. |
| **FR-4** | **Conflict Flagging & Doctor Escalation** | Flag every excipient conflict with severity (`warning` / `critical`) and escalate immediately to the supervising doctor via Telegram. **Hard Rule:** Never autonomously recommend or swap prescription drugs. |
| **FR-5** | **Dual-Mode Care Plan Toggle** | Toggle on the patient care plan switching between **Caregiver-Led Mode** (`nurse_assisted_mode: false`) and **Nurse-Assisted Mode** (`nurse_assisted_mode: true`). Enabling it activates nurse actor logging and shift handoff views; disabling hides nurse-only UI cleanly. |
| **FR-6** | **Shared Vitals & Stock Logger** | Single form accessible to Caregivers and Visiting Nurses logging systolic/diastolic BP (mmHg), fasting blood glucose (mg/dL), SpO2 (%), and remaining medication stock (days), tagged with `logged_by_role`. |
| **FR-7** | **Deterministic Sliding-Scale Engine** | Evaluate logged vitals strictly against a doctor-pre-approved JSON sliding-scale ruleset per patient. **Hard Rule:** Never invoke an LLM to calculate, suggest, or alter medication dosages. |
| **FR-8** | **Danger Threshold Dosage Lock & Instant Alerts** | If any vital breaches a danger threshold (e.g., BP >= 180/120, glucose < 70 or >= 300, SpO2 < 92), immediately set `dosage_locked = true` on the patient care plan and send instant Telegram alerts to both the supervising doctor and caregiver. |
| **FR-9** | **Multi-Day Care Timeline & Shift Handoff** | Render a chronological multi-day care timeline for caregivers (vitals, excipient alerts, dosage locks, refills, nurse notes) and a structured shift handoff summary for incoming nurses (active locks, latest vitals, pending alerts, stock status, outgoing nurse note). |
| **FR-10** | **10-Day Upward Vitals Drift Detection** | Run Scikit-learn `IsolationForest` over the trailing 10+ days of vitals paired with a deterministic upward-slope check. When sustained upward drift is detected, queue an asynchronous doctor review via Telegram without locking immediate dosages unless danger thresholds are also breached. |
| **FR-11** | **Jan Aushadhi Volunteer Refill Dispatch** | When logged medication stock drops to or below the low-stock threshold (default `<= 3` days), locate the nearest verified community volunteer (by Haversine distance) and dispatch a Jan Aushadhi Kendra refill request via Telegram. |
| **FR-12** | **Local Telegram Preview Fallback** | Store every generated Telegram alert (doctor, caregiver, volunteer) in Supabase and expose a local REST preview endpoint + frontend UI panel so the full demo works reliably offline without live Telegram delivery. |

---

## 5. Clinical Safety & Compliance Guardrails (Non-Negotiable)

1. **No Autonomous Prescribing or Drug Swapping:** Every conflict alert explicitly directs escalation to the supervising doctor and forbids generating alternative drug brand/salt recommendations.
2. **Zero LLM Dosage Math:** Gemini Vision is strictly isolated to OCR/text extraction of prescription images. All dosage rules, danger locks, and excipient conflict checks are 100% deterministic Python logic.
3. **Zero Real PII:** All seed data, tests, and demo fixtures use synthetic Indian senior personas and synthetic Telegram chat IDs.
4. **Fail-Safe Dosage Lock:** Once a danger threshold triggers `dosage_locked = true`, regular vitals logs cannot auto-clear the lock; only an explicit doctor approval action clears it.

---

## 6. MVP Scope Boundaries (`ponytail` Guardrails)

To keep the build focused, verifiable, and handoff-ready, the following are **explicitly out of scope** for MVP:
- User authentication / RBAC OAuth flows (MVP uses explicit role selector `caregiver` / `nurse` + patient switcher for rapid demo and frontend handoff).
- Separate Doctor web portal or Volunteer mobile app (both operate via Telegram messages + preview panel).
- Real-time WebSockets / push notifications (standard REST fetch + manual/interval refresh).
- Live payment processing or pharmacy API ordering for Jan Aushadhi Kendras.
- Native iOS/Android builds (responsive React + Vite + Tailwind web app strictly following `DESIGN.md`).
