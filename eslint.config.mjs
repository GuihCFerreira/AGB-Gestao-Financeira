import js from "@eslint/js";
import tseslint from "typescript-eslint";

// Usado por apps/api e packages/shared. O apps/web tem a própria configuração do Next.
export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "apps/web/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
);
