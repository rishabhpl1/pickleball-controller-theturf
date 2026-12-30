import { getApp, getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectDatabaseEmulator, getDatabase } from "firebase/database";
import { connectFunctionsEmulator, getFunctions } from "firebase/functions";
let client: ReturnType<typeof initialize> | undefined;
function initialize() {
  const emulator = process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATORS === "true";
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const databaseURL = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  // Keep direct process.env references: Next.js replaces these at build time.
  const missing = [
    !projectId && "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
    !databaseURL && "NEXT_PUBLIC_FIREBASE_DATABASE_URL",
    !apiKey && "NEXT_PUBLIC_FIREBASE_API_KEY",
  ].filter(Boolean);
  if (missing.length) {
    throw new Error(
      `Firebase configuration is missing: ${missing.join(", ")}. Set these in Vercel Project Settings → Environment Variables for this deployment environment, then redeploy. For local development, set them in .env.local and restart the server.`,
    );
  }
  if (!emulator && apiKey === "emulator-only-key") {
    throw new Error(
      "Firebase is using an emulator placeholder API key. Set the Firebase Web app configuration in Vercel Environment Variables, set NEXT_PUBLIC_FIREBASE_USE_EMULATORS=false, and redeploy.",
    );
  }
  const app = getApps().length
    ? getApp()
    : initializeApp({
        projectId,
        databaseURL,
        apiKey,
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
      });
  const auth = getAuth(app);
  const database = getDatabase(app);
  const functions = getFunctions(app, "asia-southeast1");
  if (emulator) {
    const host = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_HOST || "127.0.0.1";
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectDatabaseEmulator(database, host, 9000);
    connectFunctionsEmulator(functions, host, 5001);
  }
  return { auth, database, functions, emulator };
}
export function firebaseClient() {
  return (client ??= initialize());
}
