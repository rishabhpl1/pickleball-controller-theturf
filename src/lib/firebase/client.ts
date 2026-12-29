import { getApp, getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase } from 'firebase/database';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';
let client: ReturnType<typeof initialize> | undefined;
function initialize() {
  const emulator = process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATORS === 'true';
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const databaseURL = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!projectId || !databaseURL || !apiKey) throw new Error('Configure Firebase in .env.local first. See FIREBASE_CONTRACT.md.');
  const app = getApps().length ? getApp() : initializeApp({ projectId, databaseURL, apiKey, authDomain:process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, appId:process.env.NEXT_PUBLIC_FIREBASE_APP_ID });
  const auth = getAuth(app); const database = getDatabase(app);
  const functions = getFunctions(app, 'us-central1');
  if (emulator) {
    const host = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_HOST || '127.0.0.1';
    connectAuthEmulator(auth, `http://${host}:9099`, {disableWarnings:true});
    connectDatabaseEmulator(database, host, 9000);
    connectFunctionsEmulator(functions, host, 5001);
  }
  return { auth, database, functions, emulator };
}
export function firebaseClient() { return client ??= initialize(); }
