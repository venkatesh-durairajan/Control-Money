import { writeFile } from "node:fs/promises";
import { directoryUrl } from "../app/fees.mjs";
import { directoryRate } from "../app/feeDirectory.mjs";

const response = await fetch(directoryUrl, { signal: AbortSignal.timeout(15000) });
if (!response.ok) throw Error("Directory unavailable");
const html = await response.text();
const ids = new Set(Array.from(html.matchAll(/href="https:\/\/www\.marketindex\.com\.au\/asx\/([a-z0-9-]+)"/gi),
  m => m[1].toUpperCase()));
const rates = {};
for (const id of [...ids].sort()) {
  const rate = directoryRate(html, id);
  if (rate != null) rates[id] = rate;
}
if (Object.keys(rates).length < 300 || !rates.VAS) throw Error("Incomplete directory");
const snapshot = { checked: new Date().toISOString().slice(0,10), rates };
await writeFile(new URL("../app/directory.json",import.meta.url), JSON.stringify(snapshot,null,2)+"\n");
