export type ThemeMode = "light" | "dark";

export interface CuraColors {
  surface: string;
  card: string;
  ink: string;
  muted: string;
  border: string;
  primary: string;
  primarySoft: string;
  tiffany: string;
  tiffanyDeep: string;
  tiffanySoft: string;
  burnt: string;
  burntSoft: string;
  safe: string;
  safeSoft: string;
  safeBorder: string;
  safeText: string;
  warn: string;
  warnSoft: string;
  warnBorder: string;
  warnText: string;
  danger: string;
  dangerSoft: string;
  dangerBorder: string;
  dangerText: string;
  purpleSoft: string;
  purpleBorder: string;
  purpleText: string;
  orangeSoft: string;
  orangeBorder: string;
  orangeText: string;
  slateSoft: string;
  slateBorder: string;
  slateText: string;
  tealSoft: string;
  tealBorder: string;
  tealText: string;
  white: string;
  overlay: string;
}

export const LIGHT_COLORS: CuraColors = {
  surface: "#eef7f6",
  card: "#ffffff",
  ink: "#072622",
  muted: "#42635e",
  border: "rgba(6, 78, 59, 0.12)",
  primary: "#0a8f8a",
  primarySoft: "#e0f6f4",
  tiffany: "#81d8d0",
  tiffanyDeep: "#0abab5",
  tiffanySoft: "rgba(129, 216, 208, 0.22)",
  burnt: "#be5103",
  burntSoft: "rgba(190, 81, 3, 0.10)",
  safe: "#15803d",
  safeSoft: "#ecfdf5",
  safeBorder: "#a7f3d0",
  safeText: "#065f46",
  warn: "#be5103",
  warnSoft: "#fffbeb",
  warnBorder: "#fcd34d",
  warnText: "#92400e",
  danger: "#b91c1c",
  dangerSoft: "#fef2f2",
  dangerBorder: "#fecaca",
  dangerText: "#991b1b",
  purpleSoft: "#f3e8ff",
  purpleBorder: "#e9d5ff",
  purpleText: "#6b21a8",
  orangeSoft: "#ffedd5",
  orangeBorder: "#fed7aa",
  orangeText: "#9a3412",
  slateSoft: "#f1f5f9",
  slateBorder: "#e2e8f0",
  slateText: "#334155",
  tealSoft: "#ccfbf1",
  tealBorder: "#99f6e4",
  tealText: "#115e59",
  white: "#ffffff",
  overlay: "rgba(7, 38, 34, 0.48)",
};

export const DARK_COLORS: CuraColors = {
  surface: "#0e1b1a",
  card: "#132523",
  ink: "#ecf8f6",
  muted: "#98c7c0",
  border: "rgba(129, 216, 208, 0.16)",
  primary: "#0abab5",
  primarySoft: "rgba(129, 216, 208, 0.14)",
  tiffany: "#81d8d0",
  tiffanyDeep: "#0abab5",
  tiffanySoft: "rgba(129, 216, 208, 0.16)",
  burnt: "#e06b16",
  burntSoft: "rgba(224, 107, 22, 0.16)",
  safe: "#4ade80",
  safeSoft: "rgba(22, 163, 74, 0.16)",
  safeBorder: "rgba(74, 222, 128, 0.32)",
  safeText: "#86efac",
  warn: "#fb923c",
  warnSoft: "rgba(245, 158, 11, 0.16)",
  warnBorder: "rgba(251, 191, 36, 0.35)",
  warnText: "#fde68a",
  danger: "#f87171",
  dangerSoft: "rgba(220, 38, 38, 0.18)",
  dangerBorder: "rgba(248, 113, 113, 0.35)",
  dangerText: "#fecaca",
  purpleSoft: "rgba(147, 51, 234, 0.18)",
  purpleBorder: "rgba(192, 132, 252, 0.35)",
  purpleText: "#e9d5ff",
  orangeSoft: "rgba(234, 88, 12, 0.18)",
  orangeBorder: "rgba(251, 146, 60, 0.35)",
  orangeText: "#fed7aa",
  slateSoft: "rgba(148, 163, 184, 0.16)",
  slateBorder: "rgba(148, 163, 184, 0.3)",
  slateText: "#cbd5e1",
  tealSoft: "rgba(10, 186, 181, 0.20)",
  tealBorder: "rgba(129, 216, 208, 0.35)",
  tealText: "#99f6e4",
  white: "#ffffff",
  overlay: "rgba(0, 0, 0, 0.65)",
};

export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
};
