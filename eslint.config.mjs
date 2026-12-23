import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Production screens go through `src/data/api/*`; only those switch files may reach the demo data.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/data/{api,demo,seed}/**",
      "src/data/db.ts",
      "src/data/selectors/**",
      "src/data/start-page.ts",
      "src/**/*.test.ts",
      // shortcut: still read the demo store; remove each as its module is wired (B10 removes the last).
      "src/components/shell/dev-menu.tsx",
      "src/components/shell/layouts.tsx",
      "src/components/sections/shared/approvals.tsx",
    ],
    rules: {
      "no-restricted-imports": "off",
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "(data/(demo|seed)(/|$))|(data/db(\\.ts)?$)|(^(\\.\\./)+(demo|seed)/)|(^(\\.\\./)+db(\\.ts)?$)",
              message: "Import from @/data/api. Demo data must not reach production screens.",
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
