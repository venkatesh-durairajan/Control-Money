import { estimate } from "./estimates.mjs";
import { readStatement } from "./statement.mjs";
import { useEffect, useState, useRef } from "react";
import { day } from "./history.mjs";
import Income, { pretty } from "./Income";
import { fyYear, fyLabel, prior, rangeFor, within } from "./period.mjs";
export default function Dividends({ data, save, cash, busy, db, Field }) {
  const ids = data.assets.filter((a) => a.type !== "Metal").map((a) => a.id);
  const symbols = ids.join(",");
  const [feed, set] = useState(null),
    [entry, edit] = useState(null);
  const ledger = data.trades
    .filter((t) => t.action === "DRP")
    .sort((a, b) => b.date.localeCompare(a.date));
  const today = day(),
    start = fyYear(today);
  const [mode, choose] = useState(String(start));
  const [custom, change] = useState({ from: start + "-07-01", to: today });
  const earliest = [
    today,
    ...ledger.map((t) => t.date),
    ...(feed?.items || []).map((e) => e.ex),
  ].sort()[0];
  const range = rangeFor(mode, today, custom, earliest);
  const records = range ? ledger.filter((t) => within(t.date, range)) : [];
  const years = Array.from(
    { length: Math.max(5, start - fyYear(earliest) + 1) },
    (_, i) => start - i,
  );
  useEffect(() => {
    if (!db || !symbols) return;
    const c = new AbortController();
    set(null);
    async function load() {
      try {
        const {
          data: { session },
        } = await db.auth.getSession();
        const res = await fetch("/api/quotes?events=div&ids=" + symbols, {
          headers: { Authorization: "Bearer " + session.access_token },
          signal: c.signal,
        });
        if (!res.ok) throw Error();
        const result = await res.json();
        if (!c.signal.aborted) set(result);
      } catch {
        if (!c.signal.aborted) set({ missing: symbols.split(","), items: [] });
      }
    }
    load();
    return () => c.abort();
  }, [symbols, db]);
  async function submit(e) {
    e.preventDefault();
    const x = Object.fromEntries(new FormData(e.target));
    const t = {
      ...x,
      action: "DRP",
      amount: +x.amount,
      units: +x.units,
      price: +x.price,
      credit: +x.credit,
      balance: +x.balance,
      included: x.mode === "included",
      fee: 0,
      notes: x.mode === "included" ? "Already in holdings" : "DRP allocation",
    };
    if (
      !confirm(
        t.included
          ? "Save income without changing holdings?"
          : "Add " +
              t.units +
              " units to " +
              t.id +
              " and increase cost by " +
              cash(t.units * t.price) +
              "?",
      )
    )
      return;
    if (
      await save(
        { ...data, trades: [...data.trades, t] },
        "DRP statement recorded.",
      )
    ) {
      edit(null);
      if (!range || !within(t.date, range)) choose(String(fyYear(t.date)));
    }
  }
  const pdfInput = useRef(null);
  const [reading, read] = useState(false);
  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    read(true);
    try {
      edit({ ...(await readStatement(file, ids)), pdf: true });
    } catch {
      alert(
        "Could not identify fields. Use one unlocked text PDF under 12 MB and up to 12 pages, or record the statement manually.",
      );
    } finally {
      read(false);
    }
  }
  const stats = range ? estimate(data, feed, today, start, range) : null;
  const previous =
    range &&
    mode !== "all" &&
    range.from > prior(prior(prior(prior(today)))) &&
    !(feed?.short?.length || stats?.missing.length)
      ? estimate(data, feed, today, start, {
          from: prior(range.from),
          to: prior(range.to),
        })
      : null;
  const pending =
    stats?.items.filter(
      (e) => !ledger.some((t) => t.id === e.id && t.ex === e.ex),
    ) || [];
  return (
    <>
      <div className="line">
        <h2>
          {mode === "all"
            ? "All available dates"
            : mode === "rolling"
              ? "Last 12 months"
              : mode === "custom"
                ? "Custom dates"
                : fyLabel(mode) +
                  (Number(mode) === start ? " · Year to date" : "")}
          <small>
            {range
              ? pretty(range.from) + " – " + pretty(range.to) + " · Sydney"
              : ""}
          </small>
        </h2>
        <div className="actions">
          <input
            ref={pdfInput}
            type="file"
            hidden
            accept="application/pdf,.pdf"
            onChange={upload}
          />
          <button
            disabled={!ids.length || busy || reading}
            onClick={() => pdfInput.current.click()}
          >
            {reading ? "Reading…" : "Import DRP PDF"}
          </button>
          <button
            disabled={!ids.length || busy || reading}
            className="primary"
            onClick={() => edit({})}
          >
            Record statement
          </button>
        </div>
      </div>
      <div className="line">
        <div className="actions">
          <label>
            Dividend period
            <select value={mode} onChange={(e) => choose(e.target.value)}>
              {years.map((y) => (
                <option value={y} key={y}>
                  {fyLabel(y)}
                  {y === start ? " · Current" : ""}
                </option>
              ))}
              <option value="rolling">Last 12 months</option>
              <option value="all">All available dates</option>
              <option value="custom">Custom dates</option>
            </select>
          </label>
          {mode === "custom" &&
            ["from", "to"].map((k) => (
              <label key={k}>
                {k === "from" ? "From" : "To"}
                <input
                  type="date"
                  min="1900-01-01"
                  max={today}
                  value={custom[k]}
                  onChange={(e) => change({ ...custom, [k]: e.target.value })}
                />
              </label>
            ))}
        </div>
        <small>Australian financial year · 1 July to 30 June</small>
      </div>
      {!range ? (
        <p>Choose a valid date range ending on or before today.</p>
      ) : (
        <>
          <Income
            {...{
              range,
              stats,
              ledger,
              records,
              feed,
              today,
              cash,
              ids,
              mode,
              previous,
            }}
          />
          <section className="table">
            <h2>Confirmed statements</h2>
            {!records.length ? (
              "No confirmed statements in this period."
            ) : (
              <table>
                <thead>
                  <tr>
                    {[
                      "Payment / issue date",
                      "Ticker",
                      "Ex-date",
                      "Dividend",
                      "Units",
                      "Issue price",
                      "Reinvested",
                      "Credit",
                      "Closing balance",
                      "Holding update",
                      "",
                    ].map((n) => (
                      <th key={n}>{n}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {records.map((t) => (
                    <tr key={t.id + t.ex}>
                      <td>{t.date}</td>
                      <td>{t.id}</td>
                      <td>{t.ex}</td>
                      <td>{cash(t.amount)}</td>
                      <td>{t.units}</td>
                      <td>{t.price}</td>
                      <td>{cash(t.units * t.price)}</td>
                      <td>{cash(t.credit)}</td>
                      <td>{cash(t.balance)}</td>
                      <td>{t.included ? "Already included" : "Added"}</td>
                      <td>
                        <button
                          disabled={busy}
                          onClick={() =>
                            confirm(
                              "Remove statement and reverse any units added by this entry?",
                            ) &&
                            save({
                              ...data,
                              trades: data.trades.filter((r) => r !== t),
                            })
                          }
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <small>
              Financial year totals use the recorded payment or issue date.
              Income excludes franking credits. Carry-over balances can make the
              allocation differ from this dividend.
            </small>
          </section>
          <section className="table">
            <h2>Distributions to review · selected ex-dates</h2>
            <small>
              Yahoo Finance · AUD per unit. Verify eligibility and allocation
              against your statement. Opening balances do not establish past
              ownership.
            </small>
            {!ids.length ? (
              "Add an equity holding first."
            ) : !db ? (
              "Sign in to look up distributions."
            ) : !feed ? (
              "Checking distributions…"
            ) : (
              <>
                {!!feed.missing.length && (
                  <p>
                    Data unavailable for {feed.missing.join(", ")}. You can
                    still record a statement.
                  </p>
                )}
                {pending.length ? (
                  <table>
                    <thead>
                      <tr>
                        <th>Investment</th>
                        <th>Ex-date</th>
                        <th>AUD per unit</th>
                        <th>Est. units</th>
                        <th>Est. income</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {pending.map((e) => (
                        <tr key={e.id + e.ex}>
                          <td>{e.id}</td>
                          <td>{e.ex}</td>
                          <td>{e.rate}</td>
                          <td>{+e.units.toFixed(8)}</td>
                          <td>{cash(e.amount)}</td>
                          <td>
                            <button
                              onClick={() =>
                                edit({ id: e.id, ex: e.ex, estimate: e.amount })
                              }
                            >
                              Review
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  !feed.missing.length && "No outstanding distributions found."
                )}
              </>
            )}
          </section>
        </>
      )}
      {entry && (
        <div className="overlay">
          <section>
            <h2>Record DRP statement</h2>
            {entry.pdf && (
              <p>
                Review every extracted field against your statement. Fill any
                blanks. The PDF stays on this device.
              </p>
            )}
            {entry.estimate != null && (
              <p>
                Estimated income {cash(entry.estimate)}. Check the amount
                against your statement before confirming.
              </p>
            )}
            <form onSubmit={submit}>
              <label>
                Investment
                <select required name="id" defaultValue={entry.id || ""}>
                  <option disabled value="">
                    Select investment
                  </option>
                  {ids.map((id) => (
                    <option key={id}>{id}</option>
                  ))}
                </select>
              </label>
              <Field
                type="date"
                label="Ex-dividend date"
                name="ex"
                value={entry.ex}
                max={today}
              />
              <Field
                type="date"
                label="Payment / issue date"
                name="date"
                value={entry.date}
                max={today}
              />
              <Field
                label="Dividend before credits (AUD)"
                name="amount"
                value={
                  entry.amount ??
                  (entry.estimate > 0 ? entry.estimate.toFixed(2) : "")
                }
                min="0.01"
              />
              <Field label="Units allocated" name="units" value={entry.units} />
              <Field
                label="DRP issue price (0 if no units)"
                name="price"
                value={entry.price}
              />
              <Field
                label="Franking credit (AUD)"
                name="credit"
                value={entry.credit ?? (entry.pdf ? "" : 0)}
              />
              <Field
                label="Closing DRP balance (AUD)"
                name="balance"
                value={entry.balance ?? (entry.pdf ? "" : 0)}
              />
              <label style={{ gridColumn: "1/-1" }}>
                Are these units already counted?
                <select required name="mode" defaultValue="">
                  <option disabled value="">
                    Choose how to record
                  </option>
                  <option value="included">Yes · Record income only</option>
                  <option value="add">No · Add units and cost</option>
                </select>
              </label>
              <button type="button" onClick={() => edit(null)}>
                Cancel
              </button>
              <button className="primary" disabled={busy}>
                Confirm statement
              </button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
