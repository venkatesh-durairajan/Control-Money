import { createClient } from "@supabase/supabase-js";
import { prices } from "../../market.mjs";
import { persist, record, quoted, complete } from "../../history.mjs";
export const maxDuration = 60;
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== "Bearer " + secret)
    return new Response(null, { status: 401 });
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key)
    return new Response("Missing server configuration", { status: 503 });
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.from("portfolios").select("owner,payload");
  if (error) return new Response(null, { status: 503 });
  let saved = 0,
    skipped = 0;
  for (const { owner, payload } of data) {
    try {
      if (!payload.assets.length) continue;
      const ids = payload.assets.map((a) => a.id);
      if (ids.length > 30 || ids.some((id) => !/^[A-Z0-9-]{1,14}$/.test(id)))
        throw Error();
      const q = await prices(ids);
      if (!complete(payload, q)) throw Error();
      const next = record(quoted(payload, q));
      await persist(db, owner, payload, {
        ...payload,
        history: next.history,
        lastScheduled: new Date().toISOString(),
      });
      saved++;
    } catch {
      skipped++;
    }
  }
  return Response.json({ saved, skipped }, { status: skipped ? 503 : 200 });
}
