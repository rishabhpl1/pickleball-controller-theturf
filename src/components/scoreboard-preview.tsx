"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { MockMatch, TeamId } from "@/lib/mock-match";
import type { OverlayState, ServeIndicator } from "@/lib/overlay";

export function useClock() {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, []);
  return now;
}
export function durationLabel(start: number, end: number) {
  if (!start || !end) return "Duration unavailable";
  const seconds = Math.max(0, Math.floor((end - start) / 1000));
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}
export function ServeIndicators({
  settings: s,
  count,
  pickleball = false,
}: {
  settings: ServeIndicator;
  count: number;
  pickleball?: boolean;
}) {
  const style: CSSProperties = {
    width: pickleball
      ? Math.max(1, count) * s.size + Math.max(0, count - 1) * s.spacing
      : 2 * s.size + s.spacing,
    height: s.size,
    gap: s.spacing,
  };
  return (
    <span
      className="serve-indicators"
      style={style}
      aria-label={`${s.enabled ? count : 0} serve indicators`}
    >
      {(pickleball
        ? Array.from({ length: Math.max(1, count) }, (_, i) => i)
        : [0, 1]
      ).map((i) => (
        <span
          key={i}
          data-testid="indicator-slot"
          aria-label={s.enabled && i < count ? "Serve sphere" : undefined}
          style={{
            width: s.size,
            height: s.size,
            visibility: s.enabled && i < count ? "visible" : "hidden",
          }}
        >
          {s.enabled &&
            i < count &&
            (pickleball ? (
              <svg
                viewBox="0 0 32 32"
                width={s.size}
                height={s.size}
                aria-hidden="true"
                style={{
                  display: "block",
                  color: s.color,
                  opacity: s.opacity / 100,
                }}
              >
                <circle cx="16" cy="16" r="15" fill="currentColor" />
                <g fill="#182126">
                  <ellipse cx="16" cy="7" rx="2.5" ry="2" />
                  <ellipse
                    cx="8"
                    cy="12"
                    rx="2"
                    ry="2.5"
                    transform="rotate(-30 8 12)"
                  />
                  <ellipse
                    cx="24"
                    cy="12"
                    rx="2"
                    ry="2.5"
                    transform="rotate(30 24 12)"
                  />
                  <circle cx="16" cy="17" r="2.7" />
                  <ellipse
                    cx="10"
                    cy="24"
                    rx="2"
                    ry="2.5"
                    transform="rotate(35 10 24)"
                  />
                  <ellipse
                    cx="23"
                    cy="24"
                    rx="2"
                    ry="2.5"
                    transform="rotate(-35 23 24)"
                  />
                </g>
              </svg>
            ) : (
              <span
                className={`serve-marker marker-${s.style} animation-${s.animation}`}
                style={
                  {
                    width: s.size,
                    height: s.size,
                    opacity: s.opacity / 100,
                    "--indicator-color": s.color,
                    border: s.border
                      ? `${s.borderThickness}px solid ${s.borderColor}`
                      : "none",
                    boxShadow: s.glow
                      ? `0 0 ${s.size / 2}px ${s.color}`
                      : "none",
                  } as CSSProperties
                }
              />
            ))}
        </span>
      ))}
    </span>
  );
}
export function ScoreboardPreview({
  match,
  overlay,
  finished = false,
  clockOffset = 0,
}: {
  match: MockMatch;
  overlay: OverlayState;
  finished?: boolean;
  clockOffset?: number;
}) {
  const now = useClock() + clockOffset;
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setScale(Math.min(1, entry.contentRect.width / 640)),
    );
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const s = overlay.overlaySettings.serveIndicator;
  const order: TeamId[] = overlay.overlaySettings.swapped
    ? ["b", "a"]
    : ["a", "b"];
  const remaining = now
    ? Math.max(0, Math.ceil((overlay.timeoutEndsAt - now) / 1000))
    : 0;
  return (
    <div className="preview-frame" ref={box} aria-label="Livestream preview">
      <div style={{ height: 300 * scale }}>
        <div
          className="broadcast-canvas"
          style={{ transform: `scale(${scale})` }}
        >
          {overlay.visible ? (
            <div
              className="broadcast-scoreboard"
              data-testid="broadcast-scoreboard"
            >
              <div className="broadcast-heading">
                {match.tournament} · Game {match.gameNumber}
              </div>
              {order.map((id) => {
                const team = match.teams[id];
                const count =
                  finished || match.gameWinner || match.servingTeam !== id
                    ? 0
                    : match.format === "singles"
                      ? 1
                      : match.serverNumber;
                return (
                  <div className="broadcast-row" key={id} data-team={id}>
                    <div className="broadcast-name" style={{ gap: s.spacing }}>
                      {s.position === "before" && (
                        <ServeIndicators settings={s} count={count} />
                      )}
                      <div className="broadcast-identity">
                        <strong>{team.players.join(" & ")}</strong>
                      </div>
                      {s.position === "after" && (
                        <ServeIndicators settings={s} count={count} />
                      )}
                    </div>
                    {overlay.overlaySettings.showPreviousGames && (
                      <span
                        className="broadcast-history"
                        aria-label={`${team.players.join(" & ")} previous game scores`}
                      >
                        {match.completed
                          .filter(
                            (g) =>
                              g.number < match.gameNumber || !!match.gameWinner,
                          )
                          .map((g) => (
                            <span key={g.number}>{g[id]}</span>
                          ))}
                      </span>
                    )}
                    <b className="broadcast-score">{team.score}</b>
                  </div>
                );
              })}
              {remaining > 0 && (
                <div role="timer" className="broadcast-footer">
                  Timeout · {Math.floor(remaining / 60)}:
                  {String(remaining % 60).padStart(2, "0")}
                </div>
              )}
              {(match.matchWinner || finished) && (
                <div className="broadcast-footer">
                  {match.matchWinner
                    ? `${match.teams[match.matchWinner].players.join(" & ")} wins`
                    : "Match finished"}{" "}
                  · {durationLabel(overlay.startedAt, overlay.endedAt)}
                </div>
              )}
            </div>
          ) : (
            <p className="preview-hidden">Scoreboard hidden</p>
          )}
        </div>
      </div>
    </div>
  );
}
