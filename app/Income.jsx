import { Help } from "./Help";
import { firstYear, monthly, prior, within } from "./period.mjs";
import { sum } from "./model.mjs";
export const pretty = (d) =>
  new Date(d).toLocaleDateString("en-AU", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const total = (list) => sum(list.map((t) => t.amount));
export default function Income({
  range,
  stats,
  ledger,
  records,
  feed,
  today,
  cash,
  ids,
  previous,
}) {
  const items = stats?.items || [];
  const months = monthly(range, items, records);
  const peak = Math.max(1, ...months.flatMap((m) => [m.estimate, m.actual]));
  const older = prior(prior(prior(prior(prior(today)))));
  const short = feed?.short || [];
  const partial =
    !stats ||
    stats.missing.length ||
    range.from <= older ||
    (short.length && range.from <= prior(today));
  const coverage = ids.some(
    (id) => stats && !stats.missing.includes(id) && !short.includes(id),
  )
    ? older
    : prior(today);
  const available = stats && range.to > coverage;
  const monthlyEstimate = (m) =>
    cash(available && m.key >= coverage.slice(0, 7) ? m.estimate : null);
  const actual = records.length ? total(records) : null;
  const prevRange = { from: prior(range.from), to: prior(range.to) };
  const prev = ledger.filter((t) => within(t.date, prevRange));
  const count =
    months.filter((m) => !m.future).length;
  const reinvested = (list) => sum(list.map((t) => t.units * t.price));
  const credits = (list) => sum(list.map((t) => t.credit));
  return (
    <>
      <div className="metrics">
        {[
          [
            partial && stats ? "Estimated · partial" : "Estimated income",
            cash(available ? stats.annual : null),
          ],
          ["Confirmed income", cash(actual)],
          [
            "Est. monthly average",
            cash(!partial ? stats.annual / count : null),
          ],
          [
            "Equity yield · period",
            partial || stats.yield == null
              ? "—"
              : (100 * stats.yield).toFixed(2) + "%",
          ],
        ].map(([k, v]) => (
          <section key={k}>
            {k}{k.startsWith("Equity yield") && <Help topic="Dividend yield" />}
            <b>{v}</b>
          </section>
        ))}
      </div>
      <section className="income">
        <h2>Monthly dividends</h2>
        <div className="legend">
          <span>Estimated · ex-date</span>
          <span>Confirmed · payment or issue date</span>
        </div>
        <small>
          These totals may overlap. A December ex-date and January payment fall in different calendar years.
        </small>
        {stats && !!stats.missing.length && (
          <p>Missing quotes for {stats.missing.join(", ")}.</p>
        )}
        {range.from <= older && (
          <p>
            Market estimates cover up to five years. Older statements still
            count toward confirmed income.
          </p>
        )}
        {!!short.length && range.from <= prior(today) && (
          <p>Only one year available for {short.join(", ")}.</p>
        )}
        {!stats && (
          <small>
            {!feed
              ? "Waiting for market data…"
              : "Market estimates unavailable."}
          </small>
        )}
        <div className="monthStrip">
          {months.map((m) => {
            const name = new Date(m.key + "-01").toLocaleDateString("en-AU", {
              month: "short",
              year: "2-digit",
              timeZone: "UTC",
            });
            const text = m.future
              ? name + " · upcoming"
              : name +
                " · Estimated " +
                monthlyEstimate(m) +
                " · Confirmed " +
                cash(m.actual || null);
            return (
              <div
                key={m.key}
                title={text}
                aria-label={text}
                className={m.future ? "future" : ""}
              >
                <div className="bars">
                  <span style={{ height: (100 * m.estimate) / peak + "%" }} />
                  <span style={{ height: (100 * m.actual) / peak + "%" }} />
                </div>
                {name}
              </div>
            );
          })}
        </div>
        <details>
          <summary>Monthly amounts in AUD</summary>
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>Estimated</th>
                <th>Confirmed</th>
              </tr>
            </thead>
            <tbody>
              {months
                .filter((m) => !m.future)
                .map((m) => (
                  <tr key={m.key}>
                    <td>{m.key}</td>
                    <td>{monthlyEstimate(m)}</td>
                    <td>{cash(m.actual || null)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </details>
        {Number(range.from.slice(0, 4)) > firstYear && (
          <p>
            Same dates last year · {pretty(prevRange.from)} –{" "}
            {pretty(prevRange.to)}
            <br />
            Estimated {cash(previous?.annual)} · Confirmed{" "}
            {cash(prev.length ? total(prev) : null)}
            {actual != null &&
              !!prev.length &&
              " · Confirmed change " + cash(actual - total(prev))}
          </p>
        )}
        <small>
          Estimates assume opening units were held before recorded trades.
          Monthly averages include partial months. Yield uses selected
          distributions and current equity units and prices, without
          annualising. A dash means no record or insufficient data.
        </small>
      </section>
      <section className="table">
        <h2>Income by investment</h2>
        <table>
          <thead>
            <tr>
              <th>Investment</th>
              <th>Estimated</th>
              <th>Confirmed</th>
              <th>Reinvested</th>
              <th>Franking credits<Help topic="Franking credits" /></th>
            </tr>
          </thead>
          <tbody>
            {[...ids, null].map((id) => {
              const match = (t) => !id || t.id === id;
              const list = records.filter(match);
              return (
                <tr key={id || "total"}>
                  <td>
                    <strong>{id || "Total"}</strong>
                  </td>
                  <td>
                    {cash(
                      available &&
                        !stats.missing.includes(id) &&
                        (!short.includes(id) || range.to > prior(today))
                        ? total(items.filter(match))
                        : null,
                    )}
                  </td>
                  {[total, reinvested, credits].map((fn, i) => (
                    <td key={i}>{cash(list.length ? fn(list) : null)}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
        <small>
          Confirmed amounts exclude franking credits. Use the issuer’s annual
          tax statement for tax reporting, especially for ETFs.
        </small>
      </section>
    </>
  );
}
