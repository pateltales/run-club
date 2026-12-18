# Run Club

A multi-user running & Strava activity showcase built for a running crew — instant onboarding, shared weekly mileage leaderboard, grouped crew race countdown bibs, and full personal stats pages (`/@handle`).

## Highlights

- **30-second friend onboarding:** Friends sign in with Google, pick a `/@handle`, and click **Connect with Strava** (or upload a Strava `activities.csv` export / load sample runs immediately).
- **Shared Crew Hub (`/`):** Rolling 7-day running mileage leaderboard, grouped upcoming crew race bibs ("who's toeing the line together"), and a crew runner directory.
- **Full Personal Stats Pages (`/@handle`):** Multi-sport tabs (runs, rides, swims, walks/hikes, snow, water, workouts), Tyvek race bibs with live countdowns and flip-on-hover course details, Year in Review with YoY comparison, Personal Bests, 5 interactive Chart.js training charts (with custom Max HR zones), 52-week calendar heatmap, photo gallery with lightbox, and a searchable/sortable log.
- **Imperial & Metric (`mi` / `km`):** Live toggle in the top bar plus per-runner defaults.
- **Visual Owner Editor:** No JSON editing required—manage profile settings, add/edit race bibs, and upload photos (automatically WebP-compressed in the browser) right from your page.
- **Cost-efficient architecture:** Compiles one cached activity document per runner (1 read per page load), uses Strava Webhooks for real-time single-activity syncs, and prioritizes races + fastest runs when backfilling `best_efforts` PRs.

## Environment Variables

See [`.env.example`](.env.example):

| Variable | Required | Description |
|---|---|---|
| `CLUB_NAME` | No | Display name in header & crew hub (default: `Run Club`). |
| `CLUB_INVITE_CODE` | No | Optional invite code required to create a new runner profile. |
| `STRAVA_CLIENT_ID` | For live Strava OAuth | Client ID from [strava.com/settings/api](https://www.strava.com/settings/api). |
| `STRAVA_CLIENT_SECRET` | For live Strava OAuth | Client Secret from Strava API settings. |
| `STRAVA_WEBHOOK_VERIFY_TOKEN` | For webhooks | Secret string used when creating a Strava Webhook subscription. |
| `APP_URL` | No | Public URL override (auto-detected from request headers if omitted). |

## Enabling Live Strava OAuth & Webhooks

1. Create a Strava API application at [strava.com/settings/api](https://www.strava.com/settings/api) and set **Authorization Callback Domain** to your deployed domain (e.g. `your-app.run.app`).
2. Set `STRAVA_CLIENT_ID` and `STRAVA_CLIENT_SECRET` on your deployment.
3. *(Optional, for instant updates)* Register a Strava Webhook subscription pointing to `https://<your-domain>/api/strava/webhook` with your `STRAVA_WEBHOOK_VERIFY_TOKEN`.
4. To onboard multiple friends beyond yourself via Strava OAuth, submit Strava's developer athlete-limit increase form once your site is live. Friends can also upload their Strava `activities.csv` export anytime without waiting for Strava quota approval.

## Local Development

```bash
bun install
npm run build
npm start
```

Open `http://localhost:8080`.
