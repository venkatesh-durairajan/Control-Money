import { unstable_cache } from "next/cache";
import { issuers, parseRegions } from "../../regions.mjs";
import baseline from "../../regions.json";

// Cache the small validated result, not the issuer's full page or CSV.
const load = unstable_cache(async id => {
  const response = await fetch(issuers[id], {
    cache: "no-store", signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw Error("Issuer unavailable");
  const result = parseRegions(id, await response.text());
  if (result.date < baseline[id].date) throw Error("Stale issuer data");
  return result;
}, ["regions-v3"], { revalidate: 30 * 86400 });

export async function GET() {
  const entries = await Promise.all(Object.keys(issuers).map(async id => {
    try {
      return [id, await load(id)];
    } catch {
      return [id, { ...baseline[id], fallback: true }];
    }
  }));
  return Response.json(Object.fromEntries(entries), {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
