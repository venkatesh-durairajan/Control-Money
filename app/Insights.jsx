import Fees from "./Fees";
import { Help } from "./Help";
import Yearly from "./Yearly";
import { useState, useEffect, useMemo } from "react";
import { analyse, comparison, holdingRankings } from "./insights.mjs";
import { sources } from "./sources.mjs";
import { windowed, ranges } from "./history.mjs";
import { performance } from "./returns.mjs";
import { pricePeriods, priceReturns } from "./attribution.mjs";
import "./insights.css";

const pct = (n) => (Number.isFinite(n) ? (n * 100).toFixed(2) + "%" : "—");
function Bar({ label, detail, weight, flag }) {
  return (
    <div className="allocationRow">
      <div>
        <strong>{label}</strong>
        <b>{pct(weight)}</b>
      </div>
      <div className="meter">
        <div
          style={{
            width: pct(weight),
            background: flag ? "#bc7624" : "#147964",
          }}
        />
      </div>
      {detail && <small>{detail}</small>}
    </div>
  );
}
function Benchmark({ data, markets }) {
  const [range, setRange] = useState("All");
  const points = windowed(data.history || [], range);
  const rate = performance(points, data.trades)?.rate;
  const results = comparison(points, data.trades, markets);
  return (
    <section>
      <div className="line">
        <h2>Benchmark returns · AUD</h2>
        <label>
          Period{" "}
          <select value={range} onChange={(e) => setRange(e.target.value)}>
            {ranges.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
      </div>
      {points.length < 2 ? (
        <p>Choose a period with at least two portfolio snapshots.</p>
      ) : (
        <>
          <div className="bench">
            <div>
              Portfolio<b>{pct(rate)}</b>
              <small>
                {points[0].date} – {points.at(-1).date}
              </small>
            </div>
            {["S&P/ASX 200", "S&P 500"].map((name, i) => {
              const match = results?.[i];
              return (
                <div key={name}>
                  {name}
                  <b>{pct(match?.rate)}</b>
                  <small>
                    {match
                      ? match.start + " – " + match.end
                      : "Two distinct closes unavailable"}
                  </small>
                  {match && Number.isFinite(rate) && (
                    <small>
                      Portfolio gap {((rate - match.rate) * 100).toFixed(2)} pp
                    </small>
                  )}
                </div>
              );
            })}
          </div>
          <small>
            Modified Dietz portfolio return includes reinvested dividends. Yahoo
            Finance price indices exclude dividends. US closes use the prior US
            session and AUD/USD. Weekends and holidays use the last available
            close within five days. Snapshot times can differ from market
            closes.
          </small>
        </>
      )}
    </section>
  );
}
export default function Insights({ rows, data, cash, returns }) {
  const [feed, setFeed] = useState(null);
  const [attempt, retry] = useState(0);
  const [limit, setLimit] = useState(25);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/insights", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setFeed)
      .catch(() => {
        if (!controller.signal.aborted) setFeed(false);
      });
    return () => controller.abort();
  }, [attempt]);
  const { total, ranked, missing, companies, sectors, unknown, pairs, gains } =
    useMemo(() => analyse(rows, feed?.funds || {}), [rows, feed]);
  const top = ranked.slice(0, 3);
  const funds = ranked.filter((a) => Object.hasOwn(sources, a.id));
  const covered = companies.reduce((n, c) => n + c.value, 0);
  const { best, worst, largestGains, largestLosses } = holdingRankings(gains);
  return (
    <div className="intelligence">
      {missing.length > 0 && (
        <p className="notice">
          Partial valuation · Excluding unpriced holdings{" "}
          {missing.map((a) => a.id).join(", ")}. Weights use priced holdings
          only.
        </p>
      )}
      <section className="table">
        <h2>Individual investment performance</h2>
        <table>
          <thead><tr>
            <th>Investment</th>
            {pricePeriods.map(period => <th key={period}>{period}</th>)}
            <th>Price CAGR<Help topic="Price CAGR" /></th><th>XIRR<Help topic="XIRR" /></th>
          </tr></thead>
          <tbody>
            {rows.map(row => {
              const stats = priceReturns(row, data.history, returns.to);
              return (
                <tr key={row.id}>
                  <th scope="row">{row.id}</th>
                  {stats.periods.map((rate, i) => <td key={pricePeriods[i]}>{pct(rate)}</td>)}
                  <td title={stats.from && "Since " + stats.from}>{pct(stats.cagr)}</td>
                  <td>{pct(returns.holdings.get(row.id))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <small>Tracking starts 1 January 2027, Sydney time. Price returns exclude dividends and use
          the latest price against a snapshot on or up to five days before each cutoff.
          CAGR starts at the first recorded price. XIRR reflects your cash flows.
          Both annual rates require 365 days. A dash means the rate is unavailable.</small>
      </section>
      <Fees rows={rows} cash={cash} />
      <Yearly history={data.history} today={returns.to} rows={rows} />
      <section className="table">
        <h2>Core vs Satellite</h2>
        <small>{returns.from
          ? returns.from + " to " + returns.to + " · Sydney time · Current group assignments"
          : "Performance starts with the first priced snapshot from 1 January 2027."}</small>
        <table>
          <thead><tr>
            <th>Group</th><th>Market value</th><th>Net invested</th>
            <th>Investment gain</th><th>Period return</th><th>XIRR<Help topic="XIRR" /></th>
          </tr></thead>
          <tbody>
            {returns.groups.map(({ name, value, result }) => (
              <tr key={name}>
                <th scope="row">{name}<Help topic={name} /></th>
                <td>{value == null ? "—" : cash(value)}</td>
                <td>{result ? cash(result.net) : "—"}</td>
                <td>{result ? cash(result.gain) : "—"}</td>
                <td>{pct(result?.rate)}</td>
                <td>{pct(result?.xirr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <small>Net invested counts purchases less sale proceeds after fees since the starting snapshot.
          Reinvested units count toward gain. Period return uses Modified Dietz.
          Annualised XIRR requires at least 365 days and a single change in cash flow sign.</small>
      </section>
      {feed === null ? (
        <p role="status">Loading fund holdings and index prices…</p>
      ) : !feed ? (
        <p>
          Market data unavailable.{" "}
          <button
            onClick={() => {
              setFeed(null);
              retry(attempt + 1);
            }}
          >
            Retry
          </button>
        </p>
      ) : feed.fallback.length > 0 ? (
        <p className="notice">
          Using saved data for {feed.fallback.join(", ")}. Check dates below.
        </p>
      ) : null}
      {total > 0 ? (
        <>
          <div className="charts">
            <section>
              <div className="line">
                <h2>Concentration</h2>
                <label>
                  Highlight at{" "}
                  <select
                    value={limit}
                    onChange={(e) => setLimit(+e.target.value)}
                  >
                    {[5, 10, 15, 20, 25, 30, 40, 50].map((v) => (
                      <option value={v} key={v}>
                        {v}%
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p>
                Top {top.length} ·{" "}
                <b>{pct(top.reduce((n, x) => n + x.value, 0) / total)}</b> of
                priced value
              </p>
              {ranked
                .filter((a, i) => i < 3 || (100 * a.value) / total >= limit)
                .map((a) => (
                  <Bar
                    key={a.id}
                    label={a.id}
                    weight={a.value / total}
                    flag={(100 * a.value) / total >= limit}
                    detail={
                      (100 * a.value) / total >= limit
                        ? "At or above review level"
                        : null
                    }
                  />
                ))}
              <small>
                Review level applies to individual holdings. It is an adjustable
                guide.
              </small>
            </section>
            <section>
              <h2>Holding rankings</h2>
              <small>
                Percentage rankings compare unrealised return on cost. Zero-cost holdings
                qualify for dollar rankings only. A low return can still be positive.
              </small>
              {[
                ["Best performers · %", best, true],
                ["Worst performers · %", worst, true],
                ["Largest gains · AUD", largestGains, false],
                ["Largest losses · AUD", largestLosses, false],
              ].map(([title, group, byRate]) => (
                <div key={title}>
                  <h3>{title}</h3>
                  {!group.length && <small>None recorded</small>}
                  {group.map((a) => {
                    const rate = pct(a.cost > 0 ? a.gain / a.cost : null);
                    return (
                      <div className="gainRow" key={a.id}>
                        <strong>{a.id}</strong>
                        <b className={a.gain < 0 ? "down" : a.gain > 0 ? "up" : ""}>
                          {byRate ? rate : cash(a.gain)}
                        </b>
                        <span>{byRate ? cash(a.gain) : rate}</span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </section>
          </div>
          {feed && (
            <>
              <section>
                <h2>ETF overlap</h2>
                <small>
                  Sum of the smaller company weights in each fund pair. Expand a
                  pair to see up to ten shared companies. Estimates use matched
                  equities only. Cross-listings and different share classes may
                  be missed.
                </small>
                {pairs.length === 0 && (
                  <p>Requires two supported ETFs with positive balances.</p>
                )}
                {pairs.map((pair) => (
                  <details key={pair.name}>
                    <summary>
                      {pair.name} · {pair.matches.length} shared ·{" "}
                      <b>{pct(pair.value)}</b>
                    </summary>
                    {pair.matches.slice(0, 10).map((m, i) => (
                      <div key={i} className="gainRow">
                        <span>{m.name}</span>
                        <b>{pct(m.value)}</b>
                      </div>
                    ))}
                    {!pair.matches.length && (
                      <small>No common issuers matched.</small>
                    )}
                  </details>
                ))}
                <p>
                  Company coverage <b>{pct(covered / total)}</b> of priced value
                  · Metals, cash inside funds and unmatched balances are
                  excluded from company rankings.
                </p>
                {unknown.length > 0 && (
                  <p>Holdings without a breakdown · {unknown.join(", ")}</p>
                )}
                <small>
                  Issuer snapshots · IVV uses its US underlying fund. Betashares
                  and iShares holdings refresh every six hours when available.
                </small>
                <div className="fundLinks">
                  {funds.map((a) => (
                    <a
                      href={sources[a.id]}
                      key={a.id}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {a.id} · {feed.funds[a.id].date}
                    </a>
                  ))}
                </div>
              </section>
              <div className="charts">
                <section>
                  <h2>Top 10 underlying companies</h2>
                  <small>
                    Estimated exposure across direct shares and funds, as a
                    share of priced value.
                  </small>
                  {!companies.length && <p>No covered equities.</p>}
                  {companies.slice(0, 10).map((c) => (
                    <Bar
                      key={c.key}
                      label={c.name}
                      detail={cash(c.value) + " · " + [...c.via].join(" + ")}
                      weight={c.value / total}
                    />
                  ))}
                </section>
                <section>
                  <h2>Sector allocation</h2>
                  <small>
                    Uses issuer classifications. Missing sectors use matching
                    securities where available. Unclassified includes residual
                    fund weights.
                  </small>
                  {sectors.map((s) => (
                    <Bar
                      key={s.name}
                      label={s.name}
                      weight={s.value / total}
                      flag={s.name === "Unclassified"}
                    />
                  ))}
                </section>
              </div>
            </>
          )}
        </>
      ) : (
        <section>
          Add a holding with a current price to see allocation and gain
          analysis.
        </section>
      )}
      <Benchmark data={data} markets={feed?.markets} />
    </div>
  );
}
