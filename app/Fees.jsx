import { estimateFees } from "./fees.mjs";
import { groups } from "./groups.mjs";

export default function Fees({ rows, cash }) {
  const { funds, annual, value, average, largest, missing } = estimateFees(rows);
  if (!funds.length) return null;
  return <section className="table">
    <h2>ETF management fees</h2>
    <p>Estimates use today’s holding values and assume they stay constant. Fund prices already reflect these costs, so returns are unchanged.</p>
    {missing.length > 0 && <p className="notice">Partial estimate. Missing price or fee for {missing.join(", ")}. Totals and the weighted rate exclude these funds.</p>}
    <div className="bench">
      <div>Estimated annual cost<b>{value ? cash(annual) : "—"}</b></div>
      <div>Monthly equivalent<b>{value ? cash(annual / 12) : "—"}</b></div>
      <div>Weighted ETF rate<b>{average == null ? "—" : average.toFixed(3) + "%"}</b></div>
    </div>
    {largest && <p>Highest estimated annual cost · <strong>{largest}</strong></p>}
    <table>
      <thead><tr><th>ETF</th><th>Value</th><th>Annual rate</th><th>Annual cost</th><th>Source</th></tr></thead>
      {groups.map(group => {
        const members = funds.filter(a => a.group === group);
        if (!members.length) return null;
        const priced = members.filter(a => a.annual != null && a.value > 0);
        return <tbody key={group}>
          <tr className="holdingGroup"><th scope="rowgroup" colSpan={3}>{group}</th>
            <td>{priced.length ? cash(priced.reduce((n,a) => n + a.annual, 0)) : "—"}</td><td /></tr>
          {members.map(a => <tr key={a.id}>
            <th scope="row">{a.id}</th>
            <td>{a.value == null ? "—" : cash(a.value)}</td>
            <td>{a.rate == null ? "—" : a.rate + "%"}</td>
            <td>{a.annual == null ? "—" : cash(a.annual)}</td>
            <td>{a.managementFee != null ? "Manual" : a.issuer ?
              <a href={a.issuer.url} target="_blank" rel="noreferrer">{a.issuer.source} ↗</a> : "Add rate"}</td>
          </tr>)}
        </tbody>;
      })}
    </table>
    <p>Issuer defaults checked 2 Jan 2027. Market Index rates may use a saved directory copy from 2 Jan 2027 and can lag issuer changes. Rates include costs where the issuer combines them with management fees. Edit a holding to override its rate. Clear the field to use the published default.</p>
  </section>;
}
