// Shared flat ESLint config for the KuraCode monorepo.
// Covers both the extension (TS, browser globals) and the web app (TS/TSX).
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/.output/**",
      "**/.e2e/**",
      "**/node_modules/**",
      "**/.cache/**",
      "**/.astro/**",
      "**/*.map",
      "**/.agents/**",
      "**/.private*",
      "packages/api/api/**",
      "packages/home/public/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/no-explicit-any": "off",
      "no-console": ["warn", { allow: ["warn", "error", "info"] }],
    },
  },
  {
    files: ["**/*.test.ts"],
    languageOptions: {
      globals: { ...globals.vitest },
    },
  },
  {
    // Build plumbing and e2e tooling run under Node.
    files: ["**/build.mjs", "**/scripts/**/*.{ts,mjs}", "**/e2e/**/*.{mjs,ts}", "**/astro.config.mjs", "packages/test-fixtures/*.mjs"],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      "no-empty-pattern": "off",
    },
  },
  {
    files: ["packages/web/src/sw.js", "packages/web/old-address/sw.js"],
    languageOptions: { globals: { ...globals.serviceworker, __FILES__: "readonly" } },
  },
  {
    // Saved real-page fixtures are browser scripts served to the e2e harness.
    files: ["packages/test-fixtures/**/*.js"],
    languageOptions: {
      globals: globals.browser,
    },
  },
);
