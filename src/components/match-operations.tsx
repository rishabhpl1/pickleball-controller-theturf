"use client";
import Link from "next/link";
import { useState } from "react";
import { useMockMatch } from "./mock-provider";
import { useRemote } from "./remote-provider";
import { Button } from "./ui/button";
import { durationLabel, useClock } from "./scoreboard-preview";
import type { WireMatch } from "@/lib/firebase/contract";

export function MatchOperations() {
  const { match, overlay, operate } = useMockMatch();
  const remote = useRemote();
  const blocked = !!remote.id && remote.state !== "connected";
  const now = useClock() + (remote.clockOffset ?? 0);
  const [seconds, setSeconds] = useState(60);
  const remaining = now
    ? Math.max(0, Math.ceil((overlay.timeoutEndsAt - now) / 1000))
    : 0;
  return (
    <section className="panel setup-form">
      <h2>Match controls</h2>
      <label className="check-label">
        <input
          type="checkbox"
          disabled={blocked}
          checked={overlay.visible}
          onChange={(e) =>
            operate({ type: "overlay", visible: e.target.checked })
          }
        />
        Show livestream scoreboard
      </label>
      <label className="check-label">
        <input
          type="checkbox"
          disabled={blocked}
          checked={overlay.overlaySettings.swapped}
          onChange={(e) =>
            operate({ type: "swap-display", swapped: e.target.checked })
          }
        />
        Swap team display positions
      </label>
      <label className="check-label">
        <input
          type="checkbox"
          disabled={blocked}
          checked={overlay.overlaySettings.showPreviousGames}
          onChange={(e) =>
            operate({ type: "previous-games", visible: e.target.checked })
          }
        />
        Display previous game scores
      </label>
      {remote.id && (
        <label>
          Match status
          <select
            aria-label="Match status"
            disabled={blocked}
            value={remote.match?.status ?? "SCHEDULED"}
            onChange={(e) => {
              const status = e.target.value as WireMatch["status"];
              if (
                status !== "FINISHED" ||
                window.confirm("Mark the remote match finished?")
              )
                remote.send({ type: "status", status });
            }}
          >
            <option>SCHEDULED</option>
            <option>LIVE</option>
            <option>FINISHED</option>
          </select>
        </label>
      )}
      <label>
        Timeout seconds
        <input
          type="number"
          min={1}
          max={600}
          value={seconds}
          onChange={(e) => setSeconds(Number(e.target.value))}
        />
      </label>
      <div className="operation-buttons">
        <Button
          disabled={
            blocked ||
            !Number.isInteger(seconds) ||
            seconds < 1 ||
            seconds > 600
          }
          onClick={() => operate({ type: "timeout", seconds })}
        >
          Start timeout
        </Button>
        <Button
          variant="secondary"
          disabled={blocked || !remaining}
          onClick={() => operate({ type: "timeout", seconds: 0 })}
        >
          Cancel timeout
        </Button>
        <span role="timer">
          {remaining ? `${remaining}s remaining` : "No active timeout"}
        </span>
      </div>
      <p>
        {match.matchWinner
          ? `${match.teams[match.matchWinner].players.join(" & ")} won the match`
          : remote.match?.status === "FINISHED"
            ? "Match finished"
            : "Match in progress"}{" "}
        · {durationLabel(overlay.startedAt, overlay.endedAt || now)}
      </p>
      <div className="operation-buttons">
        <Button
          variant="secondary"
          disabled={blocked || (!!remote.id && !remote.scoring?.current.match)}
          onClick={() => {
            if (
              window.confirm(
                "Start a rematch with the same teams and rules? Scores, timeout and undo history will reset.",
              )
            )
              operate({ type: "rematch" });
          }}
        >
          Rematch
        </Button>
        <Button asChild variant="secondary">
          <Link href="/setup?new=1">Start new match</Link>
        </Button>
      </div>
    </section>
  );
}
