import { test, expect } from "@playwright/test";
import { firebaseClient } from "../src/lib/firebase/client";

const originalEnv = { ...process.env };

test.beforeEach(() => {
  delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  delete process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;
  delete process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATORS = "false";
});

test.afterEach(() => {
  process.env = { ...originalEnv };
});

test("missing Firebase configuration identifies variables and deployment recovery", () => {
  expect(firebaseClient).toThrow(/NEXT_PUBLIC_FIREBASE_PROJECT_ID/);
  expect(firebaseClient).toThrow(/NEXT_PUBLIC_FIREBASE_DATABASE_URL/);
  expect(firebaseClient).toThrow(/NEXT_PUBLIC_FIREBASE_API_KEY/);
  expect(firebaseClient).toThrow(/Vercel.*redeploy/);
});

test("partial configuration only reports missing variables", () => {
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "example-project";
  process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL =
    "https://example.firebaseio.com";
  expect(firebaseClient).toThrow(/missing: NEXT_PUBLIC_FIREBASE_API_KEY\./);
});

test("production rejects the local emulator API key", () => {
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "example-project";
  process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL =
    "https://example.firebaseio.com";
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "emulator-only-key";
  expect(firebaseClient).toThrow(/emulator placeholder API key/);
});
