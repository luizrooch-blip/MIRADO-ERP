import { defineConfig } from "@playwright/test";

// Testes dos fluxos no navegador. Precisam do banco local (npm run banco) e do app em localhost:3310.
export default defineConfig({
  testDir: "e2e",
  workers: 3,
  fullyParallel: true,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: [["list"]],
  globalTeardown: "./e2e/faxina.ts",
  outputDir: process.env.SAIDA ?? "node_modules/.cache/e2e",
  use: { baseURL: "http://localhost:3310", locale: "pt-BR", timezoneId: "America/Sao_Paulo", viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: "reduce" }, actionTimeout: 9_000, screenshot: "only-on-failure" },
});
