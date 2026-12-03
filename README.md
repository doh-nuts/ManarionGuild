# Manarion Guild contribution dashboard

A dependency-free static website built from the timestamped JSON records in `data/`. Resource labels come from the Loot IDs in `AI/Manarion API Docs.htm`.

## Run locally

Requires Node.js 20 or newer. No dependency installation is needed.

```sh
npm run dev
```

Open http://localhost:4173. Select members, a resource, and date range. Hover or focus a chart point for its value. The table provides readable values for selected members. `npm run build` creates `dist/` for any static host. Rebuild/redeploy after collecting new records. `npm test` verifies contribution calculations.

## Collect a new record

In PowerShell, set the guild API key in your session and run:

```powershell
$env:MANARION_API_KEY = 'your-guild-api-key'
npm run collect
```

The script requests guild 11, validates the response, and saves a new timestamped JSON file. It never puts the API key into the website or logs the request URL.

## Daily GitHub Actions collection

Push this project to a GitHub repository, then add an Actions repository secret named `MANARION_API_KEY` with your guild API key. The included `.github/workflows/daily-guild-data.yml` runs at 04:15 UTC each day (9:15 PM Pacific daylight time / 8:15 PM Pacific standard time on the previous calendar day) and supports manual runs on the default branch. It validates and builds the website, commits new records, and deploys the refreshed `dist/` to GitHub Pages directly. Allow Actions to write repository contents; branch protections must permit the bot's push. Scheduled runs may be delayed by GitHub.

## GitHub Pages deployment

Set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. `.github/workflows/static.yml` tests, builds, and publishes only `dist/` on pushes to `main`, or when manually run on the default branch. If your default branch has another name, update its `push.branches` setting. Both workflows share the `pages` concurrency group to serialize deployments. The `github-pages` environment must allow deployment from your default branch.

Daily collection deploys in its own workflow because commits made using `GITHUB_TOKEN` do not trigger another push workflow. The published artifact contains only the generated website and contribution history, not the repository or API key.

## Data interpretation

The **Guild upgrades** tab includes next-level ROI for Ethereal Refinery and Magical Accounting, using `AI/BuildingROI.txt`. Prices start at zero on each page load. **Query market prices** fetches `https://api.manarion.com/market` directly from the browser only when pressed; no API key is needed. Each resource and elemental shard price is the average of its buy and sell prices. ResPrice is the average of those fish, wood, and iron prices. Failed requests retain the previous prices and can be retried.

Only the average resource price and elemental shard price are displayed. Both fields accept custom non-negative prices in dust per unit and recalculate ROI immediately. A successful market query replaces both values with the fetched averages.

ROI uses the latest recorded upgrade levels and latest valid all-member daily rates for gathered resources and elemental shards, independent of chart filters. Costs and savings are valued in dust; payback is in days. Missing rates or zero savings show no payback estimate. The Accounting cost formula uses its current level, and its malformed reduction expression is interpreted as `(accountingLevel + 101) / (accountingLevel + 100) - 1` (equivalently `1 / (accountingLevel + 100)`).

- Cumulative mode shows lifetime API totals, including contributions made before the first record. Filtering dates does not reset the baseline.
- Per-day mode divides the difference between consecutive snapshots by elapsed days, including fractional days. With gaps this is an interval average, not reconstructed calendar-day activity. A range's first rate can use the preceding snapshot outside that range.
- Missing members are gaps, not zeroes. Members are matched by ID, with their latest recorded name. Former members remain selectable. Counter decreases and first observations have no daily rate.
- Historical filenames do not identify a timezone; they are interpreted on a neutral UTC clock to preserve written timestamps and avoid browser-dependent DST changes. New collector timestamps use UTC. If historical records used local time, the transition interval may be offset; exact historical offsets cannot be recovered from filenames alone.
- Values use JavaScript numbers, matching the existing JSON data. Very large totals may have floating-point rounding.

The existing source records and requirements are preserved.
