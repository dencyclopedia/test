import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { include: ["tests/spike/*.spike.ts"], environment: "node" },
});
