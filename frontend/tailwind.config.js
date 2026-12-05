/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        surface: "var(--cura-surface)",
        card: "var(--cura-card)",
        ink: "var(--cura-ink)",
        muted: "var(--cura-muted)",
        border: "var(--cura-border)",
        primary: "var(--cura-primary)",
        "primary-soft": "var(--cura-primary-soft)",
        safe: "var(--cura-safe)",
        warn: "var(--cura-warn)",
        danger: "var(--cura-danger)",
      },
    },
  },
  plugins: [],
};
