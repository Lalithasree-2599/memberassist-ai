# MemberAssist AI: server

The Express API for MemberAssist AI. It stores everything in a local SQLite file (Node's built-in `node:sqlite`), issues its own login tokens, and creates Jira Service Management tickets for escalations. **No account or hosted database is needed.** Only escalation needs Jira settings. Without them everything else works, and escalation says it isn't set up yet.

Requires Node 22.13 or newer (built and tested on Node 26).

## Run it

Server (API on http://localhost:3001):

```
cd server
npm install
npm run setup     # once: creates server/.env with a random JWT_SECRET
npm run seed      # creates server/data.db with demo data (safe to re-run)
npm start
```

Client (web app on http://localhost:5173), in a second terminal:

```
cd client
npm install
npm run dev
```

Other commands:

| Command | What it does |
|---|---|
| `npm test` | Runs the automated tests (temporary databases, stand-in Jira; nothing external) |
| `npm run reset` | Deletes the database file. Run `npm run seed` afterwards |
| `npm run jira:standin` | Starts the stand-in Jira on port 4010 (see below) |

Re-run `npm run seed` before each demo. Dates are relative to the seed day, so the persona scenarios drift as days pass. Re-seeding refreshes the dates and keeps existing conversations and tickets.

## Demo accounts

All five share the password **`MemberAssist-Demo-2026`**. It's stored only as a bcrypt hash. This password is for **local synthetic-data demonstrations only**. All people and emails are fictional (`@example.org`).

| # | Name | Email | Scenario |
|---|---|---|---|
| P1 | Priya Raman | priya.raman@example.org | Professional, annual. Active and eligible to renew ($295.00) |
| P2 | Daniel Kim | daniel.kim@example.org | Early Career, monthly. Expiring soon (20 days), $13.13 per month |
| P3 | Sofia Alvarez | sofia.alvarez@example.org | Fellow, quarterly. Grace period (expired 10 days ago), $101.71 per quarter |
| P4 | James O'Connor | james.oconnor@example.org | Professional, monthly. Lapsed, with an overdue balance of $25.81 |
| P5 | Marcus Okafor | marcus.okafor@example.org | Student. Verification expired, so renewal is blocked and escalation is offered |

The other 45 members, including Helen Brooks (Retired), exist as data only and can't log in.

## Settings (`server/.env`)

| Variable | Needed? | Default |
|---|---|---|
| `JWT_SECRET` | Required. `npm run setup` generates it. The server won't start without it (32+ characters) | none |
| `PORT` | Optional | `3001` |
| `DB_PATH` | Optional | `data.db` (inside `server/`) |
| `CLIENT_ORIGIN` | Optional, for CORS | `http://localhost:5173` |
| `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `JIRA_SERVICE_DESK_ID`, `JIRA_REQUEST_TYPE_ID` | All five or none | none |

At startup the server logs the names of any missing Jira settings, never their values. `GET /health` shows `escalation_configured`.

## Jira setup

**Use a separate Jira test site and a test API token only. Never use production credentials.**

1. Create a free Jira Service Management site at atlassian.com, then create a service project (for example "Member Support", key `MS`).
2. Choose an API user (your own account is fine on a test site). It must be an **agent** on the service project, so it can both raise requests and search for them. The free tier includes a few agent seats.
3. Create an API token for that user at https://id.atlassian.com/manage-profile/security/api-tokens.
4. In the project, create (or pick) a request type whose only required fields are **Summary** and **Description**. If it needs any other field, every escalation will be rejected.
5. Find the two IDs:
   - Service desk ID: open `https://<your-site>.atlassian.net/rest/servicedeskapi/servicedesk` in a logged-in browser and note the `id` of your project.
   - Request type ID: open `https://<your-site>.atlassian.net/rest/servicedeskapi/servicedesk/<serviceDeskId>/requesttype` and note the `id` of the request type.
6. Fill in `server/.env`:

   ```
   JIRA_BASE_URL=https://<your-site>.atlassian.net
   JIRA_EMAIL=<api user email>
   JIRA_API_TOKEN=<test token>
   JIRA_SERVICE_DESK_ID=<id>
   JIRA_REQUEST_TYPE_ID=<id>
   ```

7. Restart the server. `GET http://localhost:3001/health` should show `"escalation_configured": true`. Then log in as P5, ask "Can I renew at the student rate?", click "Escalate to support" and "Create ticket". A request titled `[MemberAssist] Marcus Okafor — Student verification expired [MA-<conversation id>]` should appear in the service desk.

`JIRA_BASE_URL` must use https. Plain http is accepted only for `localhost` or `127.0.0.1`, which is meant for the stand-in Jira.

## Stand-in Jira (for local testing and QA)

A small local imitation of the Jira endpoints the server uses. It never contacts anything external.

```
npm run jira:standin                 # http://127.0.0.1:4010  (PORT=xxxx to change)
```

Point the server at it in `server/.env`, then restart the server:

```
JIRA_BASE_URL=http://127.0.0.1:4010
JIRA_EMAIL=standin@example.org
JIRA_API_TOKEN=standin-token
JIRA_SERVICE_DESK_ID=3
JIRA_REQUEST_TYPE_ID=17
```

New tickets are numbered from `MS-142`. You control the stand-in with plain HTTP calls, for example `curl -X POST http://127.0.0.1:4010/__control/mode -H "Content-Type: application/json" -d "{\"create\":\"timeout\"}"`:

| Control call | Purpose |
|---|---|
| `POST /__control/mode` | Set behaviour. `create`: `success`, `success_no_key`, `reject_400`, `reject_401`, `reject_403`, `reject_404`, `reject_429`, `error_500`, `create_then_500`, `timeout`, `create_then_timeout`, `drop`, `create_then_drop`. `create_delay_ms`. `search`: `normal`, `empty`, `error`, `timeout`, `unreadable`. `search_lag_ms`. `issue_read`: `normal` or `error`. `error_keys`. `servicedesk`: `normal` or `error`. `next_number` |
| `POST /__control/issues` | Add issues `{ "issues": [{ "number", "summary", "created", "indexed" }] }`, add a key range `{ "range": { "from", "to", "summary", "created" } }`, delete keys `{ "delete": ["MS-140"] }` or hide them from search `{ "unindex": [...] }` |
| `GET /__control/counters?marker=MA-<id>` | `create_attempts` (requests that reached Jira) and `tickets_created` (tickets that exist with that marker) |
| `GET /__control/requests` | The summary and description of every create request received |
| `GET /__control/state` | Modes, call counts (search, issue reads), issues |
| `POST /__control/reset` | Clear everything and return to normal behaviour |

## Operator runbook: stuck "uncertain" escalations

When Jira doesn't answer clearly (a timeout, a server error, a dropped connection), the server never guesses. The escalation is marked **uncertain** and no second ticket is ever created automatically. The server adopts the ticket by itself if a later "Check again" search finds it. Otherwise it stays uncertain until an operator resolves it with this script.

**Recognising one.** The member sees "We're confirming whether your ticket was created…" with "Check again", or after 24 hours "We couldn't confirm your ticket. Please contact the membership office and quote reference MA-<conversation id>." In the conversation list it shows a "Confirming…" badge. The conversation ID is the part after `MA-`.

**Searching Jira.** In the service project, search issues for the marker (JQL `summary ~ "\"MA-<conversation id>\""`), then check that the summary contains exactly `[MA-<conversation id>]`. Search can lag a few minutes behind creation.

**Viewing the history** (changes nothing):

```
cd server
node scripts/resolve-escalation.js --conversation <id> --show
```

**If you found the ticket** (for example MS-151):

```
node scripts/resolve-escalation.js --conversation <id> --ticket MS-151 --operator "Your Name" --note "Found MS-151 by marker search in Jira on 2026-12-03"
```

The script reads MS-151 directly from Jira and proceeds only if it exists and its summary contains the exact marker. The escalation then becomes created with that key, and the member sees it the next time they open the conversation.

**If you believe no ticket was created:**

```
node scripts/resolve-escalation.js --conversation <id> --confirm-not-created --operator "Your Name" --note "Marker search empty; asked script to scan the window"
```

The script won't take your word for it, or rely on an empty search. It gathers its own evidence with an issue-key scan, and refuses unless every step passes:

- At least **75 minutes** must have passed since the attempt (`too_early` otherwise).
- The marker search must find nothing (`match_found` otherwise, which tells you to use `--ticket`).
- It finds the newest issue before the attempt window and the newest issue overall. The 20 keys after the newest must not exist (`issues_beyond_index` means Jira's search index is behind; try later).
- At most 500 keys can be in between (`range_too_large`).
- Every key in between is read directly. Any missing, deleted or unreadable key gives `incomplete_scan`, and any key with the marker gives `match_found`.
- Any failed search, or missing Jira settings, gives `evidence_unavailable`.

Only a complete scan with no match lets you continue. The script prints the scan summary and asks you to type `CONFIRM`; anything else aborts. The escalation then becomes failed ("operator confirmed not created"). Next time the member opens the conversation, they're told their earlier request didn't reach the support system and can create the ticket again.

**Rules.** `--operator` (2 to 80 characters) and `--note` (20 to 1,000 characters) are required, except with `--show`. Only uncertain escalations can be resolved. Every action and every refusal is recorded in the escalation history with your name, note and the evidence. Your name and note are never shown to the member. Exit codes: `0` done, `1` refused (the reason is printed), `2` usage error.

## How it's organised

`routes/` validates input and shapes responses. `services/` holds every rule: `membershipRules` (pure functions of "today"), `intentService` (keyword tables), `responderService`, `conversationService`, `escalationService` (claim, Jira call, finalize, reconcile), `escalationPayload` (the single source of the preview, the ticket text and `preview_version`), and `jiraClient` (the only code that talks to Jira). `db/schema.sql` holds all the tables. `test/` holds the tests and the stand-in Jira.
