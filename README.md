# Trac validator dashboard (live, hourly)

- `.github/workflows/refresh.yml` runs it every hour on GitHub (free) and commits the new file.
- `index.html` is the dashboard. Netlify hosts it; it reads `validators.json` from GitHub every minute.

## Setup (about 10 minutes)

1. **Create a public GitHub repo** (for example `trac-dashboard`). Public keeps the free Actions minutes unlimited, and everything in it is public chain data.
2. **Upload everything in this folder** to the repo root, including the hidden `.github` folder. Easiest: on the repo page choose *Add file > Upload files* and drag the whole folder contents in, or use git.
3. **Point the page at your repo.** In `index.html`, near the top of the script, replace `YOUR_GITHUB_USERNAME` and `YOUR_REPO`, then commit.
4. **Run the first update by hand:** repo > *Actions* > *Refresh validator data* > *Run workflow*. Wait about 2 minutes. A green tick means `validators.json` was refreshed with live numbers. If it is red, open the run and send me the log.
5. **Netlify:** *Add new site > Import an existing project > GitHub*, pick the repo, leave build command empty and publish directory as `.`, then deploy.
6. Open your Netlify link. Bookmark it.

After that it updates itself every hour with nothing running on your computer.

## Notes
- GitHub can delay scheduled runs by 5 to 30 minutes at busy times. The page shows a red banner if data is over 3 hours old.
- If the explorer changes its layout, the scraper fails on purpose (red run) instead of publishing wrong numbers. The last good data stays on the page.
- `netlify.toml` stops Netlify from redeploying for every hourly data commit, because the page reads the data straight from GitHub.
- Quiet threshold (6 hours), banner threshold and refresh interval are constants at the top of the script in `index.html`.
