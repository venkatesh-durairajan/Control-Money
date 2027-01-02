import { groupOf } from "./groups.mjs";

// Annual percentage points, checked against Australian issuer pages on 2 Jan 2027.
const beta = (rate, slug) => ({ rate, url: "https://www.betashares.com.au/fund/" + slug + "/" });
const rates = {
  IVV: { rate: 0.04, url: "https://www.blackrock.com/au/products/275304/ishares-s-p-500-etf" },
  IOZ: { rate: 0.05, url: "https://www.blackrock.com/au/products/251852/ishares-core-s-p-asx-200-etf" },
  NDQ: beta(0.48, "nasdaq-100-etf"),
  ASIA: beta(0.67, "asia-technology-tigers-etf"),
  EXUS: beta(0.14, "global-shares-ex-us-etf"),
  BEMG: beta(0.35, "emerging-markets-complex-etf"),
  URNM: beta(0.69, "global-uranium-etf"),
  SEMI: { rate: 0.45, url: "https://www.globalxetfs.com.au/funds/semi/" },
  WIRE: { rate: 0.65, url: "https://www.globalxetfs.com.au/funds/wire/" },
  DTCR: { rate: 0.39, url: "https://www.etfshares.com.au/products/dtcr" },
};

export function issuerFee(id) {
  return Object.hasOwn(rates, id) ? rates[id] : null;
}

export function estimateFees(rows) {
  const funds = rows.filter(a => a.type === "ETF").map(a => {
    const issuer = issuerFee(a.id);
    const rate = a.managementFee ?? issuer?.rate;
    const annual = rate == null || a.value == null ? null : a.value * rate / 100;
    return { ...a, issuer, rate, annual, group: groupOf(a) };
  }).sort((a,b) => (b.annual ?? -1) - (a.annual ?? -1));
  const covered = funds.filter(a => a.annual != null && a.value > 0);
  const value = covered.reduce((n,a) => n + a.value, 0);
  const annual = covered.reduce((n,a) => n + a.annual, 0);
  return {
    funds, annual, value,
    average: value ? annual / value * 100 : null,
    largest: annual ? covered[0].id : null,
    missing: funds.filter(a => a.units > 0 && a.annual == null).map(a => a.id),
  };
}
