function parseDate(text) {
  const parts = text.match(/^(\d{1,2})[ /.-]([a-z]+|\d{1,2})[ /.-](\d{4})$/i);
  let iso = text;
  if (parts) {
    const month =
      Number(parts[2]) ||
      1 +
        "jan feb mar apr may jun jul aug sep oct nov dec"
          .split(" ")
          .indexOf(parts[2].slice(0, 3).toLowerCase());
    iso = [
      parts[3],
      String(month).padStart(2, "0"),
      parts[1].padStart(2, "0"),
    ].join("-");
  }
  if (
    /^\d{4}-\d\d-\d\d$/.test(iso) &&
    Number.isFinite(Date.parse(iso)) &&
    new Date(iso).toISOString().startsWith(iso)
  )
    return iso;
}
export function parseStatement(lines, ids) {
  const fields = {
    id: /^(?:asx(?: code)?|ticker|security code)$/i,
    ex: /^ex[- ]?(?:dividend|distribution)?[ -]?date$/i,
    date: /^(?:payment|issue|allocation|allotment|dividend payment|distribution payment) date$/i,
    amount:
      /^(?:total )?(?:dividend|distribution)(?: amount| paid| payable)?$/i,
    units:
      /^(?:number of )?(?:new )?(?:drp )?(?:shares|units)(?: issued| allocated| allotted)?$/i,
    price:
      /^(?:drp |reinvestment |allocation |issue |drp issue )(?:price|price per (?:share|unit))$/i,
    credit: /^franking credits?$/i,
    balance: /^(?:closing|residual|carried forward)(?: drp)? balance$/i,
  };
  const found = {};
  for (const line of lines) {
    const m = line
      .trim()
      .replace(/\s+/g, " ")
      .match(
        /^(.+?)(?: \(AUD\))?\s*:?\s+((?:A?\$|AUD )?\s*[\d,]+(?:\.\d+)?|\d{1,4}[ ./-](?:\d+|[a-z]+)[ ./-]\d{1,4}|[A-Z0-9-]+)$/i,
      );
    if (!m || /^(number of )?(shares|units)$/i.test(m[1])) continue;
    const key = Object.keys(fields).find((k) => fields[k].test(m[1]));
    if (!key) continue;
    const raw = m[2].trim();
    const v =
      key === "id"
        ? ids.includes(raw)
          ? raw
          : undefined
        : ["date", "ex"].includes(key)
          ? parseDate(raw)
          : Number(raw.replace(/^(A?\$|AUD )|,/g, "").trim());
    if (v == null || Number.isNaN(v)) continue;
    (found[key] ??= new Set()).add(v);
  }
  return Object.fromEntries(
    Object.entries(found)
      .filter(([, values]) => values.size === 1)
      .map(([key, values]) => [key, [...values][0]]),
  );
}
export async function readStatement(file, ids) {
  if (file.size > 12 * 1024 * 1024) throw Error();
  const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const job = pdf.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
    useWorkerFetch: false,
  });
  try {
    const doc = await job.promise;
    if (doc.numPages > 12) throw Error();
    const lines = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const { items } = await page.getTextContent();
      let y;
      for (const item of items) {
        if (!item.str?.trim()) continue;
        if (y == null || Math.abs(y - item.transform[5]) > 2) lines.push("");
        y = item.transform[5];
        lines[lines.length - 1] += " " + item.str;
      }
    }
    const result = parseStatement(lines, ids);
    if (!Object.keys(result).length) throw Error();
    return result;
  } finally {
    await job.destroy();
  }
}
