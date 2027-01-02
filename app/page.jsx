"use client";
import { automaticFee, lookupFee, issuerFee } from "./fees.mjs";
import { Help, MarketRow } from "./Help";
import Yearly from "./Yearly";
import { attribution } from "./attribution.mjs";
import Insights from "./Insights";
import { groups, groupOf, holdingGroups } from "./groups.mjs";
import { Gate, Security } from "./Security";
import Reports from "./Reports";
import Planner from "./Planner";
import Dividends from "./Dividends";
import { useState, useEffect, useRef, useMemo } from "react";
import {
  ChartColumn,
  FileText,
  Target,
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
import baseline from "./regions.json";
import { upgradeExposure, regionalReview, automaticMix, weights, names, labels, breakdown, tracked } from "./exposure.mjs";
import { preset, validWeights, funds } from "./plan.mjs";
import { holdingRemoval, positions, summary, sum, workbook } from "./model.mjs";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
import Login from "./Login";
const browser = typeof window !== "undefined";
const callback = new URLSearchParams(browser ? location.hash.slice(1) : "");
const recovering = callback.get("type") === "recovery";
const expired = callback.has("error");
const storage = browser
  ? {
      getItem(key) {
        return sessionStorage.getItem(key) ?? localStorage.getItem(key);
      },
      setItem(key, value) {
        const remember = localStorage.getItem("cm-remember") === "yes";
        (remember ? sessionStorage : localStorage).removeItem(key);
        (remember ? localStorage : sessionStorage).setItem(key, value);
      },
      removeItem(key) {
        sessionStorage.removeItem(key);
        localStorage.removeItem(key);
      },
    }
  : undefined;
const db = url
  ? createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      auth: { storage, storageKey: "cm-password-session" },
    })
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
  "Reports",
  "Insights",
];
const icons = [
  ChartPie,
  Layers,
  ArrowLeftRight,
  Globe,
  Diamond,
  ChartNoAxesCombined,
  Target,
  FileText,
  ChartColumn,
];
const colors = [
  "#116859", "#69c6a6", "#f5b75c", "#89a7ef", "#cf91bd", "#b9d565",
  "#e6855b", "#829aad", "#744da4", "#379cc0", "#c24a66", "#566b35",
  "#ecce87",
];
const formatCash = (n) =>
  n == null
    ? "—"
    : n.toLocaleString("en-AU", { style: "currency", currency: "AUD" });
const pct = (n) => (Number.isFinite(n) ? (100 * n).toFixed(2) + "%" : "—");
const tone = (n) => (n > 0 ? "up" : n < 0 ? "down" : "");
import { day as today, record, persist, refreshPortfolio, withName } from "./history.mjs";
import { asxMovement, comparableHistory, dailySummary, openingCagr } from "./dashboard.mjs";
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
function HoldingEntry({ edit }) {
  const [buy, setBuy] = useState(!edit.id && edit.type !== "Metal");
  return (
    <>
      {!edit.id && (
        <label>
          Entry type
          <select name="entry" value={buy ? "buy" : "opening"}
            onChange={e => setBuy(e.target.value === "buy")}>
            <option value="buy">New purchase</option>
            <option value="opening">Opening balance</option>
          </select>
        </label>
      )}
      {buy ? (
        <PurchaseFields />
      ) : (
        <>
          <small>Only include units already owned before your recorded trades.
            This balance creates no transaction.</small>
          <OpeningFields edit={edit} />
          <Field label="Purchase date (optional)" type="date" name="purchaseDate"
            value={edit.purchaseDate} max={today()} optional />
          <small>Estimated opening CAGR treats all opening units as bought on this date.
            It uses the latest price after at least one year and excludes later trades and dividends.
            Approximate dates give approximate results.</small>
        </>
      )}
    </>
  );
}

function PurchaseFields() {
  const [units, setUnits] = useState("");
  const [price, setPrice] = useState("");
  const [fee, setFee] = useState("0");
  return (
    <>
      <small>Saving creates one Buy in Transactions. Edit it there if needed.</small>
      <Field label="Purchase date" name="purchaseDate" type="date" value={today()} max={today()} />
      <Field label="Units or oz" name="units" min="0.00000001"
        onChange={e => setUnits(e.target.value)} />
      <Field label="Purchase price per unit or oz" name="purchasePrice" min="0.00000001"
        onChange={e => setPrice(e.target.value)} />
      <Field label="Brokerage" name="openingFee" value={0}
        onChange={e => setFee(e.target.value)} />
      <output>Total cost including brokerage{" "}
        {units && price ? formatCash(units * price + Number(fee)) : "—"}
      </output>
    </>
  );
}

function OpeningFields({ edit }) {
  const [units, setUnits] = useState(edit.units ?? "");
  const [price, setPrice] = useState(edit.purchasePrice ?? "");
  const [fee, setFee] = useState(edit.openingFee ?? 0);
  const [manual, setManual] = useState(edit.cost ?? "");
  const automatic = price !== "";
  const total = units === "" ? "" : (Number(units) * Number(price) + Number(fee)).toFixed(2);

  return (
    <>
      <Field label="Opening units or oz" name="units" value={edit.units}
        onChange={(e) => setUnits(e.target.value)} />
      <Field label="Purchase price per unit or oz" name="purchasePrice"
        value={edit.purchasePrice} optional={Number(fee) === 0}
        onChange={(e) => setPrice(e.target.value)} />
      <Field label="Brokerage" name="openingFee" value={edit.openingFee ?? (edit.id ? "" : 0)}
        optional onChange={(e) => setFee(e.target.value)} />
      <small>
        {edit.id && edit.purchasePrice == null && edit.units > 0 && edit.cost != null && (
          <strong>Saved average including any fees: {formatCash(edit.cost / edit.units)} per
            {edit.type === "Metal" ? " oz" : " unit"}. Original price and brokerage were saved only as a total. </strong>
        )}
        Enter a purchase price to calculate opening cost including brokerage.
        Clear both price and brokerage to enter the total directly.
      </small>
      {automatic ? (
        <label>
          Opening cost (calculated)
          <input name="cost" value={total} readOnly />
        </label>
      ) : (
        <Field label="Opening cost (0 if free, blank if unknown)"
          name="cost" value={manual} optional onChange={(e) => setManual(e.target.value)} />
      )}
    </>
  );
}

export default function Home() {
  const [user, login] = useState(undefined);
  const [recovery, setRecovery] = useState(recovering);
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      if (event === "SIGNED_OUT" || (event === "INITIAL_SESSION" && !session))
        setRecovery(false);
      login(session?.user?.id || null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  if (db && user === undefined)
    return <main className="welcome">Loading…</main>;
  if (user)
    return (
      <Gate key={user} auth={db.auth}>
        {recovery ? (
          <Login auth={db.auth} recovery done={() => setRecovery(false)} />
        ) : (
          <Portfolio user={user} />
        )}
      </Gate>
    );
  if (db)
    return (
      <Login
        key={recovery ? "reset" : "login"}
        auth={db.auth}
        recovery={recovery}
        expired={expired}
        done={() => setRecovery(false)}
      />
    );
  return <Portfolio key={user || "guest"} user={user} />;
}
function DailyChange({ result, cash }) {
  return (
    <td data-label="Daily gain/loss" className={tone(result?.gain)}>
      {result ? cash(result.gain) : "—"}
      {result && <small style={{ color: "inherit" }}>{pct(result.rate)}</small>}
    </td>
  );
}

function Portfolio({ user }) {
  const [quotes, setQuotes] = useState({});
  const [privacy, hide] = useState(false);
  const [byGroup, setByGroup] = useState(false);
  const [selected, select] = useState(null);
  const [hover, preview] = useState(null);
  const cash = privacy ? () => "••••" : formatCash;
  const [data, set] = useState(empty),
    [ready, start] = useState(false),
    [page, go] = useState(0),
    [edit, open] = useState(null),
    [msg, say] = useState(""),
    [busy, wait] = useState(false);
  const ticker = edit?.id || edit?.ticker;
  const feeId = edit?.type === "ETF" && ticker && /^[A-Z0-9-]{1,14}$/.test(ticker)
    && !issuerFee(ticker) ? ticker : null;
  const feeRequest = useRef(null);
  const [foundFee, setFoundFee] = useState(null);
  function requestFee(id) {
    if (feeRequest.current?.id !== id)
      feeRequest.current = { id, pending: lookupFee(id) };
    return feeRequest.current.pending;
  }
  useEffect(() => {
    setFoundFee(null);
    feeRequest.current = null;
    if (!feeId) return;
    let active = true;
    const timer = setTimeout(async () => {
      const rate = await requestFee(feeId);
      if (active) setFoundFee({ id: feeId, rate });
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [feeId]);
  const feeResult = feeId && foundFee?.id === feeId ? foundFee : null;
  const suggestedFee = automaticFee({ id: ticker, directoryFee: feeResult?.rate ?? edit?.directoryFee });
  const [regions, setRegions] = useState(baseline);
  useEffect(() => {
    if (!ready) return;
    const update = () => fetch("/api/regions").then(r => {
      if (r.ok) return r.json().then(setRegions);
    }).catch(() => {});
    update();
    const timer = setInterval(update, 86400000);
    return () => clearInterval(timer);
  }, [ready]);
  const file = useRef(),
    saved = useRef(null);
  useEffect(() => {
    if (preset(location.hash)) go(6);
    if (!db) {
      try {
        const d = JSON.parse(localStorage.getItem("portfolio") || "null");
        if (d) {
          positions(d);
          set(upgradeExposure(d));
        }
        start(true);
      } catch {
        say("Could not load browser data");
      }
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
          set(upgradeExposure(saved.current || empty));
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
      set(upgradeExposure(d));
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
    if (busy || !saved.current) return;
    const base = saved.current;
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
      if (base !== saved.current)
        return say("Portfolio updated. Refresh again for new prices.");
      const { stored, view, missed, conflict } = await refreshPortfolio(
        db,
        user,
        base,
        data,
        q,
        auto,
      );
      saved.current = stored;
      set(upgradeExposure(view));
      setQuotes(conflict ? {} : q);
      if (conflict)
        return say("Latest portfolio loaded. Refresh again for new prices.");
      say(
        missed.length
          ? "Kept current prices for " +
              missed.join(", ") +
              ". Quotes unavailable or recently changed."
          : "Prices refreshed. Quotes may be delayed.",
      );
    } catch (e) {
      say(
        "Refresh failed. Reload to retry. " +
          (e.message?.includes("elsewhere") ? e.message : ""),
      );
    } finally {
      wait(false);
    }
  }
  // Share the ticker lookup with Save, including while it is in flight.
  const lookup = useRef(null);
  function holdingQuote(form, id) {
    if (lookup.current?.form === form && lookup.current.id === id &&
        Date.now() - lookup.current.time < 60000) return lookup.current.request;
    const request = (async () => {
      const { data: { session } } = await db.auth.getSession();
      if (session?.user.id !== user) throw Error();
      const res = await fetch("/api/quotes?ids=" + id, {
        headers: { Authorization: "Bearer " + session.access_token },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw Error();
      return (await res.json())[id];
    })();
    lookup.current = { form, id, request, time: Date.now() };
    return request;
  }

  async function suggestName(input) {
    const form = input.form;
    const field = form.elements.namedItem("name");
    const id = input.value.trim().toUpperCase().replace(/\.AX$/, "");
    if (!db || edit.id || !/^[A-Z0-9-]{1,14}$/.test(id) ||
        ["GOLD", "SILVER"].includes(id)) return;
    const original = field.value;
    const quote = await holdingQuote(form, id).catch(() => null);
    if (quote?.name && form.isConnected && field.value === original &&
        input.value.trim().toUpperCase().replace(/\.AX$/, "") === id) {
      field.value = quote.name;
      field.dataset.suggested = quote.name;
    }
  }

  async function submit(e) {
    e.preventDefault();
    const x = Object.fromEntries(new FormData(e.target));
    let d = structuredClone(data);
    let note = "";
    if (edit.trade) {
      const trade = { ...x, units: +x.units, price: +x.price, fee: +x.fee };
      if (edit.index == null) d.trades.push(trade);
      else {
        if (data.trades[edit.index] !== edit.original)
          return alert("Trade history changed. Close and reopen this trade.");
        Object.assign(d.trades[edit.index], trade);
      }
    } else {
      const old = edit.id ? d.assets.find((a) => a.id === edit.id) : null;
      const buy = !edit.id && x.entry === "buy";
      const a = {
        id: x.id.trim().toUpperCase().replace(/\.AX$/, ""),
        name: x.name,
        type: x.type,
        group: x.group,
        managementFee: x.type === "ETF" && x.managementFee ? +x.managementFee : null,
        units: buy ? 0 : +x.units,
        purchaseDate: buy ? null : x.purchaseDate || null,
        purchasePrice: buy || x.purchasePrice === "" ? null : +x.purchasePrice,
        openingFee: buy || x.purchasePrice === "" ? null : +x.openingFee,
        cost: buy ? 0 : x.cost === "" ? null : +x.cost,
        price: +x.price || null,
        source: "Manual",
        weights: old?.weights || [],
      };
      if (!/^[A-Z0-9-]{1,14}$/.test(a.id))
        return alert("Enter a valid ticker.");
      if (!edit.id && d.assets.some(asset => asset.id === a.id))
        return alert("This holding already exists. Use Transactions → Record trade for another purchase.");
      if (buy) {
        if (!x.purchaseDate || x.purchaseDate > today())
          return alert("Choose a purchase date no later than today.");
        d.trades.push({
          id: a.id, action: "Buy", date: x.purchaseDate, units: +x.units,
          price: +x.purchasePrice, fee: +x.openingFee, notes: "",
        });
        note = a.id + " added. Buy saved in Transactions.";
      }
      const split = names.map((k) => +x[k]);
      if (a.type !== "Metal" && !automatic[a.id] && (edit.id || sum(split) > 0)) {
        if (
          sum(split) > 100.000001 ||
          (funds.includes(a.id) && !validWeights(split))
        )
          return alert(
            "Weights cannot exceed 100%. EXUS and BEMG need a full 100% split.",
          );
        a.autoRegions = false;
        d.plan = { ...d.plan, mix: { ...d.plan?.mix, [a.id]: split } };
      }
      a.directoryFee = null;
      if (a.type === "ETF" && !issuerFee(a.id)) {
        wait(true);
        try {
          a.directoryFee = (await requestFee(a.id)) ?? old?.directoryFee ?? null;
        } finally {
          wait(false);
        }
      }
      if (!old && db && (!a.price || a.type !== "Metal")) {
        wait(true);
        try {
          const quote = await holdingQuote(e.target, a.id);
          if (!quote?.price) throw Error();
          a.name = withName(a, quote).name;
          if (!a.price) {
            a.price = quote.price;
            a.source = quote.source;
          }
        } catch {
          note = "Quote unavailable for " + a.id + ". Use Refresh to retry.";
        } finally {
          wait(false);
        }
      }
      if (!a.name.trim()) a.name = a.id;
      if (!a.price) a.source = "Quote unavailable";
      if (old) {
        if (old.price === a.price) a.source = old.source;
        Object.assign(old, a);
      } else d.assets.push(a);
    }
    await save(d, note);
  }
  const automatic = automaticMix(data.assets, data.plan?.mix, regions);
  const review = page === 3 ? regionalReview(data) : null;
  const effective = { ...data.plan?.mix, ...automatic };
  const rows = positions(data),
    { value, cost, gain, mix } = summary(rows, effective);
  const { sorted, owned, watch } = tracked(rows);
  const targets = validWeights(data.plan?.targets || [])
    ? data.plan.targets
    : null;
  const missing = rows
    .filter((a) => a.units && a.gain == null)
    .map((a) => a.id);
  const list = page === 4 ? rows.filter((a) => a.type === "Metal") : rows;
  const grouped = page === 0 || page === 1;
  const sections = grouped
    ? holdingGroups(list)
    : [{ name: null, members: list }];
  function removeHolding(id) {
    const { blocked, next, buy } = holdingRemoval(data, id);
    if (blocked) return alert(blocked);
    const message = buy
      ? `Delete ${id} and its linked Buy on ${buy.date} (${buy.units} units at ${cash(buy.price)} each, brokerage ${cash(buy.fee)})?\n\nOnly do this for a mistaken entry. This cannot be undone.`
      : `Delete ${id} and its opening balance? This cannot be undone.`;
    if (confirm(message)) save(next, id + (buy ? " and linked Buy removed." : " removed."));
  }
  function moveHolding(id, group) {
    const assets = data.assets.map((a) => (a.id === id ? { ...a, group } : a));
    return save({ ...data, assets }, id + " moved to " + group + ".", false);
  }

  const date = today();
  const { history, missing: missingDates } = useMemo(() => comparableHistory(data), [data]);
  const returns = useMemo(() => attribution({ ...data, history }, date), [data, history, date]);
  const overlaps = page === 2 ? data.assets.filter(a => {
    if (!a.units) return false;
    const buys = data.trades.filter(t => t.id === a.id && t.action === "Buy");
    return buys.length && Math.abs(buys.reduce((n, t) => n + t.units, 0) - a.units) < 0.00011;
  }) : [];
  const movement = asxMovement(rows, quotes);
  const { daily, changes } = useMemo(() => dailySummary(data, date), [data, date]);
  const entries = byGroup
    ? holdingGroups(rows).map(({ name, value, partial }) => ({
        id: name, value, partial,
      }))
    : sorted;
  const active = entries.find(a => a.id === (hover ?? selected));
  const share = a => a.units === 0 ? "0.00%" : pct(a.value == null ? null : a.value / value);
  const shade = i => byGroup ? (entries[i].id === "Core" ? colors[0] : colors[2])
    : colors[i] ?? "hsl(" + (i * 137.508 % 360) + " 55% 58%)";
  function interaction(id) {
    return {
      onMouseEnter: () => preview(id),
      onMouseLeave: () => preview(null),
      onClick: () => { preview(null); select(selected === id ? null : id); },
    };
  }
  const estimates = new Map(data.assets.map(a => [a.id, openingCagr(a, date)]));
  const complete = owned > 0 && rows.every(a => !a.units || a.value != null);
  let end = 0;
  const slices = entries.map((a, i) => {
    if (!a.value) return null;
    const start = end;
    const size = 100 * a.value / value;
    end += size;
    const angle = (start + size / 2) * 3.6;
    const gap = size >= 100 ? 0 : Math.min(0.32, size * 0.18);
    return (
      <g key={a.id} opacity={active?.value && active.id !== a.id ? 0.48 : 1}>
        <circle cx="150" cy="150" r="112" pathLength="100"
          transform="rotate(-90 150 150)" fill="none" stroke={shade(i)}
          strokeWidth={active?.id === a.id ? 74 : 66}
          strokeDasharray={size - gap + " 100"} strokeDashoffset={-start - gap / 2}
          style={{cursor:"pointer"}} {...interaction(a.id)} />
        {size >= Math.max(9, a.id.length * 1.6) && (
          <text transform={`translate(150 150) rotate(${angle}) translate(0 -112) rotate(${angle > 90 && angle < 270 ? 180 : 0})`}
            pointerEvents="none" textAnchor="middle"
            fill={shade(i) === colors[0] ? "white" : "#092e29"}>
            <tspan x="0" y="-2">{a.id}</tspan>
            <tspan x="0" y="13" fontSize="11">{share(a)}</tspan>
          </text>
        )}
      </g>
    );
  });
  if (!ready)
    return (
      <main className="welcome">
        <section>
          <strong>
            <ChartNoAxesCombined /> Control Money
          </strong>
          Loading portfolio…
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
                disabled={privacy && i !== 0}
                className={page === i ? "active" : ""}
                onClick={() => go(i)}
              >
                <Icon />
                {n}
              </button>
            );
          })}
        </nav>
        {user ? <Security db={db} /> : <small>This browser only · AUD</small>}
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
            {page === 0 && (
              <button aria-pressed={privacy} onClick={() => hide(!privacy)}>
                {privacy ? "Show amounts" : "Hide amounts"}
              </button>
            )}
            {!privacy && <>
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
            </>}
          </div>
        </div>
        {privacy && <small>Privacy mode · Show amounts to access other tabs and holding details.</small>}
        {!privacy && msg && (
          <p className="notice" role="status">
            {msg}
            <button aria-label="Dismiss" onClick={() => say("")}>
              <X />
            </button>
          </p>
        )}
        {overlaps.map(a => (
          <p key={a.id} className="notice">Check {a.id}: opening units and recorded buys are nearly identical.
            Both count toward holdings. Check your broker statement before correcting any overlap.</p>
        ))}
        {!!missing.length && (
          <small>Partial totals · Check highlighted fields in Holdings.</small>
        )}
        {!rows.length && (
          <section>
            <h2>Start your portfolio</h2>Import your Investment Portfolio
            Dashboard (.xlsx) or add your first holding.{" "}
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
                {k}{i > 1 && <Help topic={k} />}
                <b className={i > 1 ? tone(gain) : ""}>{v}</b>
              </section>
            ))}
          </div>
        )}
        {page === 0 && (
          <>
          <section className="progressRow">
            <div>
              <strong>Daily gain / loss<Help topic="Daily gain / loss" /></strong>
              <b className={tone(daily?.gain)}>
                {daily ? cash(daily.gain) + " · " + pct(daily.rate) : "—"}
              </b>
              <small>{daily ? "All holdings since yesterday’s Sydney snapshot" : "Needs snapshots for today and yesterday in Sydney"}</small>
            </div>
            {movement && (
              <div>
                <strong>ASX vs previous close</strong>
                <b className={tone(movement.gain)}>{cash(movement.gain)} · {pct(movement.rate)}</b>
                <small>{movement.session} vs {movement.closeDate} · Current units, excluding metals. Yahoo quotes may be delayed.</small>
              </div>
            )}
            {!privacy && [250000, 500000, 1000000].map(goal => (
              <div key={goal}>
                <strong>{goal === 1000000 ? "$1M" : "$" + goal / 1000 + "K"} milestone</strong>
                <progress aria-label={formatCash(goal)} max={goal} value={complete ? Math.min(value, goal) : 0} />
                <small>{!complete ? "Awaiting complete valuation" : value >= goal ? "Reached" : pct(value / goal) + " · " + cash(goal - value) + " to go"}</small>
              </div>
            ))}
          </section>
          <Performance
            trades={data.trades}
            scheduled={data.lastScheduled}
            history={history}
            missing={missingDates}
            cash={cash}
          />
          <Yearly history={history} trades={data.trades} today={date} />
          </>
        )}
        {(page === 0 || page === 3) && rows.length > 0 && (
          <div className="charts">
            <section>
              <div className="mixTitle">
                <h2>Holdings mix<Help topic="Core vs Satellite" /></h2>
                <div role="group" aria-label="Holdings mix view">
                  {["All holdings", "Core vs Satellite"].map((label, i) => (
                    <button key={label} aria-pressed={byGroup === !!i}
                      onClick={() => { setByGroup(!!i); select(null); preview(null); }}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mix">
                <div className="ring">
                  <svg viewBox="0 0 300 300" aria-hidden="true">
                    {!value && <circle cx="150" cy="150" r="112" stroke="#e1ece9" strokeWidth="66" fill="none" />}
                    {slices}
                  </svg>
                  <strong>
                    {active ? (
                      <><small>{active.id}</small><b>{share(active)}</b></>
                    ) : (
                      <><b>{rows.length}</b><small>Tracked</small></>
                    )}
                  </strong>
                </div>
                <div>
                  {entries.map((a, i) => (
                    <button className="key" key={a.id}
                      aria-pressed={selected === a.id} data-highlight={active?.id === a.id}
                      {...interaction(a.id)}>
                      <i style={{ background: a.value ? shade(i) : "#cbd6d4" }} />
                      {a.id}
                      <span>{share(a)}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="holdingDetail" aria-live="polite">
                {active ? <><b>{active.id}</b> · {share(active)} of portfolio
                  {active.partial && " · Partial valuation"}
                  {active.units > 0 && estimates.get(active.id) != null && " · Est. opening CAGR " + pct(estimates.get(active.id))}
                </> : "Hover or tap a slice or legend entry to see its portfolio weight."}
              </div>
              <small>
                {owned} owned · {watch.length} with zero units
                {watch.length ? " · " + watch.join(", ") : ""}
              </small>
            </section>
            <section>
              <h2>Market exposure<Help topic="Market exposure" /></h2>
              <div className="market heading">
                <span>Market</span>
                <span>Actual</span>
                <span>Target<Help topic="Target" /></span>
              </div>
              {mix.map((market, i) => (
                <MarketRow key={market.name} market={market} index={i} rows={rows}
                  mix={effective} total={value} target={targets && i < names.length ? targets[i] ?? 0 : null} />
              ))}
              {!targets && (
                <small>Save your targets in Planner to compare.</small>
              )}
              {mix.at(-1).value > 0.005 && (
                <small>
                  Review unclassified amounts in Exposure. Mixed funds need a
                  verified market split.
                </small>
              )}
            </section>
          </div>
        )}
        {privacy ? null : page === 8 ? (
          <Insights returns={returns} rows={rows} data={{ ...data, history }} cash={cash} />
        ) : page === 7 ? (
          <Reports data={{ ...data, history }} cash={cash} />
        ) : page === 6 ? (
          <Planner automatic={automatic}
            key={JSON.stringify(data.plan?.mix)}
            {...{ rows, data, save, db, busy, cash }}
          />
        ) : page === 5 ? (
          <Dividends {...{ data, save, cash, busy, db, Field }} />
        ) : (
          <section className={grouped || page === 4 ? "table holdingsTable" : "table"}>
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
            {review && Object.keys(review.changes).length > 0 && (
              <details className="holdingDetail">
                <summary>Review ETF weights · 30 Dec 2026</summary>
                <p>These estimates replace the regional weights for the ETFs below and set them to Manual.</p>
                {Object.keys(review.changes).map(id => (
                  <p key={id}><b>{id}</b> · {breakdown({ id }, review.changes)
                    .map((weight, i) => weight > 0.000001 ? labels[i] + " " + weight.toFixed(2) + "%" : null)
                    .filter(Boolean).join(" · ")}</p>
                ))}
                {review.changes.URNM && <p>URNM includes Kazakhstan in Emerging &amp; Frontier Markets. Physical uranium is in Other Commodities. Cash remains unclassified. Planner may hide timing estimates while exposure is unclassified.</p>}
                <button className="primary" disabled={busy}
                  onClick={() => save(review.updated, "Manual ETF weights saved.", false)}>
                  Apply reviewed weights
                </button>
              </details>
            )}
            {page === 3 && <p>Auto uses issuer country data checked monthly. Cash and unknown countries remain unclassified. Select Manual to use saved weights or edit them with the pencil.</p>}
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
                        {t.action !== "DRP" && (
                          <button disabled={busy} aria-label={"Edit trade " + t.id + " " + t.date}
                            onClick={() => open({ trade: true, original: t, index: i })}>
                            <Pencil /> Edit
                          </button>
                        )}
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
                        ? labels
                        : [
                            "Units",
                            "Avg. purchase price",
                            "Market price",
                            "Cost",
                            "Value",
                            "Daily gain/loss",
                            "Total gain",
                            "Return",
                            "Weight",
                          ]),
                      "",
                    ].map((n) => (
                      <th key={n}>{n}{page === 3 && labels.includes(n) && <Help topic={n} />}</th>
                    ))}
                  </tr>
                </thead>
                {sections.map((section) => (
                  <tbody key={section.name || "all"}>
                    {grouped && (
                      <tr className="holdingGroup">
                        <th scope="rowgroup" colSpan={5}>
                          {section.name} · {section.members.length}<Help topic={section.name} />
                        </th>
                        <th>
                          {cash(section.value)}
                          {section.partial && " (partial)"}
                        </th>
                        <th colSpan={3}></th>
                        <th>{value ? pct(section.value / value) : "—"}</th>
                        <th></th>
                      </tr>
                    )}
                    {section.members.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <strong>{a.id}</strong>
                          <small>{a.name}</small>
                          {page === 3 && regions[a.id] && a.type !== "Metal" && (
                            <div className="regionControls">
                              <select className="holdingChoice" aria-label={"Regional weights for " + a.id}
                                disabled={busy} value={automatic[a.id] ? "Auto" : "Manual"}
                                onChange={e => {
                                  const autoRegions = e.target.value === "Auto";
                                  save({ ...data, assets: data.assets.map(item =>
                                    item.id === a.id ? { ...item, autoRegions } : item)
                                  }, "Regional weights updated.", false);
                                }}>
                                <option>Auto</option><option>Manual</option>
                              </select>
                              {automatic[a.id] && <small>
                                <a href={regions[a.id].url} target="_blank" rel="noreferrer">
                                  {a.id === "IVV" ? "iShares US underlying" : "Issuer"} · {regions[a.id].date}
                                </a>{regions[a.id].fallback && " (saved copy)"}
                              </small>}
                            </div>
                          )}
                          {grouped && (
                            <select
                              className="holdingChoice"
                              aria-label={"Group for " + a.id}
                              disabled={busy}
                              value={groupOf(a)}
                              onChange={(e) =>
                                moveHolding(a.id, e.target.value)
                              }
                            >
                              {groups.map((name) => (
                                <option key={name}>{name}</option>
                              ))}
                            </select>
                          )}
                          {!a.units && <small>Tracked · zero units</small>}
                          {a.type === "Employee Shares" && (
                            <small>Employee Shares</small>
                          )}
                          {a.units > 0 && a.value == null && (
                            <small className="down">Price missing</small>
                          )}
                          {a.units > 0 && a.cost == null && (
                            <>
                              <small className="down">
                                Opening cost missing
                              </small>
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
                          breakdown(a, effective).map((w, i) => (
                            <td key={labels[i]}>{pct(w / 100)}</td>
                          ))
                        ) : (
                          <>
                            <td data-label="Units">
                              {+a.units.toFixed(8)}
                              {a.type === "Metal" ? " oz" : ""}
                            </td>
                            <td data-label="Avg. purchase price" title="Recorded cost including fees divided by units held">
                              {cash(a.units > 0 && a.cost != null ? a.cost / a.units : null)}
                            </td>
                            <td data-label="Market price">
                              {cash(a.price)}
                              <small>{a.source}</small>
                              {quotes[a.id]?.close && quotes[a.id].source === a.source && quotes[a.id].price === a.price && (
                                <small>Prev. close {cash(quotes[a.id].close)}</small>
                              )}
                            </td>
                            <td data-label="Cost">{cash(a.cost)}</td>
                            <td data-label="Value">
                              <strong>{cash(a.value)}</strong>
                            </td>
                            <DailyChange result={changes.get(a.id)} cash={cash} />
                            <td data-label="Total gain" className={tone(a.gain)}>{cash(a.gain)}</td>
                            <td data-label="Return" className={tone(a.gain)}>
                              {a.cost && a.gain != null
                                ? pct(a.gain / a.cost)
                                : "—"}
                            </td>
                            <td data-label="Weight">
                              {!a.units
                                ? "0.00%"
                                : a.value != null
                                  ? pct(a.value / value)
                                  : "—"}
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
                            onClick={() => removeHolding(a.id)}
                          >
                            <Trash2 />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                ))}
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
                  ? (edit.original ? "Edit trade" : "Record trade")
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
                    value={edit.original?.date ?? today()}
                    max={today()}
                  />
                  <label>
                    Investment
                    <select name="id" defaultValue={edit.original?.id}>
                      {rows.map((a) => (
                        <option key={a.id}>{a.id}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Action
                    <select name="action" defaultValue={edit.original?.action}>
                      <option>Buy</option>
                      <option>Sell</option>
                    </select>
                  </label>
                  <Field label="Units" name="units" value={edit.original?.units} min="0.00000001" />
                  <Field label="Unit price" name="price" value={edit.original?.price} min="0.00000001" />
                  <Field label="Brokerage" name="fee" value={edit.original?.fee ?? 0} />
                  <Field label="Notes" type="text" name="notes" value={edit.original?.notes} optional />
                </>
              ) : (
                <>
                  <Field
                    label="Ticker or GOLD / SILVER"
                    type="text"
                    name="id"
                    value={edit.id}
                    readOnly={!!edit.id}
                    onBlur={e => suggestName(e.target)}
                    onChange={e => {
                      open({ ...edit, ticker: e.target.value.trim().toUpperCase().replace(/\.AX$/, "") });
                      const field = e.target.form.elements.namedItem("name");
                      if (field.value === field.dataset.suggested) field.value = "";
                      delete field.dataset.suggested;
                    }}
                  />
                  <Field
                    label="Name"
                    type="text"
                    name="name"
                    value={edit.name}
                    optional
                    placeholder="Yahoo name replaces this on refresh"
                    onChange={e => { delete e.target.dataset.suggested; }}
                  />
                  <label>
                    Asset type
                    <select name="type" defaultValue={edit.type} onChange={e => open({ ...edit, type: e.target.value })}>
                      {["ETF", "Share", "Employee Shares", "Metal"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  {edit.type === "ETF" && (
                    <Field label="Annual management fee (%)" name="managementFee" optional
                      max="100" value={edit.managementFee}
                      placeholder={suggestedFee ? suggestedFee.source + " · " + suggestedFee.rate + "%"
                        : feeId && !feeResult ? "Checking fee…" : "Optional"} />
                  )}
                  {feeId && <small role="status">
                    {!feeResult ? "Looking up " + feeId + "…" : suggestedFee
                      ? (feeResult.rate == null ? "Saved" : "Automatic") + " Market Index rate for " + feeId + " · " + suggestedFee.rate + "%. Leave blank to use it. May use the 2 Jan 2027 directory copy."
                      : "No rate available for " + feeId + ". Enter a fee manually or leave it unknown."}
                  </small>}
                  <label>
                    Portfolio group
                    <select
                      name="group"
                      defaultValue={edit.id ? groupOf(edit) : ""}
                    >
                      {!edit.id && (
                        <option value="">Automatic by ticker</option>
                      )}
                      {groups.map((name) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                  <HoldingEntry edit={edit} />
                  <Field
                    label="Latest price per unit or oz"
                    name="price"
                    value={edit.price}
                    optional
                  />
                  <small style={{ gridColumn: "1/-1" }}>
                    {automatic[edit.id] ? "Issuer weights active. Select Manual in Exposure to edit." :
                      "Leave new weights at zero for automatic classification where available. Metals are automatic."}
                  </small>
                  {names.map((k, i) => (
                    <Field
                      key={k}
                      label={k + " %"}
                      max={100}
                      name={k}
                      readOnly={!!automatic[edit.id]}
                      value={edit.id ? weights(edit, effective)[i] : 0}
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
