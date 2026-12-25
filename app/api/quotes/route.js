import { distributions } from "../../distributions.mjs";
import { prices } from "../../market.mjs";
import { createClient } from "@supabase/supabase-js";
export async function GET(req) {
  const headers = { "Cache-Control": "private, no-store" };
  const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const denied = () =>
    Response.json({ error: "Sign in required" }, { status: 401, headers });
  if (!url || !key || !token) return denied();
  const auth = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data?.user || data.user.is_anonymous) return denied();

  const ids = [
    ...new Set((new URL(req.url).searchParams.get("ids") || "").split(",")),
  ]
    .filter((x) => /^[A-Z0-9-]{1,14}$/.test(x))
    .slice(0, 30);
  return Response.json(
    new URL(req.url).searchParams.get("events") === "div"
      ? await distributions(ids)
      : await prices(ids),
    { headers },
  );
}
