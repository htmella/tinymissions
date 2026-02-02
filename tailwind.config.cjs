/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        cream: "#FFF6F2",
        blush: "#F7D7E1",
        peach: "#FFD2C2",
        rose: "#F28BA8",
        sage: "#BFD9C6",
        ink: "#2E2A2B",
        clay: "#C9B2A6",
      },
      fontFamily: {
        display: ["Fraunces", "serif"],
        body: ["Lexend", "sans-serif"],
      },
      boxShadow: {
        soft: "0 12px 30px rgba(46, 42, 43, 0.08)",
        mini: "0 6px 14px rgba(46, 42, 43, 0.06)",
      },
    },
  },
  plugins: [],
};
