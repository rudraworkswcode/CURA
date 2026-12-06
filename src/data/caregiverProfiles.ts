import { CaregiverProfile } from "../types/cura";

// Premade sample caregiver profiles linked to the live seeded CURA patients.
// Sample profiles remain quick one-tap logins with no sign-up flow.
export const PREMADE_CAREGIVER_PROFILES: CaregiverProfile[] = [
  {
    id: "caregiver-priya-kulkarni",
    name: "Priya Kulkarni",
    initials: "PK",
    isSample: true,
    relation: "Daughter",
    age: 42,
    gender: "Female",
    phone: "+91 98220 11402",
    city: "Pune",
    pincode: "411004",
    email: "priya.kulkarni@cura.demo",
    patientIds: ["11111111-1111-1111-1111-111111111111"],
    subtitle: "Ramesh Kulkarni · Pune",
  },
  {
    id: "caregiver-arvind-iyer",
    name: "Arvind Iyer",
    initials: "AI",
    isSample: true,
    relation: "Son",
    age: 39,
    gender: "Male",
    phone: "+91 98450 22918",
    city: "Bengaluru",
    pincode: "560011",
    email: "arvind.iyer@cura.demo",
    patientIds: ["22222222-2222-2222-2222-222222222222"],
    subtitle: "Meenakshi Iyer · Bengaluru",
  },
];
