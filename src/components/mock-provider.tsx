"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  applyAction,
  createMockMatch,
  restoreSession,
  type Action,
  type Configuration,
  type Session,
  type TeamId,
} from "@/lib/mock-match";
import { useRemote } from "./remote-provider";
import {
  createOverlay,
  updateOverlay,
  renameMatch,
  type OverlayAction,
  type OverlayState,
} from "@/lib/overlay";
import { validAction } from "@/lib/firebase/scoring";
import { toLocal } from "@/lib/firebase/contract";
const KEY = "pickleball-local-v2";
interface Value {
  overlay: OverlayState;
  operate: (
    action: OverlayAction | { type: "overlay"; visible: boolean },
  ) => void;
  match: Session["match"];
  changeScore: (team: TeamId, delta: 1 | -1) => void;
  act: (action: Action | { type: "undo" }) => void;
  configure: (c: Configuration, restart?: boolean) => void;
  canUndo: boolean;
  actions: { type: string }[];
  vibration: boolean;
  setVibration: (v: boolean) => void;
  lastAction: string;
}
const Context = createContext<Value | null>(null);
export function MockProvider({ children }: { children: ReactNode }) {
  const remote = useRemote();
  const [session, setSession] = useState<Session>({
    match: createMockMatch(),
    history: [],
  });
  const [ready, setReady] = useState(false);
  const [vibration, setVibration] = useState(false);
  const [lastAction, setLastAction] = useState("Saved on this device.");
  const lastTap = useRef(-Infinity);
  useEffect(() => {
    // Restore browser storage after hydration; never read it during server rendering.
    try {
      const raw = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setSession(restoreSession(raw));
      else
        setSession({
          match: createMockMatch(),
          history: [],
          overlay: createOverlay(Date.now()),
        });
    } catch {
      setLastAction(
        "Saved match could not be loaded. A new local match is ready.",
      );
    }
    setReady(true);
  }, []);
  function save(next: Session) {
    setSession(next);
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: 2, session: next }));
      setLastAction("Saved on this device.");
    } catch {
      setLastAction("Storage unavailable or full. Changes are in memory only.");
    }
  }
  function act(action: Action | { type: "undo" }) {
    if (!ready || performance.now() - lastTap.current < 300) return;
    lastTap.current = performance.now();
    if (remote.id) {
      remote.send(action);
      if (vibration && remote.state === "connected" && "vibrate" in navigator)
        navigator.vibrate(25);
      return;
    }
    const next = applyAction(session, action);
    const overlay = { ...(session.overlay ?? createOverlay(Date.now())) };
    overlay.endedAt = next.match.matchWinner
      ? overlay.endedAt || Date.now()
      : 0;
    save({ ...next, overlay });
    if (vibration && "vibrate" in navigator) navigator.vibrate(25);
  }
  function operate(
    action: OverlayAction | { type: "overlay"; visible: boolean },
  ) {
    if (!validAction(action)) {
      setLastAction("Invalid scoreboard settings.");
      return;
    }
    if (remote.id) {
      remote.send(action);
      return;
    }
    try {
      let next = {
        ...session,
        overlay: updateOverlay(
          session.overlay ?? createOverlay(Date.now()),
          action,
          Date.now(),
        ),
      };
      if (action.type === "names") {
        next = {
          ...next,
          match: renameMatch(session.match, action),
          history: session.history.map((m) => renameMatch(m, action)),
        };
      }
      if (action.type === "new-match" || action.type === "rematch")
        next = {
          ...next,
          match: createMockMatch(
            action.type === "new-match" ? action.config : session.match,
          ),
          history: [],
          actions: [],
        };
      save(next);
    } catch (e) {
      setLastAction((e as Error).message);
    }
  }
  if (!ready || (!remote.ready && !remote.error))
    return (
      <p role="status" style={{ padding: 32 }}>
        Loading local match…
      </p>
    );
  return (
    <Context.Provider
      value={{
        overlay: remote.id
          ? (remote.scoring?.current.overlay ?? {
              ...createOverlay(),
              visible: remote.match?.scoreboardVisible ?? true,
            })
          : (session.overlay ?? createOverlay()),
        operate,
        match:
          remote.id && remote.match
            ? (remote.scoring?.current.match ?? toLocal(remote.match))
            : session.match,
        act,
        canUndo: remote.id
          ? remote.state === "connected" && !!remote.scoring?.history.length
          : session.history.length > 0,
        actions: remote.id
          ? (remote.scoring?.actions ?? []).map((e) => e.action)
          : (session.actions ?? []).map((e) => e.action),
        configure: (c, restart) => {
          if (remote.id)
            remote.send({
              type: restart ? "new-match" : "configure",
              config: c,
            });
          else
            save({
              match: createMockMatch(c),
              history: [],
              overlay: {
                ...(session.overlay ?? createOverlay()),
                startedAt: Date.now(),
                endedAt: 0,
                timeoutEndsAt: 0,
              },
            });
        },
        changeScore: (team, delta) => act({ type: "score", team, delta }),
        vibration,
        setVibration,
        lastAction: remote.id
          ? remote.error || remote.message
          : `Local only — connect to a session to update the stream. ${lastAction}`,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useMockMatch() {
  const value = useContext(Context);
  if (!value) throw new Error("Provider required");
  return value;
}
