import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

const testSupabaseUrl = process.env["TEST_SUPABASE_URL"] ?? "";
const testSupabaseProjectId = process.env["TEST_SUPABASE_PROJECT_ID"] ?? "";
const testSupabaseKey = process.env["TEST_SUPABASE_PUBLISHABLE_KEY"] ?? "";
const hasTestSupabaseConfig = Boolean(testSupabaseUrl || testSupabaseProjectId || testSupabaseKey);

if (hasTestSupabaseConfig) {
  if (!testSupabaseUrl || !testSupabaseProjectId || !testSupabaseKey) {
    throw new Error(
      "Set TEST_SUPABASE_URL, TEST_SUPABASE_PROJECT_ID, and TEST_SUPABASE_PUBLISHABLE_KEY together for database-backed tests.",
    );
  }
  const hostname = new URL(testSupabaseUrl).hostname.toLowerCase();
  if (
    testSupabaseProjectId === "epixkdxopwionasomcip"
    || hostname !== `${testSupabaseProjectId}.supabase.co`
  ) {
    throw new Error("Tests must target a Supabase project whose URL ref matches TEST_SUPABASE_PROJECT_ID and is not the live project.");
  }
}

process.env["SUPABASE_URL"] = testSupabaseUrl;
process.env["SUPABASE_PUBLISHABLE_KEY"] = testSupabaseKey;
process.env["SUPABASE_SERVICE_ROLE_KEY"] = process.env["TEST_SUPABASE_SERVICE_ROLE_KEY"] ?? "";
process.env["VITE_SUPABASE_URL"] = testSupabaseUrl;
process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] = testSupabaseKey;

export default defineConfig({
  envDir: false,
  define: {
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(testSupabaseUrl),
    "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(testSupabaseKey),
  },
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
