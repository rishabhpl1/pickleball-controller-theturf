export const project = "pickleball-live-75796";
export const namespace = project + "-default-rtdb";
export async function admin(path: string, value: unknown) {
  const r = await fetch(`http://127.0.0.1:9000/${path}.json?ns=${namespace}`, {
    method: "PUT",
    headers: { Authorization: "Bearer owner" },
    body: JSON.stringify(value),
  });
  if (!r.ok) throw new Error(await r.text());
}
export async function account() {
  const r = await fetch(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ returnSecureToken: true }),
    },
  );
  const user = await r.json();
  if (!user.localId) throw new Error(JSON.stringify(user));
  return { uid: user.localId as string, token: user.idToken as string };
}
export async function callable(
  token: string | undefined,
  data: Record<string, unknown>,
  name = "pairing",
) {
  const r = await fetch(
    `http://127.0.0.1:5001/${project}/asia-southeast1/${name}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ data }),
    },
  );
  return r.json();
}
export async function access(path: string, token?: string, value?: unknown) {
  return fetch(
    `http://127.0.0.1:9000/${path}.json?ns=${namespace}${token ? `&auth=${encodeURIComponent(token)}` : ""}`,
    {
      method: value === undefined ? "GET" : "PUT",
      ...(value === undefined ? {} : { body: JSON.stringify(value) }),
    },
  );
}
