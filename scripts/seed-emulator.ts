import { readFile } from "node:fs/promises";
import { admin } from "./emulator-utils";
const response = await fetch(
  "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake",
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "controller@example.test",
      password: "EmulatorOnly123!",
      returnSecureToken: true,
    }),
  },
);
let user = await response.json();
if (!user.localId) {
  const r = await fetch(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "controller@example.test",
        password: "EmulatorOnly123!",
        returnSecureToken: true,
      }),
    },
  );
  user = await r.json();
}
if (!user.localId) throw new Error("Cannot create emulator account");
const fixture = JSON.parse(
  await readFile(
    new URL("../firebase/android-example.json", import.meta.url),
    "utf8",
  ),
).matches["match-101"];
fixture.updatedAt = Date.now();
fixture.revision = 1;
await admin("matches/match-101", fixture);
await admin("scoring/match-101", null);
await admin("matchAccess/match-101", { editors: { [user.localId]: true } });
console.log("Emulator only: controller@example.test / EmulatorOnly123!");
