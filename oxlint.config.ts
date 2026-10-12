import { defineConfig } from "@standard-config/oxlint";

export default defineConfig({
  rules: {
    "eslint/no-bitwise": "off",
    "oxc/bad-bitwise-operator": "off",
    "unicorn/prefer-math-trunc": "off",
    "unicorn/no-array-reduce": "off",
  },
});
