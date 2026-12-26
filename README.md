# NYE Ticket Demand Intelligence

A free scheduled monitor that collects public NYE ticket-demand signals and produces a ranked Markdown report plus JSON export.

## Sources
- **Bluesky:** keyword search through its public AppView API (availability/rate limits may vary).
- **Reddit:** public search RSS feeds.
- **X:** public timelines of configured event/promoter accounts via XActions guest access. This is not global X keyword search.

The classifier detects buyer requests (ISO/looking for/need tickets), ticket types, prices, quantities, urgency cues and recency. It groups matches by rough location/venue and scores them heuristically.

## Run
1. Open the repository's Actions tab.
2. Select **NYE demand monitor**.
3. Click **Run workflow**.
4. Open report.md and data/latest.json after completion.

It runs every 30 minutes and can also be manually triggered. GitHub Actions commits report artifacts back to main.

## Credentials
No X cookies, X API key, Bluesky login, Reddit login, or paid API credentials are required/configured.

## Configuration
Environment values:
- WINDOW_HOURS — lookback window, default 48.
- MAX_POSTS_PER_ACCOUNT — X public posts per source, default 40.
- SEARCH_LIMIT — Bluesky result count per term, capped at 100.
- X_SOURCES — comma-separated public X handles.
- SEARCH_TERMS — pipe-separated phrases searched on Bluesky and Reddit.

## Limitations
- X guest access supports public timelines, not global keyword search. X-wide search requires authenticated session or supported paid API; the project does not bypass access controls.
- Bluesky and Reddit are independent platforms and do not represent all X users or the total ticket resale market.
- Public feeds may throttle, deny access, or change. Errors appear in Actions logs.
- Scoring is heuristic; duplicate accounts, resellers, scams, sarcastic posts and ambiguous event names may distort signals. Treat it as lead discovery, not verified demand.
- Zero matches does not mean zero demand.
- GitHub Actions is scheduled execution, not a continuously running service.

## Local run
Requires Node.js 20+.

~~~bash
npm install
npm start
~~~
