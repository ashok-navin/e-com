import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    screens: {
      xs: "481px",
      sm: "640px",
      md: "768px",
      lg: "1024px",
      xl: "1280px",
      "2xl": "1536px",
    },
    extend: {
      colors: {
        brand: {
          primary: "#0284C7",
          primaryDark: "#0369A1",
          primaryLight: "#E0F2FE",
          gold: "#38BDF8",
          goldDark: "#0284C7",
          goldLight: "#F0F9FF",
          green: "#0F766E",
          greenMid: "#2DD4BF",
          greenLight: "#F0FDFA",
          cream50: "#F4FAFF",
          cream100: "#E8F4FD",
          cream200: "#CFE7FA",
          stone: "#475569",
          charcoal: "#0F2942",
          // Compatibility aliases mapped cleanly to Buddy Craftwork sky blue palette
          dark: "#0284C7",
          forest: "#0369A1",
          lime: "#38BDF8",
          accent: "#38BDF8",
          light: "#E0F2FE",
          subtle: "#F4FAFF",
        },
        // Remapped palette so existing class names stay cohesive in Light Sky Blue
        forest: {
          950: "#0F2942",
          900: "#163859",
          850: "#1E4973",
          800: "#0369A1",
          700: "#0284C7",
          600: "#0EA5E9",
          500: "#38BDF8",
          400: "#5EC9F8",
          300: "#7DD3FC",
          200: "#BAE6FD",
          100: "#E0F2FE",
          50: "#F0F9FF",
        },
        status: {
          success: "#0F766E",
          successLight: "#F0FDFA",
          warning: "#0284C7",
          warningLight: "#F0F9FF",
          error: "#BE123C",
          errorLight: "#FFF1F2",
          info: "#0F2942",
          infoLight: "#E8F4FD",
        },
        cream: {
          50: "#F4FAFF",
          100: "#E8F4FD",
          200: "#CFE7FA",
          300: "#B3D9F7",
        },
        sage: {
          50: "#F0F9FF",
          100: "#E0F2FE",
          200: "#BAE6FD",
          300: "#7DD3FC",
        },
      },
      fontFamily: {
        serif: ["var(--font-playfair)", "Georgia", "Cambria", "serif"],
        sans: ["var(--font-inter)", "var(--font-tamil)", "system-ui", "-apple-system", "sans-serif"],
        handwriting: ["var(--font-caveat)", "cursive"],
      },
      spacing: {
        "4.5": "1.125rem",
      },
      /* Motion tokens (mirrored in globals.css :root and src/lib/motion.ts) */
      transitionDuration: {
        instant: "100ms",
        fast: "180ms",
        base: "280ms",
        slow: "450ms",
      },
      transitionTimingFunction: {
        standard: "cubic-bezier(0.2, 0, 0, 1)",
        entrance: "cubic-bezier(0.16, 1, 0.3, 1)",
        exit: "cubic-bezier(0.4, 0, 1, 1)",
      },
      boxShadow: {
        subtle: "0 2px 10px rgba(15, 41, 66, 0.05)",
        card: "0 4px 24px -4px rgba(14, 165, 233, 0.10)",
        "card-hover": "0 16px 36px -6px rgba(2, 132, 199, 0.18)",
        dropdown: "0 14px 44px -10px rgba(15, 41, 66, 0.16)",
        gold: "0 4px 20px -2px rgba(56, 189, 248, 0.28)",
        "gold-hover": "0 10px 30px -4px rgba(2, 132, 199, 0.35)",
      },
      animation: {
        "fade-in": "fadeIn 0.6s ease-out forwards",
        "slide-in-right": "slideInRight 420ms cubic-bezier(0.16, 1, 0.3, 1) both",
        shimmer: "shimmer 1.6s infinite",
        /* Token-based entrances (replace the never-installed tailwindcss-animate "animate-in" classes) */
        enter: "enter 280ms cubic-bezier(0.16, 1, 0.3, 1) both",
        "enter-scale": "enterScale 280ms cubic-bezier(0.16, 1, 0.3, 1) both",
        pop: "pop 450ms cubic-bezier(0.16, 1, 0.3, 1) both",
        shake: "shake 300ms cubic-bezier(0.2, 0, 0, 1) 1",
        "check-draw": "checkDraw 450ms cubic-bezier(0.2, 0, 0, 1) 120ms both",
        indeterminate: "indeterminate 1.6s cubic-bezier(0.2, 0, 0, 1) infinite",
      },
      keyframes: {
        slideInRight: {
          "0%": { transform: "translateX(48px)", opacity: "0" },
          "100%": { transform: "translateX(0)", opacity: "1" },
        },
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        enter: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        enterScale: {
          "0%": { opacity: "0", transform: "scale(0.96)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        pop: {
          "0%": { transform: "scale(0.6)", opacity: "0" },
          "60%": { transform: "scale(1.08)", opacity: "1" },
          "100%": { transform: "scale(1)" },
        },
        shake: {
          "0%, 100%": { transform: "translateX(0)" },
          "25%": { transform: "translateX(-6px)" },
          "75%": { transform: "translateX(6px)" },
        },
        checkDraw: {
          "0%": { strokeDashoffset: "var(--check-length, 48)" },
          "100%": { strokeDashoffset: "0" },
        },
        indeterminate: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(250%)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
