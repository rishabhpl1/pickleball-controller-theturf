"use client";
import { useState } from "react";
import { useMockMatch } from "@/components/mock-provider";
import { useRemote } from "@/components/remote-provider";
import { Button } from "@/components/ui/button";
import { ScoreboardPreview } from "@/components/scoreboard-preview";
import { MatchOperations } from "@/components/match-operations";
import {
  defaultIndicator,
  validIndicator,
  type ServeIndicator,
} from "@/lib/overlay";

export default function SettingsPage() {
  const { overlay, vibration, setVibration, lastAction } = useMockMatch();
  const remote = useRemote();
  if (remote.id && !remote.match)
    return (
      <section className="panel">
        <h1>Scoreboard Settings</h1>
        <p role="status">{remote.error || remote.message}</p>
      </section>
    );
  return (
    <div className="secondary-page">
      <div className="eyebrow">LIVESTREAM</div>
      <h1>Scoreboard Settings</h1>
      <p className="page-intro">
        Preview your serve indicator, then apply it to the live scoreboard.
      </p>
      <p role="status">{lastAction}</p>
      <IndicatorEditor
        key={`${remote.id ?? "local"}-${JSON.stringify(overlay.overlaySettings.serveIndicator)}`}
      />
      <MatchOperations />
      <NamesEditor />
      <section className="panel setup-form">
        <label className="check-label">
          <input
            type="checkbox"
            checked={vibration}
            onChange={(e) => setVibration(e.target.checked)}
          />
          Vibration feedback
        </label>
      </section>
    </div>
  );
}
function IndicatorEditor() {
  const { match, overlay, operate } = useMockMatch();
  const remote = useRemote();
  const [draft, setDraft] = useState<ServeIndicator>({
    ...overlay.overlaySettings.serveIndicator,
  });
  const blocked = !!remote.id && remote.state !== "connected";
  const dirty =
    JSON.stringify(draft) !==
    JSON.stringify(overlay.overlaySettings.serveIndicator);
  function field<K extends keyof ServeIndicator>(
    key: K,
    value: ServeIndicator[K],
  ) {
    setDraft((d) => ({ ...d, [key]: value }));
  }
  return (
    <section className="panel settings-editor">
      <div className="preview-pane">
        <h2>Live preview</h2>
        <ScoreboardPreview
          match={match}
          overlay={{
            ...overlay,
            overlaySettings: {
              ...overlay.overlaySettings,
              serveIndicator: draft,
            },
          }}
          finished={remote.match?.status === "FINISHED"}
          clockOffset={remote.clockOffset}
        />
        <p className="footnote">
          Dimensions use 1080p output pixels. Preview scales to fit. Two
          indicator slots are always reserved.
        </p>
        <p role="status">
          {dirty ? "Unapplied preview changes" : "Showing applied settings"}
        </p>
      </div>
      <form
        className="setup-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (validIndicator(draft))
            operate({ type: "indicator", settings: draft });
        }}
      >
        <label className="check-label">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => field("enabled", e.target.checked)}
          />
          Enable serve indicator
        </label>
        <label>
          Style
          <select
            aria-label="Style"
            value={draft.style}
            onChange={(e) =>
              field("style", e.target.value as ServeIndicator["style"])
            }
          >
            <option value="dot">Flat dot</option>
            <option value="sphere">3D sphere</option>
            <option value="ring">Ring</option>
          </select>
        </label>
        <label>
          Colour
          <input
            type="color"
            value={draft.color}
            onChange={(e) => field("color", e.target.value)}
          />
          <span>{draft.color.toUpperCase()}</span>
        </label>
        {(
          [
            { key: "size", label: "Size", min: 8, max: 40, unit: "px" },
            { key: "spacing", label: "Spacing", min: 2, max: 16, unit: "px" },
            {
              key: "borderThickness",
              label: "Border thickness",
              min: 0,
              max: 4,
              unit: "px",
            },
            { key: "opacity", label: "Opacity", min: 20, max: 100, unit: "%" },
          ] as const
        ).map(({ key, label, min, max, unit }) => (
          <label key={key}>
            {label}: {draft[key]}
            {unit}
            <input
              aria-label={label}
              type="range"
              min={min}
              max={max}
              step={1}
              value={draft[key]}
              onChange={(e) => field(key, Number(e.target.value))}
            />
          </label>
        ))}
        <label>
          Position
          <select
            aria-label="Position"
            value={draft.position}
            onChange={(e) =>
              field("position", e.target.value as ServeIndicator["position"])
            }
          >
            <option value="before">Before player names</option>
            <option value="after">After player names</option>
          </select>
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={draft.border}
            onChange={(e) => field("border", e.target.checked)}
          />
          Border
        </label>
        <label>
          Border colour
          <input
            type="color"
            value={draft.borderColor}
            onChange={(e) => field("borderColor", e.target.value)}
          />
        </label>
        <label className="check-label">
          <input
            type="checkbox"
            checked={draft.glow}
            onChange={(e) => field("glow", e.target.checked)}
          />
          Glow
        </label>
        <label>
          Animation
          <select
            aria-label="Animation"
            value={draft.animation}
            onChange={(e) =>
              field("animation", e.target.value as ServeIndicator["animation"])
            }
          >
            <option value="none">None</option>
            <option value="pulse">Pulse</option>
            <option value="fade-in">Fade-in</option>
          </select>
        </label>
        <div className="operation-buttons">
          <Button
            type="submit"
            disabled={blocked || !dirty || !validIndicator(draft)}
          >
            Apply Changes
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setDraft({ ...defaultIndicator })}
          >
            Reset to Defaults
          </Button>
        </div>
        <p className="footnote">
          Reset updates the preview. Apply Changes saves it
          {remote.id ? " to Firebase" : " on this device"}.
        </p>
      </form>
    </section>
  );
}
function NamesEditor() {
  const { match, operate } = useMockMatch();
  const remote = useRemote();
  return (
    <section className="panel">
      <h2>Player names</h2>
      <form
        className="setup-form"
        key={JSON.stringify([match.names, match.players])}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const names = { ...match.names };
          const players = {
            a: match.teams.a.players.map((_, i) =>
              String(data.get(`a-${i}`)).trim(),
            ),
            b: match.teams.b.players.map((_, i) =>
              String(data.get(`b-${i}`)).trim(),
            ),
          };
          operate({ type: "names", names, players });
        }}
      >
        {(["a", "b"] as const).map((id) => (
          <fieldset key={id}>
            <legend>Team {id.toUpperCase()}</legend>
            {match.teams[id].players.map((player, i) => (
              <label key={i}>
                Team {id.toUpperCase()} player {i + 1}
                <input
                  name={`${id}-${i}`}
                  required
                  maxLength={60}
                  defaultValue={player}
                />
              </label>
            ))}
          </fieldset>
        ))}
        <Button disabled={!!remote.id && remote.state !== "connected"}>
          Save names
        </Button>
      </form>
    </section>
  );
}
