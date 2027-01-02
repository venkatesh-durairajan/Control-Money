import { directoryUrl } from "./fees.mjs";

// Match the labelled fee column and the exact ASX code in the same row.
export function directoryRate(html, id) {
  const rates = new Set();
  for (const [table] of html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)) {
    const cells = (row, tag) => Array.from(
      row.matchAll(new RegExp("<" + tag + "\\b[^>]*>([\\s\\S]*?)</" + tag + ">", "gi")),
      m => m[1].replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim()
    );
    const headings = cells(table, "th");
    const code = headings.indexOf("ASX Code");
    const fee = headings.indexOf("Mgmt Fee");
    if (code < 0 || fee < 0) continue;
    for (const [row] of table.matchAll(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi)) {
      const fields = cells(row, "td");
      if (fields[code] !== id || fields.length !== headings.length) continue;
      const match = /^(\d+(?:\.\d+)?)\s*%$/.exec(fields[fee]);
      if (match && +match[1] <= 100) rates.add(+match[1]);
    }
  }
  return rates.size === 1 ? [...rates][0] : null;
}

export async function fetchRate(id) {
  const response = await fetch(directoryUrl, {
    next: { revalidate: 86400 }, signal: AbortSignal.timeout(4500)
  });
  if (!response.ok) return null;
  return directoryRate(await response.text(), id);
}
