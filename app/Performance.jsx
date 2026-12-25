import { useState } from "react";
import { ranges, windowed } from "./history.mjs";
const label = (date) =>
  new Date(date).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export default function Performance({ history = [], cash }) {
  const [range, choose] = useState("All"),
    [focus, select] = useState(null);
  const dots = windowed(history, range);
  const end = dots.at(-1),
    first = dots[0],
    point = dots.find((h) => h.date === focus) || end;
  const delta = end?.value - first?.value;
  const lo = Math.min(...dots.map((h) => h.value)),
    hi = Math.max(...dots.map((h) => h.value));
  const x = (h) =>
    dots.length === 1
      ? 400
      : (800 * (Date.parse(h.date) - Date.parse(first.date))) /
        (Date.parse(end.date) - Date.parse(first.date));
  const y = (h) => (hi === lo ? 88 : 15 + (146 * (hi - h.value)) / (hi - lo));
  const path = dots.map((h) => x(h) + "," + y(h)).join(" ");
  return (
    <section className="performance">
      <div className="line">
        <h2>Portfolio history</h2>
        <div className="periods">
          {ranges.map((r) => (
            <button
              key={r}
              aria-pressed={r === range}
              onClick={() => {
                choose(r);
                select(null);
              }}
            >
              {r}
            </button>
          ))}
        </div>
      </div>
      {!point ? (
        <div>
          No snapshots in this period. A complete price refresh records today’s
          value.
        </div>
      ) : (
        <>
          <div className="line">
            <div>
              <small>{label(point.date)} · Sydney</small>
              <b>{cash(point.value)}</b>
            </div>
            {dots.length > 1 && (
              <div>
                Value change
                <b className={delta < 0 ? "down" : "up"}>
                  {delta > 0 ? "+" : ""}
                  {cash(delta)}
                </b>
              </div>
            )}
            <div>
              Cost<b>{cash(point.cost)}</b>
            </div>
            <div>
              Unrealised gain<b>{cash(point.gain)}</b>
            </div>
          </div>
          {dots.length === 1 ? (
            <div>
              First snapshot in this period. A line will appear after another
              day is recorded.
            </div>
          ) : (
            <>
              <svg
                viewBox="0 0 800 176"
                preserveAspectRatio="none"
                role="img"
                aria-label="Portfolio value in AUD by date"
                onPointerMove={(e) => {
                  const box = e.currentTarget.getBoundingClientRect(),
                    pos = (800 * (e.clientX - box.left)) / box.width;
                  select(
                    dots.reduce((a, b) =>
                      Math.abs(x(a) - pos) < Math.abs(x(b) - pos) ? a : b,
                    ).date,
                  );
                }}
                onPointerLeave={() => select(null)}
              >
                <defs>
                  <linearGradient id="fade" x2="0" y2="1">
                    <stop stopColor="#36ac88" stopOpacity=".32" />
                    <stop offset="1" stopColor="#36ac88" stopOpacity=".02" />
                  </linearGradient>
                </defs>
                {[15, 88, 161].map((v) => (
                  <path key={v} d={"M0 " + v + "H800"} stroke="#e2eee7" />
                ))}
                <polygon
                  points={"0,176 " + path + " 800,176"}
                  fill="url(#fade)"
                />
                <polyline
                  points={path}
                  fill="none"
                  stroke="#10725b"
                  strokeWidth="3"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={"M" + x(point) + " 0V176"}
                  stroke="#126957"
                  strokeDasharray="4 4"
                />
                <circle cx={x(point)} cy={y(point)} r="5" fill="#10473e" />
              </svg>
              <div className="line">
                <small>{label(first.date)}</small>
                <small>{label(end.date)}</small>
              </div>
            </>
          )}
          <small>
            Value change includes purchases and sales. Lines connect recorded
            dates only. Missing costs leave gain blank.
          </small>
          <details>
            <summary>Daily values ({dots.length})</summary>
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Value</th>
                  <th>Cost</th>
                  <th>Unrealised gain</th>
                </tr>
              </thead>
              <tbody>
                {dots
                  .slice()
                  .reverse()
                  .map((h) => (
                    <tr key={h.date}>
                      <td>{label(h.date)}</td>
                      <td>{cash(h.value)}</td>
                      <td>{cash(h.cost)}</td>
                      <td>{cash(h.gain)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
