import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Teto de workers: sem ele cada pacote abre um worker por núcleo e a soma esgota a memória.
    maxWorkers: Number(process.env.VITEST_MAX_WORKERS ?? 2),
    environment: "jsdom",
    include: ["src/**/*.spec.ts", "src/**/*.spec.tsx"],
    setupFiles: ["./vitest-setup.ts"],
  },
});
