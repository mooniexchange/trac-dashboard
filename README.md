# Trac validator dashboard (live, hourly)

How it fits together:
- `scrape.mjs` opens the 10 validator pages on explorer.trac.network in a headless browser and writes `validators.json`.
- `.github/workflows/refresh.yml` runs it every hour on GitHub (free) and commits the new file.
- `index.html` is the dashboard. Netlify hosts it; it reads `validators.json` from GitHub every minute.

## Setup (already done for mooniexchange/trac-dashboard)

1. Run the first update by hand: repo > *Actions* > *Refresh validator data* > *Run workflow*. A green tick means `validators.json` holds live numbers.
2. Netlify: *Add new site > Import an existing project > GitHub*, pick this repo, leave the build command empty and the publish directory as `.`, then deploy.

## Notes
- GitHub can delay scheduled runs by 5 to 30 minutes at busy times. The page shows a red banner if data is over 3 hours old.
- If the explorer changes its layout, the scraper fails on purpose (red run) instead of publishing wrong numbers. The last good data stays on the page.
- `netlify.toml` stops Netlify from redeploying for every hourly data commit, because the page reads the data straight from GitHub.
- Quiet threshold (6 hours), banner threshold and refresh interval are constants at the top of the script in `index.html`.
