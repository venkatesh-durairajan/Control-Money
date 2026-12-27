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
3. Import this repository as a Next.js project on Vercel, configure the variables, build and use Set or reset password with your existing invited email, then sign in with email and password. Import the workbook again after switching storage. Each account has one portfolio. Reload if a concurrent save is detected.
4. The refresh endpoint requires a verified Supabase session. Opening the app fetches quotes in memory. Use Refresh to save updated prices. Optionally set METALS_API_KEY server-side for Metals.dev AUD spot prices per troy ounce. Yahoo ASX quotes may be delayed or unavailable. Refresh sends symbols to the server and retains previously entered prices on failure. Check source labels. Use Edit to enter a manual price.

## Accounting

Import expects the original worksheet layout, opening quantities and purchase costs. Total opening cost overrides average unit cost. Explicit zero is valid, blank is unknown. For previously imported free awards use Set A$0 employee cost. This tracks cash paid, not tax basis. For a workbook with prior trades check opening balances and costs before using results. Saved holding values may be converted to estimated unit prices. Buy fees increase cost and sales reduce it proportionally. Returns cover unrealised gains only. Regions use editable percentage weights. The dashboard does not calculate tax or time-weighted returns.

## Portfolio history

Each complete sign-in refresh, manual refresh or valued edit can replace today's point in the private portfolio JSON. Snapshot dates and trade entry defaults follow Australia/Sydney. The chart connects available days and includes net purchases and sales in balance changes. It does not reconstruct past dates or calculate a time-weighted return. Quotes can be delayed, including cached metal prices. JSON backups include history. Workbook replacement resets it.

For unattended snapshots, Vercel Cron calls /api/daily daily at 08:00 UTC (18:00 AEST / 19:00 AEDT, within the hour on Hobby). In production set CRON_SECRET to a password-manager-generated random 32-byte secret and check SUPABASE_SERVICE_ROLE_KEY is provided by the Supabase integration. Keep both server-only, never NEXT_PUBLIC. Redeploy and check the Vercel Cron logs after a run. The endpoint rejects missing authentication and skips portfolios with unavailable quotes or concurrent changes. Scheduled snapshots use the same quote limits as manual refresh (30 tickers per account). No schema migration is required.

## Dividend reinvestment

Opening Dividends requests up to five years of ASX distributions from Yahoo Finance where available. The feed is indicative only. Use the issuer statement to confirm the ex-date, payment or issue date, dividend, allocation, credits and remaining balance. Select income only for allocations already reflected in opening holdings. Otherwise units and issue cost are added through one DRP transaction with zero external cash flow. Removing that transaction removes the linked statement. The app uses one statement per ticker and ex-date. Earlier daily snapshots are not recalculated.

### Estimates and statement import

Dividend estimates use historical ex-dates from Yahoo and the units before each ex-date. Opening balances are assumed to have been held throughout the selected period. Yield applies those rates to current equity units and market value. Neither metric is a forecast. Confirmed payments use payment or issue dates and can overlap estimates.

Import one unlocked text-based DRP PDF at a time (12 MB and 12 pages maximum). PDF.js runs in the browser. Common Australian labels and dates are matched to editable fields. Scans and some registry layouts require manual entry. Verify all fields including dates, credits and unit allocation before confirming. Only confirmed statement fields are saved.

Dividends tracks Sydney calendar years from 1 January 2027. Confirmed amounts use payment or issue dates and estimates use ex-dates. Comparisons begin in 2028. Remaining months are muted. Yield is for the period and is not annualised. The breakdown of confirmed amounts and franking credits is for reconciliation with statements.

## Planner

Save targets and contributions in your own portfolio. Tracking begins January 2027. Buys count at units times price excluding brokerage. Each fund and month has a separate target. The first plan sets the baseline and later edits apply from the current Sydney month. Projections roll forward from today's portfolio value. Plans never create actual trades.

Planner, Overview and Exposure share market classifications. Zero-unit holdings remain tracked and have no impact on allocation. Enter fund splits from issuer factsheets for mixed holdings. Treat EXUS and BEMG as editable developed ex-US/Australia and emerging proxies. The gap compares current dollars to the current target. The alternative contribution distributes the full budget across positive shortfalls at the post-contribution total. Timing uses the full monthly budget with fractional units and checks all targets within one percentage point for 360 months. Growth scenarios use the full budget, constant effective annual returns and end-of-month deposits.

## Reports

Overview shows Modified Dietz returns between available closing snapshots. Record purchases and sales on the trade date. Opening balance changes and backdated entries can distort gain. XIRR uses a 365-day basis over at least a year with one cash flow sign change. DRP units are already in the valuation. Undistributed cash and franking credits are excluded. Last scheduled snapshot shows the last successful cron write after this release.

Annual reports begin in January 2027 and run through December. Reports exports Excel or prints to PDF. Tax reports run July through June, starting 1 July 2026. Only recorded transactions are included. The FIFO estimate assumes a resident individual, no outside gains or losses and no cost-base adjustments. Opening lots lack acquisition dates. Confirm actual tax lots with an adviser. Calendar entries are manually entered expectations.

Sign in with your email and password. Existing accounts with a verified authenticator still use their code. New authenticator enrolment is unavailable.

### Gold and silver refresh
Opening the app, refreshing manually and running the daily snapshot share one Metals.dev Latest request per eight hours on demand. The first request after expiry fetches both AUD spot prices. Provider timestamps use Sydney time. The daily cron schedule is unchanged.

The server uses POSTGRES_URL to create a singleton cache in control_money_private.metal_cache. Keep this schema private and use the same database for all deployments sharing a key. Failed attempts count toward the eight-hour interval. If the database or provider is unavailable, saved prices remain in place. The app makes at most 93 calls in a 31-day month with one persistent cache. Other uses of the key count separately.
