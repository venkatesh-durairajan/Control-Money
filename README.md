# Control Money

AUD portfolio dashboard for ASX securities and depository metals. Requires Node 22+.
Run `npm ci`, `npm test`, then `npm run dev`. Open http://localhost:3000.
Use Import to select the Investment Portfolio Dashboard workbook or a JSON backup.
Workbook data is parsed in your browser. Import replaces the current portfolio after confirmation.
Backups are unencrypted. Keep them private.

## Storage and deployment

By default data stays in local storage for this browser and origin. Anyone using the same browser profile can see it. Back up before clearing data. To enable private cloud storage:

1. Create a Supabase project, run schema.sql once and invite your email. Disable public signups.
2. Set the Supabase Auth site URL to the deployment URL. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local or Vercel. Never use a service role key.
3. Import this repository as a Next.js project on Vercel, configure the variables, build and sign in via email. Import the workbook again after switching storage. Each account has one portfolio. Avoid simultaneous edits because the last save wins.
4. The refresh endpoint requires a verified Supabase session. Opening the app fetches quotes in memory. Use Refresh to save updated prices. Optionally set METALS_API_KEY server-side for Metals.dev AUD bids. Yahoo ASX quotes may be delayed or unavailable. Refresh sends symbols to the server and retains previously entered prices on failure. Check source labels. Use Edit to enter a manual price.

## Accounting

Import expects the original worksheet layout, opening quantities and purchase costs. Total opening cost overrides average unit cost. Explicit zero is valid, blank is unknown. For previously imported free awards use Set A$0 employee cost. This tracks cash paid, not tax basis. For a workbook with prior trades check opening balances and costs before using results. Saved holding values may be converted to estimated unit prices. Buy fees increase cost and sales reduce it proportionally. Returns cover unrealised gains only. Regions use editable percentage weights. The dashboard does not calculate tax, dividends or historical performance.
