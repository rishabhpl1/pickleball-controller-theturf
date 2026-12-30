"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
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
        {remote.uid
          ? "Choose a session to control your livestream scoreboard."
          : "Sign in with your Android app email and password."}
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
          <PasswordField />
          <Button disabled={busy || !remote.ready}>Log in</Button>
        </form>
      ) : (
        <section className="panel connection-panel">
          <h2>Active sessions</h2>
          {!remote.sessions.length && (
            <p>
              No active sessions available for this account. Start a stream and
              refresh. Your account must have controller access to its match.
            </p>
          )}
          {remote.sessions.map((s) => (
            <div className="connection-session" key={s.id}>
              <div className="connection-session-details">
                <strong>{s.name}</strong>
                <span>Match: {s.id}</span>
              </div>
              {remote.id === s.id ? (
                <span
                  className="connection-badge"
                  data-connected={remote.state === "connected"}
                >
                  {remote.state === "connected"
                    ? "Connected"
                    : remote.state === "pending"
                      ? "Updating…"
                      : remote.state === "connecting"
                        ? "Connecting…"
                        : remote.state === "error"
                          ? "Connection error"
                          : "Disconnected"}
                </span>
              ) : (
                <Button
                  disabled={busy || remote.state === "pending"}
                  onClick={() => void run(() => remote.connect(s.id))}
                >
                  Connect to session
                </Button>
              )}
            </div>
          ))}
          <div className="connection-actions">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void run(remote.refresh)}
            >
              Refresh active sessions
            </Button>
            {remote.id && (
              <Button
                variant="secondary"
                disabled={busy || remote.state === "pending"}
                onClick={() => void run(remote.leave)}
              >
                Disconnect from session
              </Button>
            )}
            <Button
              variant="ghost"
              disabled={busy || remote.state === "pending"}
              onClick={() => void run(remote.logout)}
            >
              Logout
            </Button>
          </div>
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

function PasswordField() {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <label>
        Password
        <input
          name="password"
          type={visible ? "text" : "password"}
          autoComplete="current-password"
          spellCheck={false}
          style={{ paddingRight: 48 }}
          required
        />
      </label>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute right-0 bottom-0"
        aria-label={visible ? "Hide password" : "Show password"}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setVisible((value) => !value)}
      >
        <Icon aria-hidden="true" />
      </Button>
    </div>
  );
}
