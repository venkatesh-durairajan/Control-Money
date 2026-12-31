import { Help } from "./Help";
import { calendarYears, yearly } from "./yearly.mjs";

function Rate({ value, range }) {
  const title = range?.to ? range.from + " to " + range.to : undefined;
  return <td title={title} className={value > 0 ? "up" : value < 0 ? "down" : ""}>
    {Number.isFinite(value) ? (value * 100).toFixed(2) + "%" : "—"}
    {range?.partial && value != null && <small>Partial</small>}
  </td>;
}

export default function Yearly({ history, trades, today, rows }) {
  const years = calendarYears(today);
  const label = y => y + (y === years.at(-1) ? " YTD" : "");
  return (
    <section className="table">
      <h2>{rows ? "Yearly price returns" : "Yearly portfolio performance"}</h2>
      {!years.length ? <small>Tracking starts 1 January 2027, Sydney time.</small> : rows ? (
        <>
          <table>
            <thead><tr><th>Investment</th>{years.map(y => <th key={y}>{label(y)}</th>)}<th>Price CAGR<Help topic="Price CAGR" /></th></tr></thead>
            <tbody>{rows.map(({id}) => {
              const results = yearly(history, [], today, id);
              return <tr key={id}><th scope="row">{id}</th>
                {results.map(r => <Rate key={r.year} value={r.rate} range={r} />)}
                <Rate value={results.at(-1).cagr} />
              </tr>;
            })}</tbody>
          </table>
          <small>Unit price changes exclude dividends and additional purchases. Partial periods use available snapshots.</small>
        </>
      ) : (
        <>
          <table>
            <thead><tr><th>Year</th><th>Snapshot dates</th><th>Annual return</th><th>XIRR<Help topic="XIRR" /></th><th>CAGR since start<Help topic="CAGR since start" /></th></tr></thead>
            <tbody>{yearly(history, trades, today).map(r => (
              <tr key={r.year}><th scope="row">{label(r.year)}</th>
                <td>{r.to ? r.from + " – " + r.to : "—"}</td>
                <Rate value={r.rate} range={r} /><Rate value={r.xirr} /><Rate value={r.cagr} />
              </tr>
            ))}</tbody>
          </table>
          <small>Modified Dietz returns adjust for purchases and sales and include reinvested units.
            CAGR compounds these returns from the first snapshot. XIRR uses the timing of cash flows over a full year.</small>
        </>
      )}
      {years.length > 0 && <small>January–December · Sydney time · YTD through the latest saved snapshot. A dash means insufficient data.</small>}
    </section>
  );
}
