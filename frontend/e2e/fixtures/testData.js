import zlib from "node:zlib";

export const TEST_ACCOUNTS = {
  caregiverStandard: {
    role: "caregiver",
    roleLabel: "Caregiver",
    name: "Kamala Deshpande",
    age: "46",
    gender: "Female",
    phone: "9845011101",
    city: "Bengaluru",
    pincode: "560038",
    relation: "Daughter / Son",
    email: "caregiver.kamala@cura-test.in",
    password: "CuraTest@2026!",
  },
  caregiverMultiAllergy: {
    role: "caregiver",
    roleLabel: "Caregiver",
    name: "Raghav Menon",
    age: "42",
    gender: "Male",
    phone: "9845022202",
    city: "Bengaluru",
    pincode: "560011",
    relation: "Daughter / Son",
    email: "caregiver.raghav@cura-test.in",
    password: "CuraTest@2026!",
  },
  visitingNurse: {
    role: "nurse",
    roleLabel: "Visiting Nurse",
    name: "Nurse Ananya Rao",
    age: "31",
    gender: "Female",
    phone: "9845033303",
    city: "Bengaluru",
    pincode: "560038",
    licenseId: "RN-KA-2026",
    shiftLabel: "Morning (08:00–16:00)",
    email: "nurse.ananya@cura-test.in",
    password: "NurseTest@2026!",
  },
  supervisingDoctor: {
    role: "doctor",
    name: "Dr. Shetty",
    email: "dr.shetty@cura-test.in",
    password: "DocTest@2026!",
  },
  invalidUser: {
    role: "caregiver",
    email: "unknown@cura-test.in",
    password: "WrongPass123",
  },
  patientReadOnly: {
    role: "patient",
    roleLabel: "Patient",
    name: "Suresh Deshpande",
    age: "74",
    gender: "Male",
    phone: "9845044404",
    city: "Bengaluru",
    pincode: "560038",
    conditions: ["Diabetes (T2)", "Hypertension"],
    allergies: "tartrazine, lactose",
    email: "patient.suresh@cura-test.in",
    password: "CuraTest@2026!",
  },
};

export const SYNTHETIC_PATIENTS = {
  kamalaPatient: {
    fullName: "Mohan Deshpande",
    age: "74",
    city: "Bengaluru",
    pincode: "560038",
    conditions: ["Diabetes (Type 2)", "Hypertension"],
    conditionValues: ["diabetes_t2", "hypertension"],
    allergies: "",
    doctorName: "Dr. Shetty",
    caregiverName: "Kamala Deshpande",
    sodiumLimit: "50",
    careMode: "Caregiver-Led Mode",
  },
  raghavMultiAllergyPatient: {
    fullName: "Lakshmi Menon",
    age: "71",
    city: "Bengaluru",
    pincode: "560011",
    conditions: ["Diabetes (Type 2)", "Hypertension", "Hypothyroidism"],
    conditionValues: ["diabetes_t2", "hypertension", "hypothyroidism"],
    allergies: "tartrazine, lactose, sulfites",
    doctorName: "Dr. Shetty",
    caregiverName: "Raghav Menon",
    sodiumLimit: "50",
    careMode: "Caregiver-Led Mode",
  },
};

// Minimal 5x7 uppercase/digit bitmap font for pure-Node PNG prescription rendering (zero native deps)
const GLYPHS = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10001", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  ":": ["00000", "00100", "00100", "00000", "00100", "00100", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeGrayscalePng(width, height, pixels) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0; // filter none
    pixels.copy(raw, y * (width + 1) + 1, y * width, (y + 1) * width);
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

export function buildBlankWhitePngBuffer(width = 160, height = 100) {
  const pixels = Buffer.alloc(width * height, 255);
  return encodeGrayscalePng(width, height, pixels);
}

export function buildSamplePrescriptionPngBuffer(
  lines = ["RX:", "1. TAB LOSAR 50 MG", "2. CAP PAN-D", "3. TAB TELMA 40 MG"],
) {
  const scale = 4;
  const charW = 6 * scale;
  const lineH = 11 * scale;
  const width = 560;
  const height = 260;
  const pixels = Buffer.alloc(width * height, 255);

  lines.forEach((line, lineIdx) => {
    const startY = 30 + lineIdx * lineH;
    const upper = line.toUpperCase();
    for (let i = 0; i < upper.length; i++) {
      const glyph = GLYPHS[upper[i]] || GLYPHS[" "];
      const startX = 28 + i * charW;
      for (let gy = 0; gy < glyph.length; gy++) {
        for (let gx = 0; gx < glyph[gy].length; gx++) {
          if (glyph[gy][gx] !== "1") continue;
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              const px = startX + gx * scale + sx;
              const py = startY + gy * scale + sy;
              if (px >= 0 && px < width && py >= 0 && py < height) {
                pixels[py * width + px] = 15;
              }
            }
          }
        }
      }
    }
  });

  return encodeGrayscalePng(width, height, pixels);
}
