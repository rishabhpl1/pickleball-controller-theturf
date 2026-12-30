"use client";
import { ServeIndicators } from "@/components/scoreboard-preview";
import { useRemote } from "@/components/remote-provider";
import Link from "next/link";
import {
  ArrowDownUp,
  Check,
  Minus,
  Plus,
  Settings2,
  Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMockMatch } from "@/components/mock-provider";
import { pointStatus, serveSpheres, type TeamId } from "@/lib/mock-match";

export default function ControllerPage() {
  const remote = useRemote();
  const blocked = !!remote.id && remote.state !== "connected";
  const { match, changeScore, lastAction, act, overlay, operate } =
    useMockMatch();
  const rulesReady = !remote.id || !!remote.scoring?.current.match;
  const finished = !!match.gameWinner || remote.match?.status === "FINISHED";
  const swapped = overlay.overlaySettings.swapped;
  const order: TeamId[] = swapped ? ["b", "a"] : ["a", "b"];
  const receiving = match.servingTeam === "a" ? "b" : "a";
  if (remote.id && !remote.match)
    return (
      <section className="panel">
        <h1>Remote match</h1>
        <p role="status">{remote.error || remote.message}</p>
        <Link className="nav-link" href="/connect">
          Connection settings
        </Link>
      </section>
    );
  return (
    <div className="controller-page">
      <section className="page-heading">
        <div>
          <div className="eyebrow">COURTSIDE CONTROL</div>
          <h1>Let’s play.</h1>
          <p>Your match. Every point, in your hands.</p>
        </div>
        <Button asChild variant="secondary" className="details-link">
          <Link href="/setup">
            <Settings2 /> Match details
          </Link>
        </Button>
      </section>
      {!rulesReady && (
        <p className="notice">
          Game completion is off until scoring rules are saved for this match.{" "}
          <Link href="/setup">Set up game completion</Link>
        </p>
      )}
      <section className="match-banner" aria-label="Match details">
        <div className="tournament-icon">
          <Trophy size={20} />
        </div>
        <div>
          <h2>{match.tournament}</h2>
          <p>{match.stage}</p>
        </div>
        <span className="mock-badge">
          <span className="status-dot" />{" "}
          {remote.id ? "REMOTE MATCH" : "LOCAL MATCH"}
        </span>
      </section>
      <section className="scoreboard" aria-label="Live score controller">
        <div className="scoreboard-top">
          <span>
            <span className="status-dot" />{" "}
            {remote.id ? remote.state.toUpperCase() : "LOCAL SESSION"}
          </span>
          <span className="game-counter">
            GAME <b>{match.gameNumber}</b>
            {!remote.id && <> OF {match.bestOf}</>}
          </span>
          <span className="manual-tag">Manual scoring</span>
        </div>
        <div className="score-call">
          <div>
            <span>SCORE</span>
          </div>
          <strong>
            {match.teams[match.servingTeam].score} <span>–</span>{" "}
            {match.teams[receiving].score}{" "}
            {match.format === "doubles" && match.scoring === "side-out" && (
              <>
                <span>–</span> {match.serverNumber}
              </>
            )}
          </strong>
          <span className="server-caption">
            Team {match.servingTeam.toUpperCase()} · Server {match.serverNumber}
          </span>
        </div>
        {match.matchWinner && <MatchResult />}
        <div className="teams-grid">
          {order.map((id) => {
            const team = match.teams[id];
            const serving = match.servingTeam === id;
            return (
              <article
                className={`team-card team-${id}`}
                key={id}
                aria-label={`Team ${id.toUpperCase()}`}
              >
                <button
                  type="button"
                  className="team-serve-target"
                  aria-label={`Select ${team.players.join(" & ")} serve`}
                  disabled={blocked || finished}
                  onClick={() =>
                    act({
                      type: "serve",
                      team: id,
                      server:
                        serving &&
                        match.serverNumber === 1 &&
                        match.format === "doubles" &&
                        match.scoring === "side-out"
                          ? 2
                          : 1,
                    })
                  }
                />
                <div className="team-kicker">
                  <span>TEAM {id.toUpperCase()}</span>
                </div>
                <h2 className="players">{team.players.join(" & ")}</h2>
                <div
                  className="score"
                  aria-live="polite"
                  aria-atomic="true"
                  aria-label={`${team.players.join(" & ")} score ${team.score}`}
                >
                  {team.score.toString().padStart(2, "0")}
                </div>
                <div className="games-won">
                  {Array.from(
                    {
                      length: remote.id
                        ? team.gamesWon
                        : Math.ceil(match.bestOf / 2),
                    },
                    (_, i) => (
                      <span className={i < team.gamesWon ? "won" : ""} key={i}>
                        <Check size={10} />
                      </span>
                    ),
                  )}
                  <span>
                    {team.gamesWon} game{team.gamesWon !== 1 ? "s" : ""} won
                  </span>
                </div>
                <div
                  className="server-spheres"
                  aria-label={`Team ${id.toUpperCase()} serve indicators`}
                >
                  <span className="serve-box-label">Serve</span>
                  <ServeIndicators
                    pickleball
                    settings={overlay.overlaySettings.serveIndicator}
                    count={finished ? 0 : serveSpheres(match, id)}
                  />
                </div>
                {rulesReady && pointStatus(match, id) && (
                  <p role="status">
                    {pointStatus(match, id) === "match"
                      ? "Match point"
                      : "Game point"}
                  </p>
                )}
                <div className="score-actions" aria-label="Manual scoring">
                  <Button
                    variant="secondary"
                    className="subtract"
                    aria-label={`Subtract one point from ${team.players.join(" & ")}`}
                    disabled={
                      blocked ||
                      team.score === 0 ||
                      !!match.gameWinner ||
                      remote.match?.status === "FINISHED"
                    }
                    onClick={() => changeScore(id, -1)}
                  >
                    <Minus />
                  </Button>
                  <Button
                    disabled={
                      blocked ||
                      !!match.gameWinner ||
                      remote.match?.status === "FINISHED"
                    }
                    className="add-point"
                    aria-label={`Add one point to ${team.players.join(" & ")}`}
                    onClick={() => changeScore(id, 1)}
                  >
                    <Plus />
                    <span>Add point</span>
                  </Button>
                </div>
              </article>
            );
          })}
        </div>

        {match.gameWinner && (
          <Completion key={`${match.gameNumber}-${match.gameWinner}`} />
        )}
        {!match.gameWinner && remote.match?.status === "FINISHED" && (
          <CompletedMatchActions />
        )}
        <div className="controller-tools">
          <Button
            variant="ghost"
            disabled={blocked}
            onClick={() => operate({ type: "swap-display", swapped: !swapped })}
          >
            <ArrowDownUp /> Swap sides
          </Button>
          <span className="tool-divider" />
          <span>
            {!rulesReady
              ? "Configure scoring rules in Match details"
              : `First to ${match.pointsToWin} · Win by ${match.winBy}`}
          </span>
          <Link href="/settings" aria-label="Controller settings">
            <Settings2 size={18} />
          </Link>
        </div>
      </section>
      <div className="local-status" role="status">
        <span className="status-dot" />
        {lastAction}
      </div>
      {!rulesReady && (
        <p className="notice">
          Manual scoring is available. Apply rules in Match details to enable
          game and match completion. Existing scores can be kept during game 1.
        </p>
      )}
      <p className="phase-note">
        PHASE 06{" "}
        <span>
          Automatic scoring · Manual corrections · Synchronized history
        </span>
      </p>
    </div>
  );
}

function Completion() {
  const { match, act, canUndo } = useMockMatch();
  const remote = useRemote();
  const blocked = !!remote.id && remote.state !== "connected";
  return (
    <div className="completion-banner">
      <Button
        variant="secondary"
        disabled={blocked || !canUndo}
        onClick={() => act({ type: "undo" })}
      >
        Undo winning point
      </Button>
      {match.matchWinner ? (
        <CompletedMatchActions />
      ) : (
        <Button disabled={blocked} onClick={() => act({ type: "next-game" })}>
          Start Next Game
        </Button>
      )}
    </div>
  );
}

function MatchResult() {
  const { match } = useMockMatch();
  const winner = match.matchWinner!;
  return (
    <div className="completed-results match-result" role="status">
      <strong>{match.teams[winner].players.join(" & ")} won the match</strong>{" "}
      <span>
        {match.completed
          .map((game) => `${game[winner]}-${game[winner === "a" ? "b" : "a"]}`)
          .join(", ")}
        .
      </span>
    </div>
  );
}

function CompletedMatchActions() {
  const { operate } = useMockMatch();
  const remote = useRemote();
  const blocked = !!remote.id && remote.state !== "connected";
  return (
    <div className="operation-buttons completed-match-actions">
      <Button asChild className="new-match-button">
        <Link href="/setup?new=1">New match</Link>
      </Button>
      <Button
        variant="secondary"
        disabled={blocked || (!!remote.id && !remote.scoring?.current.match)}
        onClick={() => operate({ type: "rematch" })}
      >
        Restart with same team
      </Button>
    </div>
  );
}
