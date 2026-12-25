import Calendar from "./Calendar";
import { estimate } from "./estimates.mjs";
import { readStatement } from "./statement.mjs";
import { useEffect, useState, useRef } from "react";
import { day } from "./history.mjs";
import Income, { pretty } from "./Income";
import { firstYear, prior, rangeFor, within } from "./period.mjs";
export default function Dividends({ data, save, cash, busy, db, Field }) {
  const ids = data.assets.filter((a) => a.type !== "Metal").map((a) => a.id);
  const symbols = ids.join(",");
  const [feed, set] = useState(null),
    [entry, edit] = useState(null);
  const ledger = data.trades
    .filter((t) => t.action === "DRP")
    .sort((a, b) => b.date.localeCompare(a.date));
  const today = day();
  const start = Number(today.slice(0, 4));
  const [mode, choose] = useState(String(Math.max(start, firstYear)));
  const range = rangeFor(mode, today);
  const records = range ? ledger.filter((t) => within(t.date, range)) : [];
  const years = Array.from(
    { length: start - firstYear + 1 },
    (_, i) => start - i,
  );
  useEffect(() => {
    if (start < firstYear || !db || !symbols) return;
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
  }, [symbols, db, start]);
  async function submit(e) {
    e.preventDefault();
    const x = Object.fromEntries(new FormData(e.target));
    if (!x.date || x.date < firstYear + "-01-01" || x.date > today) return;
    if (ledger.some((t) => t.id === x.id && t.ex === x.ex))
      return alert(
        "This distribution is already recorded for this investment and ex-date.",
      );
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
      if (!range || !within(t.date, range)) choose(t.date.slice(0, 4));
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
  const calendar = <Calendar {...{ data, save, ids, today, cash, busy }} />;
  const previewOnly = start < firstYear;
  const stats = range ? estimate(data, feed, today, start, range) : null;
  const previous =
    range &&
    Number(mode) > firstYear &&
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
      {calendar}
      <div className="line">
        {previewOnly ? (
          <h2>Dividend statements</h2>
        ) : (
          <h2>
            {mode}
            {Number(mode) === start ? " · Year to date" : ""}
            <small>
              {range
                ? pretty(range.from) + " – " + pretty(range.to) + " · Sydney"
                : ""}
            </small>
          </h2>
        )}
        <div className="actions">
          <input
            ref={pdfInput}
            type="file"
            hidden
            accept="application/pdf,.pdf"
            onChange={upload}
          />
          <button
            className="primary"
            disabled={busy || reading}
            onClick={() => pdfInput.current.click()}
          >
            {reading ? "Reading…" : "Import DRP PDF"}
          </button>
          {!previewOnly && (
            <button
              disabled={!ids.length || busy || reading}
              onClick={() => edit({})}
            >
              Record statement
            </button>
          )}
        </div>
      </div>
      {previewOnly ? (
        <section>
          <h2>Dividend tracking starts 1 January {firstYear}</h2>
          <small>
            You can preview a DRP PDF now. Nothing is saved. Import it again
            once tracking starts for payments dated 1 January {firstYear} or
            later.
          </small>
        </section>
      ) : (
        <>
          <div className="line">
            <div className="actions">
              <label>
                Dividend period
                <select value={mode} onChange={(e) => choose(e.target.value)}>
                  {years.map((y) => (
                    <option value={y} key={y}>
                      {y}
                      {y === start ? " · Current" : ""}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <small>Calendar year · 1 January to 31 December</small>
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
                  Calendar year totals use the recorded payment or issue date.
                  Income excludes franking credits. Carry-over balances can make
                  the allocation differ from this dividend.
                </small>
              </section>
              <section className="table">
                <h2>Distributions to review · selected ex-dates</h2>
                <small>
                  Yahoo Finance · AUD per unit. Verify eligibility and
                  allocation against your statement. Opening balances do not
                  establish past ownership.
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
                                    edit({
                                      id: e.id,
                                      ex: e.ex,
                                      estimate: e.amount,
                                    })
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
                      !feed.missing.length &&
                      "No outstanding distributions found."
                    )}
                  </>
                )}
              </section>
            </>
          )}
        </>
      )}
      {entry && (
        <div className="overlay">
          <section>
            <h2>
              {previewOnly ? "DRP statement preview" : "Record DRP statement"}
            </h2>
            {previewOnly ? (
              <p>
                Preview only. No income or units will be saved. The PDF stays on
                this device.
              </p>
            ) : (
              entry.pdf && (
                <p>
                  Review every extracted field against your statement. Fill any
                  blanks. The PDF stays on this device.
                </p>
              )
            )}
            {entry.estimate != null && (
              <p>
                Estimated income {cash(entry.estimate)}. Check the amount
                against your statement before confirming.
              </p>
            )}
            {previewOnly ? (
              <>
                {Object.entries({
                  id: "Investment",
                  ex: "Ex-dividend date",
                  date: "Payment / issue date",
                  amount: "Dividend (AUD)",
                  units: "Units allocated",
                  price: "Issue price (AUD)",
                  credit: "Franking credit (AUD)",
                  balance: "Closing balance (AUD)",
                }).map(([key, label]) => (
                  <div className="line" key={key}>
                    <span>{label}</span>
                    <b>{entry[key] ?? "Not detected"}</b>
                  </div>
                ))}
                <button onClick={() => edit(null)}>Close preview</button>
              </>
            ) : (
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
                  min={firstYear + "-01-01"}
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
                <Field
                  label="Units allocated"
                  name="units"
                  value={entry.units}
                />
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
            )}
          </section>
        </div>
      )}
    </>
  );
}
