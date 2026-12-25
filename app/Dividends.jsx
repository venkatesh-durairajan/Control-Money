import { estimate } from "./estimates.mjs";
import { readStatement } from "./statement.mjs";
import { useEffect, useState, useRef } from "react";
import { day } from "./history.mjs";
import { sum } from "./model.mjs";
export default function Dividends({ data, save, cash, busy, db, Field }) {
  const ids = data.assets.filter((a) => a.type !== "Metal").map((a) => a.id);
  const symbols = ids.join(",");
  const [feed, set] = useState(null),
    [entry, edit] = useState(null);
  const ledger = data.trades
    .filter((t) => t.action === "DRP")
    .sort((a, b) => b.date.localeCompare(a.date));
  const today = day(),
    start = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) < 7 ? 1 : 0);
  const fy = ledger.filter(
    (t) => t.date >= start + "-07-01" && t.date <= today,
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
    )
      edit(null);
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
  const stats = estimate(data, feed, today, start);
  const pending =
    stats?.items.filter(
      (e) => !ledger.some((t) => t.id === e.id && t.ex === e.ex),
    ) || [];
  return (
    <>
      <div className="line">
        <h2>
          Estimated dividends · FY {start}–{start + 1}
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
      <div className="metrics">
        {[
          ["Past 12 months", cash(stats?.annual)],
          ["FY to date", cash(stats?.fy)],
          [
            "Monthly average · 12 months",
            cash(stats ? stats.annual / 12 : null),
          ],
          [
            "Trailing equity yield",
            stats?.yield == null ? "—" : (stats.yield * 100).toFixed(2) + "%",
          ],
        ].map(([name, v]) => (
          <section key={name}>
            {name}
            <b>{v}</b>
          </section>
        ))}
      </div>
      <div style={{ marginBottom: 24 }}>
        {stats?.missing.length > 0 && (
          <strong>
            Partial estimates · missing {stats.missing.join(", ")}
          </strong>
        )}
        <small>
          {!stats
            ? feed || !db || !ids.length
              ? "Estimates unavailable. "
              : "Checking Yahoo Finance… "
            : ""}
          Estimates use units held before each ex-date, assuming opening units
          were held throughout. Yield uses current equity units and prices.
          Estimates can overlap confirmed statements. Do not add the two
          totals.
        </small>
      </div>
      <h2>
        Confirmed reinvestments · FY {start}–{start + 1}
      </h2>
      {fy.length > 0 && (
        <>
          <div className="metrics">
            {[
              ["Confirmed income", sum(fy.map((t) => t.amount))],
              ["Reinvested", sum(fy.map((t) => t.units * t.price))],
              ["Franking credits", sum(fy.map((t) => t.credit))],
              [
                "Monthly average · FY to date",
                sum(fy.map((t) => t.amount)) /
                  (((Number(today.slice(5, 7)) + 5) % 12) + 1),
              ],
            ].map(([k, v]) => (
              <section key={k}>
                {k}
                <b>{cash(v)}</b>
              </section>
            ))}
          </div>
        </>
      )}
      <section className="table">
        <h2>Confirmed statements</h2>
        {!ledger.length ? (
          "Record a DRP statement to start tracking income."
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
              {ledger.map((t) => (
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
          Financial year totals use the recorded payment or issue date. Income
          excludes franking credits. Carry-over balances can make the allocation
          differ from this dividend.
        </small>
      </section>
      <section className="table">
        <h2>Distributions to review · past year</h2>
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
                Data unavailable for {feed.missing.join(", ")}. You can still
                record a statement.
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
