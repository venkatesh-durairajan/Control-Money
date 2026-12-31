import { fields, sources } from "./sources.mjs";

export const issuers = {
  ...sources,
  URNM: "https://www.betashares.com.au/files/csv/URNM_Portfolio_Holdings.csv",
  SEMI: "https://www.globalxetfs.com.au/funds/semi/",
  WIRE: "https://www.globalxetfs.com.au/funds/wire/",
};

const markets = [
  "United States|US|USA",
  "Canada|New Zealand|Denmark|Spain|Singapore|United Kingdom|Britain|Sweden|Italy|Belgium|France|Japan|Finland|Ireland|Switzerland|Hong Kong|Netherlands|Portugal|Norway|Germany|Austria|Israel|CA|NZ|DK|ES|SG|GB|SE|IT|BE|FR|JP|FI|IE|CH|HK|NL|PT|NO|DE|AT|IL",
  "Australia|AU",
  "Kazakhstan|KZ|Taiwan|South Korea|India|China|Poland|Chile|Turkey|Saudi Arabia|Indonesia|Kuwait|Peru|Philippines|Qatar|Egypt|United Arab Emirates|Brazil|Hungary|Czech Republic|South Africa|Colombia|Greece|Thailand|Malaysia|Mexico|TR|SA|ID|KW|PL|PE|PH|QA|CL|EG|AE|BR|TW|HU|CZ|ZA|CO|GR|TH|IN|MY|KR|CN|MX",
].map(group => new Set(group.toUpperCase().split("|")));

export function parseRegions(id, text) {
  const split = [0, 0, 0, 0, 0, 0];
  let total = 0, date;
  function add(country, weight, equity = true, uranium = false) {
    if (!Number.isFinite(weight)) throw Error("Invalid weight");
    if (weight <= 0) return;
    total += weight;
    if (uranium) { split[5] += weight; return; }
    const index = markets.findIndex(set => set.has(country?.trim().toUpperCase()));
    if (equity && index >= 0) split[index] += weight;
  }
  if (["SEMI", "WIRE"].includes(id)) {
    const match = text.replaceAll('\\"', '"').match(/"countryData":(\[[^\]]+\]),"date":"([\d-]+)"/);
    if (!match) throw Error("Missing country data");
    date = match[2];
    for (const row of JSON.parse(match[1])) add(row.label, row.value);
  } else {
    const lines = text.trim().split(/\r?\n/);
    const stamp = lines.find(line => /^(Date|Fund Holdings as of),/.test(line));
    date = new Date(fields(stamp)[1] + " UTC").toISOString().slice(0, 10);
    const header = lines.findIndex(line => line.startsWith("Ticker,Name,"));
    const keys = fields(lines[header]);
    if (keys.includes("Country") && !lines.includes("Fund ASX Code," + id))
      throw Error("Wrong fund");
    for (const line of lines.slice(header + 1)) {
      if (!line.trim()) break;
      const row = fields(line);
      const get = key => row[keys.indexOf(key)];
      if (!get("Asset Class")) continue;
      if (get("Market Weight") === "-") continue;
      add(get("Country") ?? get("Location"), Number(get("Market Weight") ?? get("Weight (%)")),
        ["Equity", "Equities"].includes(get("Asset Class")),
        id === "URNM" && get("Name")?.toUpperCase() === "SPROTT PHYSICAL URANIUM TRUST");
    }
  }
  const known = split.reduce((a,b) => a+b, 0);
  if (!known || total < 97 || total > 103 || !Number.isFinite(Date.parse(date)))
    throw Error("Incomplete issuer breakdown");
  // Round only after grouping. Keep cash and missing geography unclassified.
  const weights = split.map(n => Math.round(n * 10000 / Math.max(100, known)));
  const excess = weights.reduce((a,b) => a+b, 0) - 10000;
  if (excess > 0) weights[weights.indexOf(Math.max(...weights))] -= excess;
  return { date, weights: weights.map(n => n / 100), url: issuers[id] };
}
