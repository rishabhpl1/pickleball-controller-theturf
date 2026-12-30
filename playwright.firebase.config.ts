import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "firebase.remote.ts",
  workers: 1,
  use: { baseURL: "http://127.0.0.1:3101", browserName: "chromium" },
  webServer: {
    command: "npm run build && npm run start -- --port 3101",
    url: "http://127.0.0.1:3101",
    reuseExistingServer: false,
    env: {
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "pickleball-live-75796",
      NEXT_PUBLIC_FIREBASE_DATABASE_URL:
        "https://pickleball-live-75796-default-rtdb.asia-southeast1.firebasedatabase.app",
      NEXT_PUBLIC_FIREBASE_API_KEY: "emulator-only-key",
      NEXT_PUBLIC_FIREBASE_APP_ID: "emulator-only-app",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "pickleball-live-75796.firebaseapp.com",
      NEXT_PUBLIC_FIREBASE_USE_EMULATORS: "true",
      NEXT_PUBLIC_FIREBASE_EMULATOR_HOST: "127.0.0.1",
    },
  },
});
