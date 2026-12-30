"use client";
import { useState } from "react";
import Link from "next/link";
import { useRemote } from "@/components/remote-provider";
import { Button } from "@/components/ui/button";
export default function ConnectPage() {
  const remote = useRemote();
  const [busy, setBusy] = useState(false);
  async function run(task: () => Promise<void>) {
    setBusy(true);
    try {
      await task();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="secondary-page">
      <h1>Connect to your livestream.</h1>
      <p className="page-intro">
        Sign in with your Android app email and password.
      </p>
      {!remote.uid ? (
        <form
          className="panel setup-form"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            void run(() =>
              remote.login(
                String(data.get("email")),
                String(data.get("password")),
              ),
            );
          }}
        >
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <Button disabled={busy || !remote.ready}>Log in</Button>
        </form>
      ) : (
        <section className="panel">
          <h2>Active sessions</h2>
          {!remote.sessions.length && (
            <p>
              No active sessions available for this account. Start a stream and
              refresh. Your account must have controller access to its match.
            </p>
          )}
          {remote.sessions.map((s) => (
            <p key={s.id}>
              {s.name} (match: {s.id}){" "}
              <Button
                disabled={busy || remote.id === s.id}
                onClick={() => void run(() => remote.connect(s.id))}
              >
                {remote.id === s.id ? "Connected" : "Connect to session"}
              </Button>
            </p>
          ))}
          <Button disabled={busy} onClick={() => void run(remote.refresh)}>
            Refresh active sessions
          </Button>
          {remote.id && (
            <Button
              disabled={busy || remote.state === "pending"}
              onClick={() => void run(remote.leave)}
            >
              Disconnect from session
            </Button>
          )}
          <Button
            disabled={busy || remote.state === "pending"}
            onClick={() => void run(remote.logout)}
          >
            Logout
          </Button>
        </section>
      )}
      <p role="status">{remote.message}</p>
      {!remote.id && (
        <p>
          Controller changes are saved only on this device until you connect to
          a session.
        </p>
      )}
      {remote.error && <p role="alert">{remote.error}</p>}
      <Link className="nav-link" href="/">
        Open controller
      </Link>
    </div>
  );
}
