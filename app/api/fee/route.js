import { fetchRate } from "../../feeDirectory.mjs";

export async function GET(req) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id || !/^[A-Z0-9-]{1,14}$/.test(id))
    return Response.json({ rate: null }, { status: 400 });
  const rate = await fetchRate(id).catch(() => null);
  return Response.json({ rate }, { headers: {
    "Cache-Control": rate == null ? "no-store" : "public, s-maxage=86400",
  } });
}
