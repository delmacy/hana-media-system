import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    include: ["component-tests/**/*.test.tsx"],
    setupFiles: ["./component-tests/setup.ts"],
    clearMocks: true,
    restoreMocks: true,
  },
});
