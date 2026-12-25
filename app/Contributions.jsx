import { useState } from "react";
import { contributions, firstMonth } from "./contributions.mjs";
import { sum } from "./model.mjs";
import { funds } from "./plan.mjs";

export default function Contributions({ trades, history, today, cash, draft }) {
  const first = Number(firstMonth.slice(0, 4));
  const current = Math.max(first, Number(today.slice(0, 4)));
  const [year, select] = useState(current);
  const months = contributions(trades, history, year, today);
  const elapsed = months.filter(m => !m.future);
  const total = (list, field) => sum(list.map(m => sum(m[field])));
  return (
    <section>
      <div className="line">
        <h2>Monthly investment tracker</h2>
        <label>Calendar year
          <select value={year} onChange={e => select(Number(e.target.value))}>
            {Array.from({length: current - first + 1}, (_, i) =>
              <option key={i}>{current - i}</option>)}
          </select>
        </label>
      </div>
      {draft && <p>Preview · Save your plan to keep these monthly targets.</p>}
      <div className="line">
        <div><small>Annual target</small><h3>{cash(total(months, "target"))}</h3></div>
        <div><small>Invested</small><h3>{cash(total(elapsed, "actual"))}</h3></div>
        <div><small>Target through current month</small><h3>{cash(total(elapsed, "target"))}</h3></div>
        <div><small>Shortfall to date</small><h3>{cash(total(elapsed, "remaining"))}</h3></div>
      </div>
      <div className="table">
        <table>
          <thead><tr><th>Month</th>{funds.map(id => <th key={id}>{id} bought / target</th>)}<th>Total bought</th><th>Still needed</th></tr></thead>
          <tbody>{months.map(m => (
            <tr key={m.month}>
              <th scope="row">{new Date(m.month + "-01").toLocaleString("en-AU", {month:"short",timeZone:"UTC"})}</th>
              {funds.map((id, i) => <td key={id}>{m.future ? "—" : cash(m.actual[i])} / {cash(m.target[i])}</td>)}
              <td>{m.future ? "—" : cash(sum(m.actual))}</td>
              <td>{m.future ? "Upcoming" : sum(m.remaining) ? cash(sum(m.remaining)) : sum(m.target) ? <strong>Met</strong> : "No target"}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <small>From January 2027 · Recorded buys only, excluding brokerage, sales and dividend reinvestments. Extra purchases do not offset another fund or month. Changes to saved targets apply from the current Sydney month.</small>
    </section>
  );
}
