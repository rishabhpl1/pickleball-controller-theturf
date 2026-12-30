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
  browserLocalPersistence,
  setPersistence,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { firebaseClient } from "@/lib/firebase/client";
import { MatchService, type RemoteView } from "@/lib/firebase/match-service";
import type { ScoringAction } from "@/lib/firebase/scoring";
type Session = { id: string; name: string };
interface Value extends RemoteView {
  id: string | null;
  uid: string | null;
  ready: boolean;
  error: string;
  sessions: Session[];
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  connect: (id: string) => Promise<void>;
  leave: () => Promise<void>;
  send: (a: ScoringAction) => void;
}
const Context = createContext<Value | null>(null);
const local: RemoteView = {
  state: "disconnected",
  match: null,
  message: "No session connected",
};
export function RemoteProvider({ children }: { children: ReactNode }) {
  const [uid, setUid] = useState<string | null>(null),
    [id, setId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const [view, setView] = useState<RemoteView>(local);
  const service = useRef<MatchService | null>(null);
  const epoch = useRef(0);
  function detach() {
    service.current?.close();
    service.current = null;
    setId(null);
    setView(local);
  }
  async function load(userId: string, restore = false) {
    const token = ++epoch.current;
    try {
      const result = await httpsCallable<void, Session[]>(
        firebaseClient().functions,
        "activeSessions",
      )();
      if (
        token !== epoch.current ||
        firebaseClient().auth.currentUser?.uid !== userId
      )
        return;
      setSessions(result.data);
      setError("");
      if (restore) {
        const saved = localStorage.getItem("remote-session:" + userId);
        const target =
          result.data.find((s) => s.id === saved) ||
          (!saved && result.data.length === 1 ? result.data[0] : null);
        if (target) {
          localStorage.setItem("remote-session:" + userId, target.id);
          setId(target.id);
        }
      }
    } catch (error) {
      if (token === epoch.current)
        setError(
          `Unable to load active sessions (${(error as { code?: string }).code || "unknown error"}). Check your connection and refresh.`,
        );
    }
  }
  useEffect(() => {
    let off: (() => void) | undefined;
    let disposed = false;
    const generation = epoch;
    try {
      const { auth } = firebaseClient();
      off = onAuthStateChanged(auth, (user) => {
        if (disposed) return;
        epoch.current++;
        detach();
        setSessions([]);
        setUid(user && !user.isAnonymous ? user.uid : null);
        setReady(true);
        if (user && !user.isAnonymous) void load(user.uid, true);
      });
    } catch (e) {
      setTimeout(() => {
        if (!disposed) {
          setError((e as Error).message);
          setView({ ...local, state: "error", message: "Sign-in unavailable" });
          setReady(false);
        }
      }, 0);
    }
    return () => {
      disposed = true;
      generation.current++;
      off?.();
      service.current?.close();
    };
  }, []);
  useEffect(() => {
    if (!id || !uid) return;
    const c = firebaseClient();
    let disposed = false;
    const current = new MatchService(c.database, c.auth, id, (v) => {
      if (disposed) return;
      setView(v);
    });
    service.current = current;
    return () => {
      disposed = true;
      current.close();
      if (service.current === current) service.current = null;
    };
  }, [id, uid]);
  async function login(email: string, password: string) {
    setError("");
    try {
      const { auth } = firebaseClient();
      await setPersistence(auth, browserLocalPersistence);
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(
        code === "auth/network-request-failed"
          ? "Connection lost. Please try again."
          : "Unable to sign in. Check your email and password.",
      );
    }
  }
  async function refresh() {
    if (uid) await load(uid);
  }
  async function connect(target: string) {
    if (!uid || !sessions.some((s) => s.id === target)) return;
    setError("");
    localStorage.setItem("remote-session:" + uid, target);
    setId(target);
  }
  async function leave() {
    if (uid) localStorage.setItem("remote-session:" + uid, "disconnected");
    detach();
  }
  async function logout() {
    setError("");
    try {
      await signOut(firebaseClient().auth);
    } catch {
      setError("Unable to log out. Please try again.");
    }
  }
  function send(a: ScoringAction) {
    setError("");
    void service.current
      ?.dispatch(a)
      .catch((e) => setError((e as Error).message));
  }
  return (
    <Context.Provider
      value={{
        ...view,
        id,
        uid,
        ready,
        error,
        sessions,
        login,
        logout,
        refresh,
        connect,
        leave,
        send,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useRemote() {
  const value = useContext(Context);
  if (!value) throw new Error("RemoteProvider required");
  return value;
}
