import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["json-schema/**", "node_modules/**"]),
  ...tseslint.configs.recommended,
]);
