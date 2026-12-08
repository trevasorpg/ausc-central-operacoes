import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}"],
  theme: { extend: { colors: { ausc: { black: "#101112", panel: "#1b1d1f", paper: "#d9c99f", red: "#a52b2b" } } } },
  plugins: []
};
export default config;
