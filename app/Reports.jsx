import { useState } from "react";
import { day } from "./history.mjs";
import { sum } from "./model.mjs";
import { disposals, performance, taxEstimate } from "./returns.mjs";

export default function Reports({ data, cash }) {
  const today = day(),
    current = +today.slice(0, 4);
  const [year, choose] = useState(current);
  const [financial, change] = useState(false);
  const history = data.history || [];
  const offset = financial && today.slice(5, 7) >= "07" ? 1 : 0;
  const years = [
    ...new Set([
      current,
      ...[...history, ...data.trades].map(
        (t) =>
          Number(t.date.slice(0, 4)) +
          (financial && t.date.slice(5, 7) >= "07" ? 1 : 0) -
          offset,
      ),
    ]),
  ]
    .filter((y) => y > 0 && y <= current)
    .sort((a, b) => b - a);
  const endYear = year + offset;
  const from = financial ? endYear - 1 + "-07-01" : year + "-01-01";
  const end = financial ? endYear + "-06-30" : year + "-12-31";
  const to = end > today ? today : end;
  const within = (t) => t.date >= from && t.date <= to;
  const trades = data.trades.filter(within);
  const lots = disposals(data).filter(within);
  const snapshots = history
    .filter(within)
    .sort((a, b) => a.date.localeCompare(b.date));
  const prior = new Date(Date.parse(from) - 86400000)
    .toISOString()
    .slice(0, 10);
  const open = history.find((h) => h.date === prior);
  if (open) snapshots.unshift(open);
  const result = performance(snapshots, data.trades);
  const period = from + " – " + to;
  const income = trades.filter(
    (t) => t.action === "DRP" && t.date >= "2027-01-01",
  );
  const totals = [
    [
      "Buy cost incl. fees",
      sum(
        trades
          .filter((t) => t.action === "Buy")
          .map((t) => t.price * t.units + t.fee),
      ),
    ],
    [
      "Net sale proceeds",
      sum(
        trades
          .filter((t) => t.action === "Sell")
          .map((t) => t.price * t.units - t.fee),
      ),
    ],
    ...(to >= "2027-01-01"
      ? [
          ["Confirmed DRP from 2027", sum(income.map((t) => t.amount))],
          ["Franking credits from 2027", sum(income.map((t) => t.credit))],
        ]
      : []),
    ["Investment gain over snapshots", result?.gain],
    [
      "Realised gain (FIFO)",
      lots.every((l) => l.gain != null) ? sum(lots.map((l) => l.gain)) : null,
    ],
    ...(financial ? [["Estimated net capital gain", taxEstimate(lots)]] : []),
  ];
  const dates = result
    ? snapshots[0].date + " – " + snapshots.at(-1).date
    : "Insufficient snapshots";
  const columns = ["Sale date", "Ticker", "Acquired", "Units", "Gain (AUD)"];
  const rows = lots.map((l) => [
    l.date,
    l.id,
    l.acquired || "Opening",
    l.units,
    l.gain,
  ]);
  const note =
    "FIFO estimate only. Australian resident individual, 50% discount after 12 months. Excludes external losses, tax adjustments and personal tax rates. Missing cost or holding period may prevent an estimate. Verify against broker and tax statements.";
  async function download() {
    try {
      const { default: write } =
        await import("write-excel-file/universal-single-thread");
      const matrix = [
        ["Control Money", period],
        ["Snapshot coverage", dates],
        ...totals,
        columns,
        ...rows,
        [note],
      ];
      const blob = await write(
        matrix.map((row) =>
          row.map((v) =>
            v == null
              ? null
              : { type: typeof v === "number" ? Number : String, value: v },
          ),
        ),
        {
          columns: [
            { width: 36 },
            { width: 30 },
            { width: 20 },
            { width: 18 },
            { width: 18 },
          ],
        },
      ).toBlob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "Control-Money-" + from + ".xlsx";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      alert("Unable to export Excel. Try Print / PDF.");
    }
  }
  return (
    <section className="report">
      <div className="actions">
        <label>
          Period
          <select
            value={financial ? "fy" : "calendar"}
            onChange={(e) => {
              change(e.target.value === "fy");
              choose(current);
            }}
          >
            <option value="calendar">Calendar year</option>
            <option value="fy">Australian tax year</option>
          </select>
        </label>
        <label>
          Year
          <select value={year} onChange={(e) => choose(+e.target.value)}>
            {years.map((y) => (
              <option key={y} value={y}>
                {financial
                  ? "FY ending June " +
                    (y + (today.slice(5, 7) >= "07" ? 1 : 0))
                  : y}
              </option>
            ))}
          </select>
        </label>
        <button onClick={download}>Excel</button>
        <button onClick={() => window.print()}>Print / PDF</button>
      </div>
      <h2>Control Money · {period}</h2>
      <small>
        Snapshot coverage · {dates}. Gain excludes external flows over these
        dates only.
      </small>
      {totals.map(([name, n]) => (
        <div className="line" key={name}>
          <span>{name}</span>
          <strong>{cash(n)}</strong>
        </div>
      ))}
      <h2>Sales by acquisition lot</h2>
      {rows.length ? (
        <div className="table">
          <table>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j}>{j === 4 ? cash(v) : v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No recorded sales this period.</p>
      )}
      <small>{note}</small>
    </section>
  );
}
