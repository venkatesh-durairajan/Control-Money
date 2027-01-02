import snapshot from "../../directory.json";
import { fetchRate } from "../../feeDirectory.mjs";

export async function GET(req) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id || !/^[A-Z0-9-]{1,14}$/.test(id))
    return Response.json({ rate: null }, { status: 400 });
  const live = await fetchRate(id).catch(() => null);
  const rate = live ?? (Object.hasOwn(snapshot.rates, id) ? snapshot.rates[id] : null);
  return Response.json({ rate, snapshot: live == null ? snapshot.checked : null }, { headers: {
    "Cache-Control": rate == null ? "no-store" : "public, s-maxage=86400",
  } });
}
