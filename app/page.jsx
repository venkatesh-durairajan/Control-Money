"use client";
import Planner from "./Planner";
import { preset } from "./plan.mjs";
import { Target } from "lucide-react";
import Dividends from "./Dividends";
import { useState, useEffect, useRef } from "react";
import {
  ChartPie,
  Layers,
  ArrowLeftRight,
  Globe,
  Diamond,
  RefreshCw,
  Plus,
  Upload,
  Download,
  ChartNoAxesCombined,
  Pencil,
  Trash2,
  X,
  LogOut,
} from "lucide-react";
import { createClient } from "@supabase/supabase-js";
import { positions, summary, regions, sum, workbook } from "./model.mjs";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const db = url
  ? createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  : null;
const empty = { assets: [], trades: [] };
const nav = [
  "Overview",
  "Holdings",
  "Transactions",
  "Exposure",
  "Metals",
  "Dividends",
  "Planner",
];
const icons = [
  ChartPie,
  Layers,
  ArrowLeftRight,
  Globe,
  Diamond,
  ChartNoAxesCombined,
  Target,
];
const colors = [
  "#126957",
  "#68bb99",
  "#f1af51",
  "#7994de",
  "#bb83b6",
  "#accb56",
  "#ce9353",
  "#95a9bc",
];
const cash = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("en-AU", { style: "currency", currency: "AUD" });
const pct = (n) => (Number.isFinite(n) ? (100 * n).toFixed(2) + "%" : "—");
const tone = (n) => (n > 0 ? "up" : n < 0 ? "down" : "");
import { day as today, record, persist, quoted, complete } from "./history.mjs";
import Performance from "./Performance";
function Field({
  label,
  name,
  value,
  type = "number",
  optional = false,
  ...props
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        required={!optional}
        defaultValue={value ?? ""}
        {...(type === "number" ? { min: 0, step: "any" } : {})}
        {...props}
      />
    </label>
  );
}
export default function Home() {
  const [user, login] = useState(null);
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((_, s) =>
      login(s?.user?.id || null),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return <Portfolio key={user || "guest"} user={user} />;
}
function Portfolio({ user }) {
  const [data, set] = useState(empty),
    [ready, start] = useState(false),
    [page, go] = useState(0),
    [edit, open] = useState(null),
    [msg, say] = useState(""),
    [busy, wait] = useState(false);
  const file = useRef(),
    saved = useRef(null);
  useEffect(() => {
    if (preset(location.hash)) go(6);
    if (!db) {
      try {
        const d = JSON.parse(localStorage.getItem("portfolio") || "null");
        if (d) {
          positions(d);
          set(d);
        }
        start(true);
      } catch {
        say("Could not load browser data");
      }
      return;
    }
  }, []);
  const opened = useRef(false);
  useEffect(() => {
    if (ready && user && data.assets.length && !opened.current) {
      opened.current = true;
      refresh(true);
    }
  }, [ready, user]);
  useEffect(() => {
    if (!ready || !msg) return;
    const timer = setTimeout(
      () => say(""),
      /unavailable|failed/i.test(msg) ? 10000 : 3500,
    );
    return () => clearTimeout(timer);
  }, [ready, msg]);
  useEffect(() => {
    if (user)
      db.from("portfolios")
        .select("payload")
        .eq("owner", user)
        .maybeSingle()
        .then(({ data, error }) => {
          if (error) return say(error.message);
          saved.current = data?.payload || null;
          set(saved.current || empty);
          start(true);
        });
  }, [user]);
  async function save(d, note = "", capture = true) {
    try {
      positions(d);
      if (capture) d = record(d);
      wait(true);
      if (db) {
        d = await persist(db, user, saved.current, d);
        saved.current = d;
      } else localStorage.setItem("portfolio", JSON.stringify(d));
      set(d);
      open(null);
      say(note);
      return true;
    } catch (e) {
      alert(e.message);
    } finally {
      wait(false);
    }
  }
  async function upload(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const d = f.name.endsWith(".json")
        ? JSON.parse(await f.text())
        : await workbook(f, (await import("read-excel-file")).default);
      if (
        d.history !== undefined &&
        (!Array.isArray(d.history) ||
          d.history.some(
            (h) =>
              !h ||
              !/^\d{4}-\d{2}-\d{2}$/.test(h.date) ||
              !Number.isFinite(Date.parse(h.date)) ||
              !Number.isFinite(h.value) ||
              [h.cost, h.gain].some((n) => n != null && !Number.isFinite(n)),
          ))
      )
        throw Error("Invalid snapshot history");
      const rows = positions(d);
      if (
        confirm(
          "Import " +
            rows.length +
            " positions worth " +
            cash(summary(rows).value) +
            "? This replaces your current portfolio and its history.",
        )
      )
        await save(
          d,
          "Imported successfully. Prices reflect the saved snapshot.",
        );
    } catch (e) {
      alert("Import failed. " + e.message);
    }
  }
  async function refresh(auto = false) {
    if (!db || !user) return say("Sign in to refresh prices.");
    wait(true);
    say("");
    try {
      const {
        data: { session },
      } = await db.auth.getSession();
      if (session?.user.id !== user) throw Error();
      const res = await fetch(
        "/api/quotes?ids=" + data.assets.map((a) => a.id).join(","),
        {
          headers: { Authorization: "Bearer " + session.access_token },
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
        },
      );
      if (!res.ok) throw Error();
      const q = await res.json();
      const missed = data.assets.filter((a) => !q[a.id]).map((a) => a.id);
      const updated = quoted(data, q);
      const note = missed.length
        ? "Quotes unavailable for " +
          missed.join(", ") +
          ". Kept previous prices."
        : "Prices refreshed. Quotes may be delayed.";
      if (auto) {
        const next = complete(data, q) ? record(updated) : updated;
        if (
          next.history !== data.history &&
          JSON.stringify(next.history) !== JSON.stringify(data.history)
        ) {
          const stored = await persist(db, user, saved.current, {
            ...saved.current,
            history: next.history,
          });
          saved.current = stored;
          next.revision = stored.revision;
        }
        set(next);
        say(note);
      } else await save(updated, note, complete(data, q));
    } catch (e) {
      say(
        "Refresh failed. Reload to retry. " +
          (e.message?.includes("elsewhere") ? e.message : ""),
      );
    } finally {
      wait(false);
    }
  }
  function submit(e) {
    e.preventDefault();
    const x = Object.fromEntries(new FormData(e.target));
    const d = structuredClone(data);
    if (edit.trade)
      d.trades.push({ ...x, units: +x.units, price: +x.price, fee: +x.fee });
    else {
      const old = edit.id ? d.assets.find((a) => a.id === edit.id) : null;
      const a = {
        id: x.id.trim().toUpperCase(),
        name: x.name,
        type: x.type,
        units: +x.units,
        cost: x.cost === "" ? null : +x.cost,
        price: +x.price || null,
        source: "Manual",
        weights:
          x.type === "Metal" ? [] : regions.slice(0, 5).map((k) => +x[k]),
      };
      if (old) {
        if (old.price === a.price) a.source = old.source;
        Object.assign(old, a);
      } else d.assets.push(a);
    }
    save(d);
  }
  const rows = positions(data),
    { value, cost, gain, mix } = summary(rows);
  const missing = rows
    .filter((a) => a.units && a.gain == null)
    .map((a) => a.id);
  const list = page === 4 ? rows.filter((a) => a.type === "Metal") : rows;
  const allocation = rows
    .filter((a) => a.value)
    .sort((a, b) => b.value - a.value);
  let end = 0;
  const gradient = allocation
    .map(
      (a, i) =>
        colors[i % 8] +
        " " +
        end +
        "% " +
        (end += (100 * a.value) / value) +
        "%",
    )
    .join(",");
  if (!ready)
    return (
      <main className="welcome">
        <section>
          <strong>
            <ChartNoAxesCombined /> Control Money
          </strong>
          {db && !user && (
            <>
              <h1>Welcome back</h1>
              <div>
                Enter your invited email address to receive a secure sign-in
                link.
              </div>
            </>
          )}
          {db && !user ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                wait(true);
                say("");
                try {
                  const { error } = await db.auth.signInWithOtp({
                    email: e.target.email.value,
                    options: { shouldCreateUser: false },
                  });
                  say(error?.message || "Check your email for a sign-in link.");
                } catch {
                  say("Unable to send link. Please try again.");
                } finally {
                  wait(false);
                }
              }}
            >
              <Field type="email" label="Email" name="email" />
              <button className="primary" disabled={busy}>
                {busy ? "Sending…" : "Send sign-in link"}
              </button>
            </form>
          ) : (
            "Loading portfolio…"
          )}
          <div role="status">{msg}</div>
        </section>
      </main>
    );
  return (
    <>
      <header>
        <strong>
          <ChartNoAxesCombined />
          Control Money
        </strong>
        <nav>
          {nav.map((n, i) => {
            const Icon = icons[i];
            return (
              <button
                key={n}
                className={page === i ? "active" : ""}
                onClick={() => go(i)}
              >
                <Icon />
                {n}
              </button>
            );
          })}
        </nav>
        <small>{user ? "Private account" : "This browser only"} · AUD</small>
        {user && (
          <button
            aria-label="Sign out"
            onClick={async () => {
              await db.auth.signOut();
              location.reload();
            }}
          >
            <LogOut />
          </button>
        )}
      </header>
      <main>
        <div className="line">
          <h1>{page ? nav[page] : "Portfolio overview"}</h1>
          <div className="actions">
            <input
              hidden
              ref={file}
              type="file"
              accept=".xlsx,.json"
              onChange={upload}
            />
            <button disabled={busy} onClick={() => file.current.click()}>
              <Upload />
              Import
            </button>
            <a
              download="portfolio.json"
              href={
                "data:application/json;charset=utf-8," +
                encodeURIComponent(JSON.stringify(data))
              }
            >
              <Download />
              Backup
            </a>
            <button disabled={busy || !rows.length} onClick={() => refresh()}>
              <RefreshCw />
              {busy ? "Working…" : "Refresh"}
            </button>
            <button
              className="primary"
              onClick={() =>
                open(
                  page === 2
                    ? { trade: true }
                    : { type: page === 4 ? "Metal" : "ETF" },
                )
              }
              disabled={page === 2 && !rows.length}
            >
              <Plus />
              {page === 2 ? "Record trade" : "Add holding"}
            </button>
          </div>
        </div>
        {msg && (
          <p className="notice" role="status">
            {msg}
            <button aria-label="Dismiss" onClick={() => say("")}>
              <X />
            </button>
          </p>
        )}
        {!!missing.length && (
          <small>Partial totals · Check highlighted fields in Holdings.</small>
        )}
        {!rows.length && (
          <section>
            <h2>Start your portfolio</h2>Import your Investment Portfolio
            Dashboard (.xlsx) or add an opening holding.{" "}
            {!db &&
              "Save a backup before switching browsers or clearing site data."}
          </section>
        )}
        {page === 0 && (
          <div className="metrics">
            {[
              ["Portfolio value", cash(value)],
              ["Known cost", cash(cost)],
              [
                "Unrealised gain",
                rows.some((a) => a.units && a.gain != null) ? cash(gain) : "—",
              ],
              ["Return on cost", cost ? pct(gain / cost) : "—"],
            ].map(([k, v], i) => (
              <section key={k}>
                {k}
                <b className={i > 1 ? tone(gain) : ""}>{v}</b>
              </section>
            ))}
          </div>
        )}
        {page === 0 && <Performance history={data.history} cash={cash} />}
        {(page === 0 || page === 3) && value > 0 && (
          <div className="charts">
            <section>
              <h2>Holdings mix</h2>
              <div className="mix">
                <div
                  className="ring"
                  style={{ background: "conic-gradient(" + gradient + ")" }}
                >
                  <strong>
                    {allocation.length}
                    <small>Positions</small>
                  </strong>
                </div>
                <div>
                  {allocation.map((a, i) => (
                    <div className="key" key={a.id}>
                      <i style={{ background: colors[i % 8] }} />
                      {a.id}
                      <span>{pct(a.value / value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
            <section>
              <h2>Regional exposure</h2>
              {mix
                .filter((m) => m.value > 0.001)
                .map((m) => (
                  <div className="bar" key={m.name}>
                    {m.name}
                    <div>
                      <div style={{ width: (100 * m.value) / value + "%" }} />
                    </div>
                    {pct(m.value / value)}
                  </div>
                ))}
            </section>
          </div>
        )}
        {page === 6 ? (
          <Planner {...{ rows, data, save, db, busy, cash }} />
        ) : page === 5 ? (
          <Dividends {...{ data, save, cash, busy, db, Field }} />
        ) : (
          <section className="table">
            <h2>
              {page === 2
                ? "Trade history"
                : page === 4
                  ? "Depository metals · " +
                    cash(sum(list.map((a) => a.value || 0)))
                  : page === 3
                    ? "Regional weights (%)"
                    : "All holdings"}
            </h2>
            {page === 2 ? (
              <table>
                <thead>
                  <tr>
                    {[
                      "Date",
                      "Ticker",
                      "Action",
                      "Units",
                      "Price",
                      "Fee",
                      "Net cash",
                      "Notes",
                      "",
                    ].map((n) => (
                      <th key={n}>{n}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.trades.map((t, i) => (
                    <tr key={i}>
                      <td>{t.date}</td>
                      <td>{t.id}</td>
                      <td>{t.action}</td>
                      <td>{t.units}</td>
                      <td>{cash(t.price)}</td>
                      <td>{cash(t.fee)}</td>
                      <td>
                        {cash(
                          (t.action === "DRP"
                            ? 0
                            : t.action === "Buy"
                              ? -1
                              : 1) *
                            t.units *
                            t.price -
                            t.fee,
                        )}
                      </td>
                      <td>{t.notes}</td>
                      <td>
                        <button
                          disabled={busy}
                          onClick={() =>
                            confirm("Remove trade?") &&
                            save({
                              ...data,
                              trades: data.trades.filter((x) => x !== t),
                            })
                          }
                        >
                          <Trash2 />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table>
                <thead>
                  <tr>
                    {[
                      "Investment",
                      ...(page === 3
                        ? regions.slice(0, 5)
                        : [
                            "Units",
                            "Unit price",
                            "Cost",
                            "Value",
                            "Gain",
                            "Return",
                            "Weight",
                          ]),
                      "",
                    ].map((n) => (
                      <th key={n}>{n}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <strong>{a.id}</strong>
                        <small>{a.name}</small>
                        {a.type === "Employee Shares" && (
                          <small>Employee Shares</small>
                        )}
                        {a.units > 0 && a.value == null && (
                          <small className="down">Price missing</small>
                        )}
                        {a.units > 0 && a.cost == null && (
                          <>
                            <small className="down">Opening cost missing</small>
                            {a.type !== "Metal" && (
                              <button
                                disabled={busy}
                                className="award"
                                onClick={() =>
                                  confirm(
                                    "Record " +
                                      a.id +
                                      " as employee shares with A$0 opening cost?",
                                  ) &&
                                  save(
                                    {
                                      ...data,
                                      assets: data.assets.map((x) =>
                                        x.id === a.id
                                          ? {
                                              ...x,
                                              type: "Employee Shares",
                                              cost: 0,
                                            }
                                          : x,
                                      ),
                                    },
                                    "Employee shares saved.",
                                  )
                                }
                              >
                                Set A$0 employee cost
                              </button>
                            )}
                          </>
                        )}
                      </td>
                      {page === 3 ? (
                        regions
                          .slice(0, 5)
                          .map((k, i) => <td key={k}>{a.weights[i] ?? "—"}</td>)
                      ) : (
                        <>
                          <td>
                            {+a.units.toFixed(8)}
                            {a.type === "Metal" ? " oz" : ""}
                          </td>
                          <td>
                            {cash(a.price)}
                            <small>{a.source}</small>
                          </td>
                          <td>{cash(a.cost)}</td>
                          <td>
                            <strong>{cash(a.value)}</strong>
                          </td>
                          <td className={tone(a.gain)}>{cash(a.gain)}</td>
                          <td className={tone(a.gain)}>
                            {a.cost && a.gain != null
                              ? pct(a.gain / a.cost)
                              : "—"}
                          </td>
                          <td>
                            {a.value != null ? pct(a.value / value) : "—"}
                          </td>
                        </>
                      )}
                      <td>
                        <button
                          aria-label={"Edit " + a.id}
                          onClick={() =>
                            open(data.assets.find((x) => x.id === a.id))
                          }
                        >
                          <Pencil />
                        </button>
                        <button
                          aria-label={"Delete " + a.id}
                          disabled={busy}
                          onClick={() =>
                            confirm(
                              "Remove " +
                                a.id +
                                "? Remove linked trades first.",
                            ) &&
                            save({
                              ...data,
                              assets: data.assets.filter((x) => x.id !== a.id),
                            })
                          }
                        >
                          <Trash2 />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}
        <small>
          All amounts in AUD · Quotes may be delayed · Refresh requests ticker
          symbols only · Backups contain private data
        </small>
      </main>
      {edit && (
        <div className="overlay">
          <section>
            <div className="line">
              <h2>
                {edit.trade
                  ? "Record trade"
                  : edit.id
                    ? "Edit opening position"
                    : "New holding"}
              </h2>
              <button onClick={() => open(null)}>
                <X />
              </button>
            </div>
            <form onSubmit={submit}>
              {edit.trade ? (
                <>
                  <Field
                    type="date"
                    label="Trade date"
                    name="date"
                    value={today()}
                    max={today()}
                  />
                  <label>
                    Investment
                    <select name="id">
                      {rows.map((a) => (
                        <option key={a.id}>{a.id}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Action
                    <select name="action">
                      <option>Buy</option>
                      <option>Sell</option>
                    </select>
                  </label>
                  <Field label="Units" name="units" min="0.00000001" />
                  <Field label="Unit price" name="price" min="0.00000001" />
                  <Field label="Brokerage" name="fee" value={0} />
                  <Field label="Notes" type="text" name="notes" optional />
                </>
              ) : (
                <>
                  <Field
                    label="Ticker or GOLD / SILVER"
                    type="text"
                    name="id"
                    value={edit.id}
                    readOnly={!!edit.id}
                  />
                  <Field
                    label="Name"
                    type="text"
                    name="name"
                    value={edit.name}
                  />
                  <label>
                    Asset type
                    <select name="type" defaultValue={edit.type}>
                      {["ETF", "Share", "Employee Shares", "Metal"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <Field
                    label="Opening units or oz"
                    name="units"
                    value={edit.units}
                  />
                  <Field
                    label="Opening cost (0 if free, blank if unknown)"
                    name="cost"
                    value={edit.cost}
                    optional
                  />
                  <Field
                    label="Latest price per unit or oz"
                    name="price"
                    value={edit.price}
                    optional
                  />
                  {regions.slice(0, 5).map((k, i) => (
                    <Field
                      key={k}
                      label={k + " % (equities)"}
                      name={k}
                      value={edit.weights?.[i] || 0}
                    />
                  ))}
                </>
              )}
              <button className="primary" disabled={busy}>
                Save
              </button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}
