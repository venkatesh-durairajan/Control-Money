import { firstYear } from "./period.mjs";
import { sum } from "./model.mjs";

export default function Calendar({ data, save, ids, today, cash, busy }) {
  const entries = data.upcoming || [];
  const upcoming = entries
    .filter((e) => e.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const store = (next) =>
    save({ ...data, upcoming: next }, "Dividend calendar saved.", false);
  async function add(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { id, date, amount } = Object.fromEntries(new FormData(form));
    if (
      await store([
        ...entries.filter((e) => e.date !== date || e.id !== id),
        { id, date, amount: Number(amount) },
      ])
    )
      form.reset();
  }
  return (
    <section>
      <h2>Upcoming payments · {cash(sum(upcoming.map((e) => e.amount)))}</h2>
      <small>
        Enter the expected total from an issuer announcement. One estimate per
        fund and payment date. These entries never change holdings or confirmed
        income.
      </small>
      {upcoming.map((e) => (
        <div className="line" key={e.id + e.date}>
          <span>
            {e.date} · {e.id}
          </span>
          <b>{cash(e.amount)}</b>
          <button
            disabled={busy}
            onClick={() => store(entries.filter((item) => item !== e))}
          >
            Remove estimate
          </button>
        </div>
      ))}
      {!!ids.length && (
        <details>
          <summary>Plan a dividend</summary>
          <form onSubmit={add}>
            <label>
              Investment
              <select name="id">
                {ids.map((id) => (
                  <option key={id}>{id}</option>
                ))}
              </select>
            </label>
            <label>
              Payment date
              <input
                required
                type="date"
                name="date"
                min={
                  today.slice(0, 4) < firstYear ? firstYear + "-01-01" : today
                }
              />
            </label>
            <label>
              Expected total (AUD)
              <input
                required
                type="number"
                name="amount"
                step="0.01"
                min="0.01"
              />
            </label>
            <button className="primary" disabled={busy}>
              Save estimate
            </button>
          </form>
        </details>
      )}
    </section>
  );
}
