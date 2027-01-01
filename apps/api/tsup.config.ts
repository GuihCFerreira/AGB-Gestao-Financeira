import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/server.ts"],
  format: "esm",
  target: "node22",
  clean: true,
  sourcemap: true,
  // O pacote compartilhado é TypeScript puro, então entra no bundle.
  noExternal: ["@agb-finance/shared"],
});
