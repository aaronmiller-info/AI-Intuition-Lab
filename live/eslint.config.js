import convex from "@convex-dev/eslint-plugin";
import parser from "@typescript-eslint/parser";

export default [
  { ignores: ["convex/_generated/**"] },
  { files: ["convex/**/*.ts"], languageOptions: { parser } },
  ...convex.configs.recommended,
];
