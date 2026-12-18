import { useEffect, useState } from "react";
import { CirclePlay, Save, RotateCcw } from "lucide-react";
import type { Settings } from "./floor";
import type { Trainer } from "./training";

function Rewards({ values }: { values: number[] }) {
  const hi = Math.ceil(Math.max(...values, 0)),
    lo = Math.floor(Math.min(...values, -1));
  const y = (v: number) => 8 + ((hi - v) * 64) / (hi - lo);
  if (!values.length) return <div className="reward-plot empty">Train to plot episode rewards</div>;
  return (
    <svg
      className="reward-plot"
      viewBox="0 0 232 80"
      role="img"
      aria-label={"Rewards over " + values.length + " episodes"}
    >
      <path stroke="#393d53" d={`M32 8H230M32 72H230M32 ${y(0)}H230`} />
      <g fill="var(--muted)" fontSize="10" textAnchor="end">
        <text x="27" y="11">
          {hi}
        </text>
        <text x="27" y="75">
          {lo}
        </text>
      </g>
      <polyline
        stroke="var(--lav)"
        strokeWidth="1.5"
        strokeLinejoin="round"
        fill="none"
        points={values
          .map((v, i) => [32 + (196 * i) / Math.max(1, values.length - 1), y(v)].join(","))
          .join(" ")}
      />
      <circle fill="var(--mint)" cx={values.length > 1 ? 228 : 32} cy={y(values.at(-1)!)} r={2.4} />
    </svg>
  );
}

type TrainingProps = {
  config: Settings;
  update: (patch: Partial<Settings>) => void;
  trainer: Trainer;
  result: number[] | null;
  evaluate: (path: number[]) => void;
  clear: () => void;
  pause: () => void;
  live: boolean;
  possible: boolean;
  refresh: () => void;
};

export function TrainingPanel({
  config,
  update,
  trainer,
  result,
  evaluate,
  clear,
  pause,
  live,
  possible,
  refresh,
}: TrainingProps) {
  const [training, setTraining] = useState<Trainer | null>(null);
  const active = training === trainer && !live;
  useEffect(() => {
    if (!active) {
      setTraining(null);
      return;
    }
    // Independent training never starts project programs or advances the warehouse clock.
    const id = setInterval(() => {
      const batch = Math.min(500 - (trainer.episodes % 500), 2 * config.speed);
      trainer.train(batch, config.rate);
      if (trainer.episodes % 500 === 0) setTraining(null);
      refresh();
    }, 80);
    return () => clearInterval(id);
  }, [active, trainer, config.speed, config.rate, refresh]);

  const { episodes, wins, rewards } = trainer;
  const saved = !!episodes && config.snapshot?.episodes === episodes;
  return (
    <aside className="training learning-panel scroll">
      <h3>Reinforcement learning</h3>
      <p>Train one rover to pick up and deliver a box. Each state tracks its cell and payload.</p>
      <label>
        <span>
          Fleet size <b>{config.robots}</b>
        </span>
        <input
          type="range"
          aria-label="Fleet size"
          min="1"
          max="6"
          value={config.robots}
          onChange={(e) => update({ robots: +e.target.value })}
        />
      </label>
      <label>
        <span>
          Learning rate <b>{config.rate.toFixed(2)}</b>
        </span>
        <input
          type="range"
          aria-label="Learning rate"
          min="0.05"
          max="1"
          step="0.05"
          value={config.rate}
          onChange={(e) => update({ rate: +e.target.value })}
        />
      </label>
      <label className="training-rate">
        Training speed
        <select value={config.speed} onChange={(e) => update({ speed: +e.target.value })}>
          {[1, 2, 4, 8].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
      </label>
      <h4>Reward · episode {episodes.toLocaleString()}</h4>
      <Rewards values={rewards} />
      <div className="reward-stats">
        <span>
          Wins <b>{wins.toLocaleString()}</b>
        </span>
        <span>
          Success <b>{episodes ? ((wins / episodes) * 100).toFixed(1) + "%" : "—"}</b>
        </span>
      </div>
      <p role="status">
        {!possible
          ? "The course is blocked. Clear a path to both stations."
          : result
            ? `Greedy policy delivers in ${result.length - 1} steps.`
            : episodes
              ? "No complete greedy route yet. Keep training."
              : "Training stops every 500 episodes."}
      </p>
      <button
        className="primary"
        disabled={!possible}
        onClick={() => {
          if (!active && live) pause();
          setTraining(active ? null : trainer);
        }}
      >
        {active ? "Pause" : episodes ? "Continue" : "Start"} training
      </button>
      <button
        className="outline"
        disabled={!result}
        onClick={() => {
          setTraining(null);
          if (result) evaluate(result);
        }}
      >
        <CirclePlay size={15} /> Test policy
      </button>
      <div className="training-buttons">
        <button
          className="outline"
          disabled={!episodes || saved}
          onClick={() => {
            setTraining(null);
            update({ snapshot: trainer.snapshot() });
          }}
        >
          <Save size={14} />
          {saved ? "Saved" : "Save training"}
        </button>
        <button
          className="outline"
          disabled={!episodes}
          aria-label="Reset training"
          title="Reset training"
          onClick={() => {
            setTraining(null);
            clear();
          }}
        >
          <RotateCcw size={14} />
        </button>
      </div>
      <details>
        <summary>How Q-learning works</summary>
        <p>
          Each episode starts at rover 1. A trial lasts up to 180 moves. The rover explores less as it
          learns.
        </p>
        <p>
          Each move costs 0.05. Moving closer earns 0.15 while moving away loses 0.15. A collision costs
          1. Pickup earns 8 and delivery earns 18. Future rewards are discounted by 0.97.
        </p>
        <p>
          The graph shows the last 120 episodes. Save training to keep the table and resume later.
          Editing the floor clears the table.
        </p>
      </details>
    </aside>
  );
}
