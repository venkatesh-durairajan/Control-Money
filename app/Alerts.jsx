import { contributions, schedule } from "./contributions.mjs";
import { day } from "./history.mjs";
import { funds, validWeights } from "./plan.mjs";
export default function Alerts({ data, mix, value, cash }) {
  const today = day(),
    year = +today.slice(0, 4),
    plan = data.plan;
  const warnings = [];
  if (value && validWeights(plan?.targets || []) && mix[5].value < 0.005)
    plan.targets.forEach((target, i) => {
      const gap = (100 * mix[i].value) / value - target;
      if (Math.abs(gap) >= 5)
        warnings.push(
          mix[i].name +
            " · " +
            Math.abs(gap).toFixed(1) +
            " percentage points " +
            (gap > 0 ? "above" : "below") +
            " target",
        );
    });
  if (plan?.monthly && year >= 2027) {
    const history = schedule(plan, plan.monthly, today);
    for (const y of [year - 1, year])
      for (const m of contributions(data.trades, history, y, today)) {
        if (m.month >= today.slice(0, 7)) continue;
        m.remaining.forEach((n, i) => {
          if (n > 0)
            warnings.push(m.month + " · " + funds[i] + " short by " + cash(n));
        });
      }
  }
  if (!warnings.length) return null;
  return (
    <details className="notice">
      <summary>Portfolio alerts ({warnings.length})</summary>
      <ul>
        {warnings.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
      <small>
        Completed months this year and last year · Allocation differences of at
        least 5 percentage points for fully classified values.
      </small>
    </details>
  );
}
