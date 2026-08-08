/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Consigne design : gris ardoise + orange sécurité — pas de 3e accent.
        brand: {
          DEFAULT: "#0f172a", // slate-900
          orange: "#f97316",  // orange-500 sécurité
          orangeDark: "#ea580c"
        }
      },
      minHeight: { "touch": "48px" },
      minWidth: { "touch": "48px" }
    }
  },
  plugins: []
};
