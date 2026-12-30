import { onValue, ref, type Database } from "firebase/database";
import { onAuthStateChanged, type Auth } from "firebase/auth";
import { getFunctions, httpsCallable } from "firebase/functions";
import { parseMatch, validId, type WireMatch } from "./contract";
import type { ScoringAction, ScoringRecord } from "./scoring";
export type SyncState =
  "disconnected" | "connecting" | "connected" | "pending" | "error";
export interface RemoteView {
  clockOffset?: number;
  state: SyncState;
  match: WireMatch | null;
  message: string;
  scoring?: ScoringRecord | null;
}
export class MatchService {
  private displayed: {
    match: WireMatch;
    scoring: ScoringRecord | null;
  } | null = null;
  private clockOffset = 0;
  private connected = false;
  private closed = false;
  private busy = false;
  private match: WireMatch | null = null;
  private scoring: ScoringRecord | null = null;
  private metadataLoaded = false;
  private error = "";
  private generation = 0;
  private unsub: (() => void)[] = [];
  private dataOff: (() => void)[] = [];
  constructor(
    private db: Database,
    private auth: Auth,
    private id: string,
    private receive: (v: RemoteView) => void,
  ) {
    if (!validId(id)) throw new Error("Invalid match ID");
    this.unsub.push(
      onValue(ref(db, ".info/serverTimeOffset"), (s) => {
        this.clockOffset = Number(s.val()) || 0;
        this.emit();
      }),
    );
    this.unsub.push(onAuthStateChanged(auth, () => this.attach()));
    this.unsub.push(
      onValue(ref(db, ".info/connected"), (s) => {
        this.connected = s.val() === true;
        this.attach();
      }),
    );
  }
  private attach() {
    if (this.closed) return;
    this.match = null;
    this.scoring = null;
    this.metadataLoaded = false;
    this.generation++;
    this.dataOff.forEach((stop) => stop());
    this.dataOff = [];
    this.error = this.auth.currentUser ? "" : "Sign in from the Connect page.";
    if (this.connected && this.auth.currentUser) {
      const generation = this.generation;
      const active = () => !this.closed && generation === this.generation;
      const failed = (error: Error) => {
        if (!active()) return;
        this.match = null;
        this.error = `Controller access ended or listener failed (${error.message}). Sign in again or refresh active sessions.`;
        this.emit();
      };
      this.dataOff.push(
        onValue(
          ref(this.db, `matches/${this.id}`),
          (snapshot) => {
            if (!active()) return;
            try {
              this.match = parseMatch(this.id, snapshot.val());
              this.error = "";
            } catch (e) {
              this.match = null;
              this.error = (e as Error).message;
            }
            this.emit();
          },
          failed,
        ),
      );
      this.dataOff.push(
        onValue(
          ref(this.db, `scoring/${this.id}`),
          (snapshot) => {
            if (!active()) return;
            try {
              this.scoring = snapshot.exists()
                ? JSON.parse(snapshot.val().data)
                : null;
              this.metadataLoaded = true;
            } catch {
              this.error = "Invalid scoring history";
            }
            this.emit();
          },
          failed,
        ),
      );
    }
    this.emit();
  }
  private synchronized() {
    return (
      !!this.match &&
      this.metadataLoaded &&
      (!this.scoring || this.scoring.revision === this.match.revision)
    );
  }
  private emit() {
    const ready = this.synchronized();
    if (ready && this.match)
      this.displayed = { match: this.match, scoring: this.scoring };
    if (this.error) this.displayed = null;
    if (!this.closed)
      this.receive({
        clockOffset: this.clockOffset,
        match: this.displayed?.match ?? null,
        scoring: this.displayed?.scoring ?? null,
        state: this.error
          ? "error"
          : !this.connected
            ? "disconnected"
            : this.busy
              ? "pending"
              : ready
                ? "connected"
                : "connecting",
        message:
          this.error ||
          (!this.connected
            ? "Disconnected — remote scoring disabled"
            : this.busy
              ? "Waiting for server acknowledgement"
              : ready
                ? "Synchronized with Firebase"
                : "Loading synchronized score and history"),
      });
  }
  async dispatch(action: ScoringAction, expectedRevision?: number) {
    if (
      this.closed ||
      !this.connected ||
      !this.synchronized() ||
      !this.match ||
      this.busy ||
      this.error ||
      !this.auth.currentUser
    )
      throw new Error("Remote scoring is unavailable");
    const revision = expectedRevision ?? this.match.revision;
    this.busy = true;
    this.emit();
    try {
      await httpsCallable(
        getFunctions(this.db.app, "asia-southeast1"),
        "scoring",
      )({ matchId: this.id, revision, id: crypto.randomUUID(), action });
    } finally {
      this.busy = false;
      this.emit();
    }
  }
  close() {
    this.closed = true;
    this.generation++;
    this.dataOff.forEach((stop) => stop());
    this.unsub.forEach((stop) => stop());
  }
}
