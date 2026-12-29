import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*.{ts,json,jsonc,md}": "vp check --fix",
  },
  fmt: {
    ignorePatterns: [
      // The Backlog.md CLI writes these files in its own style.
      "backlog/**",
      "bun.lock",
    ],
  },
  lint: {
    plugins: ["typescript", "unicorn", "oxc", "import", "promise"],
    jsPlugins: [
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      { name: "anti-slop", specifier: "@aranlucas/oxlint-plugin-anti-slop" },
    ],
    categories: { correctness: "error", suspicious: "warn", pedantic: "off" },
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      "anti-slop/no-array-filter-map": "warn",
      "anti-slop/no-chained-type-assertions": "warn",
      "anti-slop/no-module-mocking": "warn",
      "anti-slop/no-object-parameters": "warn",
      "anti-slop/no-unknown-parameters": "warn",
      "anti-slop/no-unknown-returns": "warn",
      "anti-slop/no-unsafe-dictionary-type": "warn",
      "anti-slop/no-widen-then-assert": "warn",
    },
    options: { typeAware: true, typeCheck: true, denyWarnings: true },
  },
});
