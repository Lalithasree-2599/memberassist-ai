# MemberAssist AI

A membership support assistant for professional associations. Members log in, ask about their membership in plain language and get instant answers from their own record. When the assistant can't help, it hands the conversation to staff as a Jira Service Management ticket, exactly once.

![Node](https://img.shields.io/badge/Node-22.13%2B-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white)
![Jira](https://img.shields.io/badge/Jira-Service%20Management-0052CC?logo=jira&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-blue)

> **Synthetic data only.** Every member, email address and record in this repository is fictional (`@example.org`). The project is an MVP for demonstration. It is not connected to any real association's systems.

## Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [Prerequisites](#prerequisites)
- [Local setup](#local-setup)
- [Demo accounts](#demo-accounts)
- [Jira configuration](#jira-configuration)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Roadmap](#roadmap)
- [Credits](#credits)
- [License](#license)

## Overview

Membership teams spend much of their day on the same handful of questions: *Am I still a member? When do I expire? Can I renew? What do I owe? What benefits do I get?* The answers already sit in the membership record. MemberAssist AI answers them instantly and consistently, and passes everything else to a person, along with full context.

The core loop:

1. A member logs in and asks a question in a chat workspace.
2. The assistant works out the answer from the member's record and the association's FAQs and policies, using transparent business rules.
3. If the question can't be resolved, or the member asks for a person, the assistant offers to escalate.
4. The member reviews exactly what will be sent and confirms.
5. The server creates one Jira Service Management ticket and shows the member its reference.

The current version answers with deterministic rules, not a language model. The services are deliberately shaped so they can later be exposed as tools for LLM, MCP and voice agents without rewriting the business logic.

## Features

### Membership self-service

- **Status and expiration:** active, expiring soon, grace period, lapsed or suspended, with exact dates.
- **Renewal eligibility:** whether the member can renew, the dues, and any blocker. Blockers are an outstanding balance, expired student verification, suspension, a lapse of more than 12 months, or a renewal window that hasn't opened yet.
- **Dues and balance:** annual, quarterly or monthly installment amounts, plus any outstanding or overdue balance.
- **Benefits:** benefits by category, including the ones paused during a grace period.
- **FAQs and policies:** 25 articles covering topics such as auto-renew, refunds, category changes and missed installments.
- **One source of truth:** every reply, including the membership summary panel, uses the same eligibility rules, so answers never contradict each other.
- **Typo tolerance:** basic correction such as "benfits" to "benefits", with no external library or LLM. It's tuned so that correctly spelled words are never changed.

### Escalation to staff

- **Clear triggers:** an escalation offer appears for unresolved questions, requests for a person, billing disputes and cases that need staff, such as suspension or expired student verification.
- **Full disclosure first:** a preview shows the member exactly what the ticket will contain before anything is sent.
- **Rich tickets:** each ticket carries the member details, the escalation reason, recent conversation history and a unique reference (`[MA-<conversation id>]`).
- **Duplicate prevention:** the design holds up when a member clicks twice, has two tabs open or sends simultaneous requests.
  - A database claim is taken before Jira is called.
  - There is one escalation per conversation.
  - A request is refused if the conversation changed after the member reviewed it.
- **Honest uncertainty:** when Jira's response is unclear (a timeout or a server error), the escalation is marked *uncertain* instead of guessed. An empty or failed search never authorises a second ticket.
- **Operator tooling:** a command-line runbook resolves uncertain escalations. Confirming "not created" requires an independent, complete issue-key scan in Jira and an audit note.

### Security and access

- Five seeded demo logins (there's no sign-up), with bcrypt-hashed passwords.
- Signed sessions that last 8 hours, with a per-install random secret and no built-in fallback.
- Login rate limiting: 5 failures in 15 minutes blocks that email and IP address for 15 minutes.
- Server-side authorization on every request. Another member's conversation returns the same 404 as a conversation that doesn't exist.
- Jira credentials live only in backend environment variables and are never logged.

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI["React + Vite client<br/>login · chat · membership summary · escalation dialog"]
    end
    subgraph Server["Express API (Node)"]
        R["routes/<br/>validation + JSON shapes"]
        S["services/<br/>membershipRules · intentService · spelling<br/>responderService · conversationService<br/>escalationService · escalationPayload"]
        J["jiraClient<br/>the only code that talks to Jira"]
        DB[("SQLite<br/>node:sqlite")]
    end
    JSM["Jira Service Management<br/>(separate test site)"]
    OP["Operator CLI<br/>resolve-escalation.js"]

    UI -- "REST + Bearer token" --> R --> S
    S --> DB
    S --> J -- "HTTPS REST" --> JSM
    OP --> S
```

**Request flow for a question.** The route checks the session and loads the member from the verified token, never from the request. `intentService` corrects obvious typos and matches the question to a topic or FAQ. `responderService` builds the reply from the profile that `membershipRules` works out. The conversation is stored in SQLite.

**Escalation flow.** The member opens the preview, which returns the exact ticket text and a fingerprint of it, then confirms with that fingerprint. Next:

1. The server takes a claim in a short database transaction.
2. It calls Jira once, outside any transaction, with a 10-second limit and no automatic retries.
3. It records the outcome: *created* with the key, *failed* with proof that nothing was created, or *uncertain*.

"Check again" looks for an uncertain ticket by its exact marker, after a 2-minute indexing wait, and can only ever adopt an existing ticket. It never creates one.

The rules are pure functions that take "today" as an input, so every scenario can be tested for any date. The API contract in [docs/api-contract.md](docs/api-contract.md) is the single interface between the client, the server and the tests.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, React Router 7, Vite 8, plain CSS |
| Backend | Node.js (22.13 or newer), Express 5, plain JavaScript (CommonJS) |
| Database | SQLite through Node's built-in `node:sqlite` (WAL mode). Nothing to compile or install |
| Authentication | bcryptjs password hashing, HS256 JWT sessions (jsonwebtoken) |
| Integration | Jira Service Management REST API (customer request create, JQL search, issue read) |
| Configuration | dotenv |
| Testing | Node's built-in test runner (`node:test`), built-in `fetch`, and a local stand-in Jira server |

The server has five runtime dependencies and the client has three, plus Vite and its React plugin.

## Prerequisites

- **Node.js 22.13 or newer.** It was built and tested on Node 26. Check with `node --version`.
- **npm**, which comes with Node.
- **Optional:** a separate Jira Service Management **test** site, needed only for real ticket creation. Everything else works without it, and a local stand-in Jira is included for testing.

No database server, Docker or cloud account is required.

## Local setup

Clone the repository, then start the server and the client in two terminals.

**Terminal 1: the API on http://localhost:3001**

```bash
cd server
npm install
npm run setup     # once: creates server/.env with a random JWT_SECRET
npm run seed      # creates server/data.db with 50 synthetic members (safe to re-run)
npm start
```

**Terminal 2: the web app on http://localhost:5173**

```bash
cd client
npm install
npm run dev
```

Open http://localhost:5173 and log in with one of the demo accounts below.

Notes:

- `npm run setup` never overwrites an existing secret. `server/.env` is gitignored.
- Seeded dates are relative to the day you seed, so re-run `npm run seed` before each demo to keep the scenarios accurate. Re-seeding keeps existing conversations.
- `npm run reset` deletes the local database. Run `npm run seed` afterwards.
- Node prints an "experimental" notice for its built-in SQLite module at startup. This is expected.
- If the API runs somewhere other than port 3001, set `VITE_API_URL` in `client/.env` (see [client/.env.example](client/.env.example)).

## Demo accounts

All five demo accounts share the password **`MemberAssist-Demo-2026`**. It is stored only as a bcrypt hash. This password exists **for local demonstrations with synthetic data only**; never reuse it anywhere else.

| Persona | Email | Scenario to try |
|---|---|---|
| Priya Raman | priya.raman@example.org | Professional, annual. Active and eligible to renew |
| Daniel Kim | daniel.kim@example.org | Early Career, monthly. Expiring in 20 days |
| Sofia Alvarez | sofia.alvarez@example.org | Fellow, quarterly. In the grace period |
| James O'Connor | james.oconnor@example.org | Professional, monthly. Lapsed with an overdue balance |
| Marcus Okafor | marcus.okafor@example.org | Student. Verification expired, so renewal is blocked and escalation is offered |

Things to ask: "What's my membership status?", "Can I renew now?", "How much are my dues?", "What are my benefits?", "How long is the grace period?" or "I'd like to speak to a person."

The other 45 seeded members exist as data only and cannot log in.

## Jira configuration

Escalation needs five settings in `server/.env`. Without them the app runs normally, and escalation tells the member it isn't set up yet.

> **Use a separate Jira Service Management test site and a test API token only. Never use production credentials or real member data.**

1. Create a Jira Service Management site and a service project.
2. Choose an API user who is an **agent** on that project, so it can both raise requests and search for them. Create an API token for it at https://id.atlassian.com/manage-profile/security/api-tokens.
3. Create or pick a request type whose only required fields are **Summary** and **Description**.
4. Look up the service desk ID and the request type ID. [server/README.md](server/README.md#jira-setup) shows how.
5. Add the settings to `server/.env`, using [server/.env.example](server/.env.example) as the template:

   ```
   JIRA_BASE_URL=https://<your-test-site>.atlassian.net
   JIRA_EMAIL=<api user email>
   JIRA_API_TOKEN=<test api token>
   JIRA_SERVICE_DESK_ID=<id>
   JIRA_REQUEST_TYPE_ID=<id>
   ```

6. Restart the server. `GET http://localhost:3001/health` should report `"escalation_configured": true`.

To test the full flow, log in as Marcus Okafor and ask "Can I renew at the student rate?". Then click **Escalate to support**, review the preview and click **Create ticket**. A request titled `[MemberAssist] Marcus Okafor — Student verification expired [MA-<conversation id>]` appears in your service desk, and the app shows its key.

`JIRA_BASE_URL` must use HTTPS. Plain HTTP is accepted only for `localhost` and `127.0.0.1`, which is for the stand-in Jira.

### Resolving uncertain escalations

If Jira doesn't answer clearly, the escalation is marked *uncertain* and the member sees a "still confirming" message. An operator resolves it with:

```bash
cd server
node scripts/resolve-escalation.js --conversation <id> --show
node scripts/resolve-escalation.js --conversation <id> --ticket <KEY> --operator "Name" --note "How the ticket was found"
node scripts/resolve-escalation.js --conversation <id> --confirm-not-created --operator "Name" --note "Why you believe none exists"
```

The full operator runbook is in [server/README.md](server/README.md#operator-runbook-stuck-uncertain-escalations).

## Testing

**Automated tests (server):**

```bash
cd server
npm test
```

The suite runs 109 tests against temporary databases and a local stand-in Jira. It never contacts an external service. It covers:

- authentication, sessions and rate limiting
- cross-member authorization
- the membership rules and reply consistency
- intent matching, with a 30-question self-service benchmark across all five personas
- typo tolerance
- escalation concurrency, uncertain outcomes and reconciliation
- the operator script
- setup and seeding

**Client build check:**

```bash
cd client
npm run build
```

**Stand-in Jira, for manual testing without a Jira site:**

```bash
cd server
npm run jira:standin    # http://127.0.0.1:4010
```

Point `JIRA_BASE_URL` at `http://127.0.0.1:4010` and use any values for the other four settings. You can switch the stand-in into failure modes such as timeouts, errors, dropped connections and search lag through its `/__control` endpoints. [server/README.md](server/README.md#stand-in-jira-for-local-testing-and-qa) lists them.

## Project structure

```
.
├── README.md                  this file
├── LICENSE                    MIT
├── docs/                      the specification set
│   ├── scope.md               scope level, build configuration, exclusions
│   ├── reference-brief.md     reference product research (support-desk patterns)
│   ├── prd.md                 product requirements and business rules
│   ├── decisions.md           scope cuts, technical decisions and trade-offs
│   ├── user-stories.md        user stories with acceptance criteria
│   └── api-contract.md        the API contract all code is built to
├── server/                    Express API
│   ├── index.js / app.js      entry point and app factory
│   ├── config.js              environment settings (values are never logged)
│   ├── routes/                auth, membership, conversations, escalations
│   ├── services/              business rules, intent matching, replies, escalation, Jira client
│   ├── middleware/            authentication, login rate limit, error handler
│   ├── db/                    schema, connection, synthetic seed data
│   ├── scripts/               setup, reset, operator resolution script
│   ├── test/                  automated tests and the stand-in Jira
│   ├── .env.example           settings template (placeholders only)
│   └── README.md              server details, Jira setup, operator runbook
└── client/                    React + Vite web app
    ├── src/api/               API client
    ├── src/auth/              session store, auth context, protected route
    ├── src/pages/             login, workspace, not found
    ├── src/components/        chat, conversation list, membership summary, escalation dialog
    └── .env.example           optional API URL
```

Files that are generated locally and gitignored: `server/.env`, `server/data.db` and `node_modules/`.

## Documentation

The `docs/` folder holds the full specification set that the build follows. Start with [docs/prd.md](docs/prd.md) for the product, [docs/api-contract.md](docs/api-contract.md) for the interface, and [docs/decisions.md](docs/decisions.md) for why things are built the way they are. That includes the duplicate-prevention design and the build-time decisions made during implementation and testing.

## Roadmap

These items are intentionally outside the current MVP:

1. **AI answers on top of the existing services.** Let an LLM interpret questions and call the existing services as tools, with the same eligibility rules and escalation guarantees.
2. **MCP tools.** Expose the membership, knowledge and escalation services through MCP so other AI agents can use them safely.
3. **Live ticket status.** Show members "in progress" or "resolved" next to their ticket reference, by polling Jira or receiving its webhooks.
4. **Background reconciliation and a resolution queue.** A scheduled job that resolves uncertain escalations, and a simple staff list in place of the command-line step.
5. **Renewal and payment hand-off.** A secure link from "you're eligible to renew" to the association's payment page.
6. **Voice channel.** Speech-to-text and text-to-speech in front of the same responder and escalation flow.
7. **Production hardening.** Integration with the association's live membership system or CRM, single sign-on, a staff dashboard, analytics and deployment configuration.

## Credits

MemberAssist AI was scoped, specified and built using **[Sprint Zero](https://github.com/yousuf-labs/sprint-zero)**, a Claude Code toolkit that turns a reference product and a few scoping answers into a complete specification set and a working build, using a team of AI sub-agents. Sprint Zero was created by **[Yousuf Alvi](https://github.com/yousuf-alvi)** with **[Hamza Farooq](https://www.linkedin.com/in/hamzafarooq/)** as part of the Agent Engineering Bootcamp, and is MIT licensed.

The kit's own instructions, agents and examples are not included in this repository; see the original project for those. The product's support-desk patterns were researched from Intercom as a public reference. MemberAssist AI is not affiliated with Intercom or Atlassian.

## License

Released under the [MIT License](LICENSE). The license notice from the original Sprint Zero toolkit is retained as the MIT terms require.
