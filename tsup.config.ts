import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs"],
  target: "node18",
  outDir: "dist",
  clean: true,
  minify: false,
  sourcemap: false,
  // Bundle all deps for self-contained binary (no runtime node_modules required)
  noExternal: [/.*/],
});
