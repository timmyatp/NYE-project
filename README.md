# NYE Ticket Demand Intelligence — free starter

A scheduled collector and heuristic report for NYE ticket-seeking posts on X. This is a starter project: it ranks observed ISO request posts, but **does not yet reliably resolve replies under event/promoter posts into event-specific demand**. The grouping heuristics are intentionally transparent and require manual review.

## Deploy (GitHub, free tier)

1. Create a repository on GitHub.
2. Upload these files keeping the folder structure.
3. In repository **Settings → Secrets and variables → Actions → New repository secret**, add:
   - `X_COOKIE`: your X `auth_token` cookie
   - `X_CSRF_TOKEN`: your X `ct0` cookie
4. Open **Actions → NYE demand monitor → Run workflow**.
5. View `report.md` and `data/latest.json` in the repo. Scheduled execution is every 30 minutes.

## Important

- XActions' search feature requires an authenticated X session for this no-key workflow. Without valid cookies, search may return an auth error or no posts.
- Cookies are highly sensitive credentials. Never paste them into chat, commit them, or share them. Use GitHub repository secrets only; revoke them if exposed.
- Search query syntax and internal X endpoints may change. This can stop collection without warning.
- This initial project only counts directly retrieved posts; thread/reply expansion and rigorous event extraction are not implemented. Its scores are rough signals, not verified market demand.
- The scheduled GitHub runner is not a permanently-running server. It executes on schedule and exits.
- Automated collection may be subject to X's terms and rate limits. Keep monitoring read-only and conservative.

## Local test

Requires Node.js 20+:

```bash
npm install
X_COOKIE='...' X_CSRF_TOKEN='...' npm start
```
