// kb-dojo/frontend/tailwind.config.js
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Extend theme if needed
    },
  },
  darkMode: "class", // Enable class-based dark mode (works well with Chakra)
  plugins: [
    require("@tailwindcss/typography"), // Add the typography plugin for prose styles
  ],
};
