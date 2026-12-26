# NYE Ticket Demand Intelligence — cookie-free starter

A scheduled collector for NYE-related ticket-demand signals from selected public X timelines.

## Deploy

1. Upload/keep these files in the GitHub repository.
2. Open **Actions → NYE demand monitor → Run workflow** to run manually, or wait for the 30-minute schedule.
3. Review `report.md` and `data/latest.json` after a run.

## No X credentials required

The collector uses XActions' guest-tier public timeline reads. It does not require your X auth cookie, CSRF token, or an X API key.

## Important limitations

- Guest tier supports public profiles and public user timelines, not X's keyword search. The monitor watches a configured list of event/promoter accounts.
- It does not currently fetch replies to promoter posts or discover all ticket-seeking posts across X. As a result, it is not a comprehensive demand-intelligence engine.
- Its ticket-demand score is heuristic. Review each post manually; do not treat scores as verified demand.
- The public account list in `src/monitor.js` can be changed to fit the events/regions you care about.
- X endpoints can change, and access may be rate-limited. The collector waits between account reads.
- GitHub Actions is a scheduled runner, not a continuously running server.

## Local run

Requires Node.js 20+:

```bash
npm install
npm start
```
