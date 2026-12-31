import { Help, Indicator } from "./Help";
import { day } from "./history.mjs";
import Contributions from "./Contributions";
import { schedule } from "./contributions.mjs";
import { names, weights, withCommodities } from "./exposure.mjs";
const prettyMonth = (m) =>
  new Date(m + "-01").toLocaleDateString("en-AU", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
import { useEffect, useState } from "react";
import {
  funds,
  monthAfter,
  allocation,
  fractionalUnits,
  growth,
  preset,
  validWeights,
} from "./plan.mjs";
import { sum } from "./model.mjs";
const percent = (n) => (Number.isFinite(n) ? (100 * n).toFixed(2) + "%" : "—");
const replace = (a, i, v) => a.map((x, j) => (i === j ? v : x));
function NumberBox({ label, value, onChange, min = 0, max = 1e7 }) {
  return (
    <label>
      {label}
      <input
        type="number"
        step="any"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = e.target.valueAsNumber;
          if (!e.target.value) onChange("");
          else if (n >= min && n <= max) onChange(n);
        }}
      />
    </label>
  );
}
function Growth({ value, monthly, cash }) {
  const [rate, set] = useState(7),
    [years, horizon] = useState(20),
    [index, inspect] = useState(null);
  const rates = [...new Set([5, 7, 9, 11, +rate])].sort((a, b) => a - b);
  const series = rates.map((r) => ({ r, ...growth(value, monthly, r, years) }));
  const peak = Math.max(1, ...series.flatMap((s) => s.points));
  const focus = series.find((s) => s.r === +rate);
  const yr = index ?? years;
  return (
    <section className="forecast">
      <div className="line">
        <h2>Growth scenarios</h2>
        <div className="actions">
          <NumberBox
            label="Annual total return (%)"
            value={rate}
            min={-50}
            max={40}
            onChange={set}
          />
          <label>
            Horizon
            <select
              value={years}
              onChange={(e) => {
                horizon(+e.target.value);
                inspect(null);
              }}
            >
              {[5, 10, 15, 20, 30].map((n) => (
                <option key={n} value={n}>
                  {n} years
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <strong>
        Year {yr} · {cash(focus.points[yr])} at {+rate}%
      </strong>
      <small>
        Starting value plus deposits {cash(value + monthly * yr * 12)}
      </small>
      <svg
        viewBox="0 0 800 180"
        preserveAspectRatio="none"
        aria-label="Projected annual balances"
        role="img"
      >
        {series.map((s) => (
          <polyline
            key={s.r}
            stroke={s === focus ? "#126857" : "#99bfb5"}
            strokeWidth={s === focus ? 3 : 1.5}
            fill="none"
            vectorEffect="non-scaling-stroke"
            points={s.points
              .map((p, i) => (800 * i) / years + "," + (174 - (168 * p) / peak))
              .join(" ")}
          />
        ))}
        <path
          stroke="#cb8531"
          strokeDasharray="4 3"
          d={"M" + (800 * yr) / years + " 0v180"}
        />
      </svg>
      <input
        type="range"
        aria-label="Projection year"
        min={0}
        max={years}
        value={yr}
        onChange={(e) => inspect(+e.target.value)}
      />
      <div className="line">
        {series.map((s) => (
          <button
            key={s.r}
            className={s === focus ? "primary" : ""}
            onClick={() => set(s.r)}
          >
            {s.r}% · {cash(s.points[yr])}
          </button>
        ))}
      </div>
      <h2>Milestones at {+rate}%</h2>
      <div className="line">
        {focus.goals.map((g) => (
          <div key={g.goal}>
            <strong>{cash(g.goal)}</strong>
            <small>
              {g.month === null
                ? "Beyond horizon"
                : !g.month
                  ? "Reached"
                  : prettyMonth(monthAfter(day(), g.month))}
            </small>
          </div>
        ))}
      </div>
      <small>
        Illustrative AUD values. Full contributions at month-end, constant
        annual total return with reinvested dividends. Excludes tax, fees and
        inflation.
      </small>
    </section>
  );
}
export default function Planner({ automatic, rows, data, save, db, busy, cash }) {
  const [p, set] = useState(() => ({
    monthly: [0, 0],
    targets: names.map(() => 0),
    mix: {},
    ...data.plan,
    ...preset(location.hash),
  }));
  const [quotes, load] = useState({}),
    [manual, change] = useState({}),
    [loading, wait] = useState(!!db);
  useEffect(() => {
    if (!db) return;
    let active = true;
    async function lookup() {
      try {
        const {
          data: { session },
        } = await db.auth.getSession();
        if (!session) return;
        const res = await fetch("/api/quotes?ids=" + funds.join(","), {
          headers: { Authorization: "Bearer " + session.access_token },
          signal: AbortSignal.timeout(15000),
        });
        if (res.ok) {
          const q = await res.json();
          if (active) load(q);
        }
      } catch {
      } finally {
        if (active) wait(false);
      }
    }
    lookup();
    return () => {
      active = false;
    };
  }, [db]);
  const { monthly } = p;
  const budgets = monthly.map(Number);
  const targets = withCommodities(p.targets);
  const mix = { ...p.mix, ...automatic };
  const today = day();
  const historyByMonth = schedule(data.plan, budgets, today);
  const valid =
    validWeights(targets) &&
    monthly.every(Number.isFinite) &&
    Object.values(mix).every(
      (w) =>
        w.every((n) => Number.isFinite(n) && n >= 0) &&
        sum(w) <= 100.000001,
    ) &&
    funds.every((id) => automatic[id] || validWeights(weights({ id }, mix)));
  const total = sum(budgets);
  const priced = rows.every((r) => r.value != null);
  const prices = funds.map(
    (id) =>
      manual[id] ??
      rows.find((a) => a.id === id)?.price ??
      quotes[id]?.price ??
      "",
  );
  const units = prices.map((price, i) => fractionalUnits(+monthly[i], +price));
  const { value, buckets, full, unknown, months } = allocation(
    rows,
    targets.map(Number),
    mix,
    budgets,
  );
  const assets = [
    ...rows.filter((a) => a.type !== "Metal"),
    ...funds
      .filter((id) => !rows.some((a) => a.id === id))
      .map((id) => ({ id })),
  ];
  return (
    <div className="planner">
      <div className="line">
        <strong>
          Monthly plan · {cash(total)} / month · {cash(total * 12)} / year
        </strong>
        <button
          className="primary"
          disabled={!valid || busy}
          onClick={async () => {
            if (
              await save(
                { ...data, plan: { ...p, schedule: historyByMonth } },
                "Plan saved. Holdings unchanged.",
                false,
              )
            )
              history.replaceState(null, "", location.pathname);
          }}
        >
          Save plan
        </button>
      </div>
      <Contributions
        trades={data.trades}
        history={historyByMonth}
        today={today}
        cash={cash}
        draft={monthly.some((n, i) => n !== data.plan?.monthly?.[i])}
      />
      <div className="charts">
        {funds.map((id, i) => (
          <section key={id}>
            <h2>
              {id} · {i ? names[3] : names[1]}
            </h2>
            <div className="pair">
              <NumberBox
                label={id + " monthly (AUD)"}
                value={monthly[i]}
                onChange={(v) => set({ ...p, monthly: replace(monthly, i, v) })}
              />
              <NumberBox
                label={id + " unit price"}
                value={prices[i]}
                onChange={(v) => change({ ...manual, [id]: v })}
              />
            </div>
            <small>
              {manual[id] != null
                ? "Manual scenario price"
                : loading
                  ? "Checking quote…"
                  : rows.find((a) => a.id === id && a.price)?.source ||
                    quotes[id]?.source ||
                    "Enter a price to calculate units"}
            </small>
            <h3>
              {cash(+monthly[i])} ·{" "}
              {units[i] !== null
                ? "≈ " +
                  units[i].toLocaleString("en-AU", {
                    maximumFractionDigits: 8,
                  }) +
                  " units"
                : "Awaiting price"}
            </h3>
          </section>
        ))}
      </div>
      <section>
        <h2>Target allocation<Help topic="Target" /> · {sum(targets.map(Number)).toFixed(2)}%</h2>
        <div className="targetFields">
          {names.map((n, i) => (
            <NumberBox
              key={n}
              label={n + " %"}
              value={targets[i]}
              max={100}
              onChange={(v) => set({ ...p, targets: replace(targets, i, v) })}
            />
          ))}
        </div>
        {!valid && (
          <p>
            Enter both contributions and targets totalling 100%. Manual EXUS and BEMG splits must each total 100%. Other holdings can total up to 100%.
          </p>
        )}
        {!priced && (
          <p>
            Missing holding prices. Complete these in Holdings to calculate the
            plan.
          </p>
        )}
        {unknown > 0.005 && (
          <p>
            {cash(unknown)} unclassified. Current weights are minimums. Complete
            the splits below for gaps, timing and target-based contributions.
          </p>
        )}
        <details open={unknown > 0.005}>
          <summary>Review market splits by holding</summary>
          <small>
            Change Auto to Manual in Exposure to edit issuer weights. Saved splits also update Overview and Exposure.
          </small>
          {assets.map((a) => {
            const w = weights(a, mix);
            if (automatic[a.id]) return <p key={a.id}>{a.id} · Auto · {sum(w).toFixed(2)}% classified</p>;
            return (
              <div key={a.id} className="split">
                <strong>
                  {a.id} · {sum(w.map(Number)).toFixed(2)}%
                </strong>
                <div className="targetFields">
                  {names.map((n, i) => (
                    <NumberBox
                      key={n}
                      label={n}
                      max={100}
                      value={w[i]}
                      onChange={(v) =>
                        set({ ...p, mix: { ...p.mix, [a.id]: replace(w, i, v) } })
                      }
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </details>
      </section>
      {valid && priced && (
        <section className="table">
          <h2>Rebalancing · {cash(value)} invested</h2>
          <table>
            <thead>
              <tr>
                {[
                  "Market",
                  "Current",
                  "Target",
                  "Gap today",
                  "Your monthly split",
                  "Target-based split",
                  "After purchase",
                ].map((n) => (
                  <th key={n}>{n}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {buckets.map((b) => (
                <tr key={b.name}>
                  <td>{b.name}<Help topic={b.name} /><br />
                    <Indicator actual={100 * b.now / value} target={b.target == null ? null : b.target * 100} />
                  </td>
                  <td>{percent(b.now / value)}</td>
                  <td>{percent(b.target)}</td>
                  <td>
                    {full && b.target != null
                      ? Math.abs(b.gap) < 0.005
                        ? "On target"
                        : cash(Math.abs(b.gap)) +
                          (b.gap > 0 ? " under" : " over")
                      : "—"}
                  </td>
                  <td>{cash(b.flow)}</td>
                  <td>{full && b.target != null ? cash(b.split) : "—"}</td>
                  <td>{percent(b.after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            {!full
              ? "Complete market splits for a timing estimate."
              : months === null
                ? "This split does not reach all targets within 30 years."
                : months === 0
                  ? "Already within one percentage point of all targets."
                  : "Within one percentage point of all targets in " +
                    months +
                    " months."}
          </p>
          <small>
            Monthly splits use full budgets. The target-based split allocates
            cash proportionally to shortfalls after adding the budget, without
            sales. Purchase weights and timing assume fractional units, constant
            prices and no fees. Saving never places trades.
          </small>
        </section>
      )}
      {priced && <Growth value={value} monthly={total} cash={cash} />}
    </div>
  );
}
