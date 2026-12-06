import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        accent: "#00ff88",
      },
      fontFamily: {
        mono: ["var(--font-geist-mono)", "monospace"],
      },
    },
  },
  plugins: [
    // A mouse or a trackpad: what opens on hover goes under this variant, and a
    // touch screen, which has no hover, gets a button instead. A variant, not a
    // raw `screens` entry: that would turn off the max-* variants (max-[359px]:).
    plugin(({ addVariant }) => {
      addVariant("hoverable", "@media (hover: hover) and (pointer: fine)");
    }),
  ],
};

export default config;
