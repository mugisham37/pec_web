import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.tsx"],
    rules: Object.fromEntries(
      [
        "alt-text", "anchor-has-content", "anchor-is-valid", "aria-activedescendant-has-tabindex", "aria-props", "aria-proptypes", "aria-role",
        "aria-unsupported-elements", "heading-has-content", "html-has-lang", "iframe-has-title", "img-redundant-alt", "interactive-supports-focus",
        "no-access-key", "no-distracting-elements", "no-redundant-roles", "role-has-required-aria-props", "role-supports-aria-props", "scope", "tabindex-no-positive",
      ].map((rule) => [`jsx-a11y/${rule}`, "error"]),
    ),
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "src/data/openapi.gen.ts",
  ]),
]);

export default eslintConfig;
