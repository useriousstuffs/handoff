import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "data/**",
    "coverage/**",
  ]),
  {
    // The imported design is a faithful client-side prototype: it uses
    // anchor navigation, raw <img> product tiles, and a prop-sync effect.
    // Keep the design code untouched and scope the Next-specific rules here.
    files: ["design/**/*.{ts,tsx}"],
    rules: {
      "@next/next/no-html-link-for-pages": "off",
      "@next/next/no-img-element": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
  {
    files: ["app/layout.tsx"],
    rules: {
      "@next/next/no-page-custom-font": "off",
    },
  },
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "no-console": "warn",
    },
  },
  {
    // CLI scripts print progress and JSON summaries; console output is the interface.
    files: ["scripts/**/*.{ts,mjs,js}"],
    rules: {
      "no-console": "off",
    },
  },
]);

export default eslintConfig;
