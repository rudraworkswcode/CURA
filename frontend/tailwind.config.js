/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        surface: "rgb(var(--cura-surface-rgb) / <alpha-value>)",
        card: "rgb(var(--cura-card-rgb) / <alpha-value>)",
        ink: "var(--cura-ink)",
        muted: "var(--cura-muted)",
        border: "var(--cura-border)",
        primary: "rgb(var(--cura-primary-rgb) / <alpha-value>)",
        "primary-soft": "var(--cura-primary-soft)",
        tiffany: "rgb(var(--cura-tiffany-rgb) / <alpha-value>)",
        "tiffany-deep": "var(--cura-tiffany-deep)",
        "tiffany-soft": "var(--cura-tiffany-soft)",
        burnt: "var(--cura-burnt)",
        "burnt-soft": "var(--cura-burnt-soft)",
        safe: "var(--cura-safe)",
        warn: "var(--cura-warn)",
        danger: "var(--cura-danger)",
      },
      boxShadow: {
        tiffany: "0 14px 40px -12px rgba(10, 186, 181, 0.35)",
        burnt: "0 14px 36px -12px rgba(190, 81, 3, 0.38)",
        calm: "0 20px 60px -24px rgba(6, 78, 59, 0.14)",
      },
    },
  },
  plugins: [],
};
