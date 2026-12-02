# Decisions

_Sprint Zero build compared to Intercom. Level: MVP._

## Why this document exists

MemberAssist AI is a membership support assistant for a fictional professional association. Members log in, ask about their status, renewal, dues or benefits, get an answer from their own record and the association's policies, and can escalate anything unresolved into a real Jira Service Management ticket. We modelled it on Intercom, which pairs an AI agent (Fin) with a full helpdesk. Intercom is a large platform. This build is an MVP whose only job is to prove that one loop works end-to-end with real data and real login: ask, answer, escalate.

Every scope cut below traces back to that goal or to an exclusion you approved in `docs/scope.md`. The technical decisions record how the build is put together, what else was considered, and what each choice costs. The most attention goes to the places where mistakes would hurt: private member data, login, and never creating duplicate Jira tickets.

## Scope decisions

### Answers come from rules, not AI

- **Reference does:** Fin, an AI agent built on a large language model, reads the question, retrieves knowledge and writes an answer.
- **We chose to:** match each question to a known topic (status, renewal, dues, benefits, policy, request for a human) using keywords, and build the answer from the member's record and fixed rules.
- **Reason:** LLM integration is an approved exclusion. Rules are enough to prove the core loop, and the answer logic is written as reusable services that a future AI agent can call as tools.

### One web chat screen instead of an embeddable Messenger

- **Reference does:** a Messenger widget that sits inside any website or app, with spaces for help articles, news, tickets and tasks.
- **We chose to:** build a single chat workspace inside our own web app, with a conversation list, the chat, and a membership summary.
- **Reason:** the core loop only needs one place to ask and answer. Embedding and widget customisation add nothing to proving the loop.

### Web chat only, no other channels

- **Reference does:** chat, email, WhatsApp, SMS, Slack and social channels, all in one inbox.
- **We chose to:** support web chat only.
- **Reason:** the core loop is a single conversation flow. Every extra channel multiplies setup without changing what we're proving at MVP.

### No voice or phone

- **Reference does:** Fin Voice answers phone calls with the same AI agent.
- **We chose to:** leave voice and telephony out entirely.
- **Reason:** voice integration and telephony are approved exclusions. Voice is part of the long-term vision, and the architecture leaves room for it (see "Future extensibility").

### A small seeded knowledge table instead of a Knowledge Hub

- **Reference does:** a Knowledge Hub that pulls together help articles, internal docs and synced sources to power the AI, agents and the help center.
- **We chose to:** seed fixed tables of FAQs, membership policies and benefits per category, each tagged with keywords for matching.
- **Reason:** the core loop needs answers from "membership records and FAQs", nothing more. A content management system is outside an MVP.

### No public help center

- **Reference does:** a browsable self-serve help center of articles.
- **We chose to:** surface FAQ content only through chat answers.
- **Reason:** the core loop is conversational. Browsing articles is a separate journey.

### Business rules live in code, not in a training interface

- **Reference does:** lets admins teach Fin procedures and policies, and test them with AI-driven simulations before go-live.
- **We chose to:** write the approved membership rules into backend services and test them with a scripted set of 30 questions.
- **Reason:** the rules are fixed and approved for this MVP, so there is nothing for an admin to configure yet. The scripted question set gives a repeatable pass/fail measure.

### Member data comes from local synthetic records, not live integrations

- **Reference does:** pulls live customer data and takes actions in other systems through data connectors and MCP.
- **We chose to:** use 50 synthetic member records stored locally, read through our own services.
- **Reason:** live CRM integration is an approved exclusion, and no real organisational data may be used. Our services have the same shape a connector would have, so swapping in a real data source later changes one layer.

### Five demo login accounts instead of sign-up

- **Reference does:** identifies customers who are already logged into the company's own product.
- **We chose to:** seed five demo login accounts covering distinct scenarios. The other 45 members exist as data only and can't log in. There is no sign-up.
- **Reason:** member sign-up is an approved exclusion. Five personas cover every scenario a demo needs.

### Fixed escalation triggers instead of configurable rules and guidance

- **Reference does:** lets admins write escalation rules on customer data and natural-language guidance for when Fin should hand off.
- **We chose to:** escalate on four fixed triggers: no confident match, a direct request for a human, a rule outcome that needs staff (suspended, student re-verification, lapsed over 12 months), and billing-dispute or refund wording.
- **Reason:** the core loop needs escalation to happen reliably, not to be configurable.

### The member always confirms before a ticket is created

- **Reference does:** Fin can hand off automatically when a rule matches.
- **We chose to:** always offer escalation and wait for the member's explicit confirmation, in a dialog that lists everything that will be sent to Jira, including their email.
- **Reason:** the scope requires the member to confirm escalation, and showing every field before sending is the honest way to share personal data with another system.

### A rule-built handoff summary, not an AI-written one

- **Reference does:** Fin writes a summary of the conversation as an internal note for the human agent.
- **We chose to:** include the member's key record fields, the unresolved question, the escalation reason and the last 10 messages, assembled by code.
- **Reason:** handoff context is what makes the ticket useful to staff, which is part of the core loop. Writing it with AI is excluded.

### No human-in-the-loop approvals

- **Reference does:** Fin can pause to ask a teammate for approval and then finish the conversation itself.
- **We chose to:** route anything needing staff to a Jira ticket and stop there.
- **Reason:** approvals need a staff-facing tool, and a staff dashboard is an approved exclusion.

### Jira Service Management replaces the helpdesk inbox

- **Reference does:** a shared omnichannel inbox where human agents work conversations, with Copilot, workflows and routing.
- **We chose to:** send escalations to a Jira Service Management test project and build no staff screens of our own.
- **Reason:** a separate support staff dashboard is an approved exclusion. Jira gives staff a real working queue at no build cost.

### Ticket reference only, no live status in the app

- **Reference does:** shows customers live ticket status in the Messenger and by email.
- **We chose to:** show and store the Jira ticket reference, with no status flowing back from Jira.
- **Reason:** the core loop ends at "displays the returned ticket reference". Status sync is follow-on work.

### No outbound messaging or product tours

- **Reference does:** proactive onboarding, education and notification messages, tours and checklists.
- **We chose to:** omit them.
- **Reason:** the core loop is member-initiated support.

### No analytics, reporting or AI improvement suggestions

- **Reference does:** dashboards across the AI, agents and help center, plus content-gap suggestions and quality insights.
- **We chose to:** omit all of them. Success is measured by the PRD's scripted test runs.
- **Reason:** advanced analytics is an approved exclusion.

### No auto-translation

- **Reference does:** translates conversations across languages.
- **We chose to:** support English only.
- **Reason:** language support doesn't change whether the core loop works.

### One integration (Jira), no marketplace, no public API

- **Reference does:** 450+ integrations, a public REST API, SDKs and webhooks, and Fin can run on top of other helpdesks.
- **We chose to:** integrate only with Jira Service Management. Our API exists solely for our own web app.
- **Reason:** the core loop names exactly one external system.

### No payments in the app

- **Reference does:** connects to billing tools such as Stripe.
- **We chose to:** tell members what they owe and when it's due, but not take payment.
- **Reason:** payment processing is an approved exclusion.

### Escalated conversations stay readable but aren't escalated again

- **Reference does:** an ongoing shared thread between the customer, Fin and agents.
- **We chose to:** allow one ticket per conversation. After escalation, the member can keep typing for their own record, but new messages don't go to Jira and escalation isn't offered again. A new issue means a new conversation (a must-have).
- **Reason:** one-conversation-one-ticket is the simplest rule that makes duplicate prevention provable, and that guarantee is part of the core loop.

## Technical decisions

Each decision states what we chose, the alternatives we considered, the trade-offs we're accepting, and why.

**Where each requested area is covered**

| Requested area | Decision(s) below |
|---|---|
| Application architecture and folder structure | Stack; Application architecture and folder structure |
| SQLite schema, relationships and seed data | SQLite database schema and relationships; Seed data |
| JWT, bcrypt and server-side authorization | Login, passwords and sessions; Basic login rate limiting; Server-side authorization |
| React frontend architecture | React frontend architecture |
| Express backend and reusable services | Express backend architecture and reusable services |
| Rule-based intent matching and business logic | Rule-based intent matching; Membership business logic |
| Jira Service Management REST API | Jira Service Management REST API integration |
| Concurrency, duplicate prevention, uncertain outcomes | Duplicate ticket prevention; Classifying Jira responses; Uncertain outcome reconciliation (including the rules that must never be broken) |
| Environment variables and credentials | Environment variables and credential management |
| Error handling, logging and testing | Error handling; Logging; Testing strategy |
| Future LLM, MCP and voice | Future extensibility |

### Stack: node-react with a local data layer

- **We chose:** a React (Vite) frontend, an Express backend, and local SQLite storage, with our own login tokens and bcrypt-hashed passwords. Plain JavaScript, no TypeScript.
- **Alternatives considered:**
  - Next.js. One app, but it blurs the frontend/backend split the two engineers build in parallel.
  - FastAPI with React. It adds a second language to install and read.
  - Supabase. Real hosted Postgres, but it needs an account and keys before the app will even start.
- **Trade-offs:** there are two dev servers to run (UI and API), and SQLite isn't a multi-server production database.
- **Reason:** the local data layer means everything except escalation runs straight after clone, with no accounts. It's Sprint Zero's default profile, so the build stays predictable, and it's easy for non-developers to read.

### Build level: MVP

- **We chose:** MVP.
- **Alternatives considered:** clickable, which can't prove a real Jira ticket or real login, and Prod, which adds polish beyond the goal.
- **Trade-offs:** not every screen gets loading and empty states, and not every loop gets an error-path test.
- **Reason:** the goal is to show the idea actually works. Where the PRD asks for specific error handling (Jira outcomes, login limits, privacy), we build and test it, because those are part of the core loop's correctness rather than polish.

### Application architecture and folder structure

- **We chose:** two folders at the repo root, `server/` (Express API, port 3001) and `client/` (React app, port 5173). The frontend calls the API directly at a configurable address, and the API allows that one origin.

  ```
  server/
    index.js              starts the server
    app.js                builds the Express app (also used by tests)
    config.js             reads and checks environment variables
    db/
      connection.js       opens SQLite, turns on foreign keys and safe concurrency settings
      schema.sql          all tables
      seed.js             50 members, 5 logins, categories, benefits, FAQs, policies
    middleware/
      requireAuth.js      checks the login token, sets the current member
      loginRateLimit.js   failed-login counter
      errorHandler.js     turns errors into the standard response shape
    routes/               thin HTTP layer: auth, me, conversations, escalations
    services/             all business logic (see "Express backend architecture")
    scripts/
      resolve-escalation.js   operator tool for stuck uncertain escalations
    test/                 API tests and the stand-in Jira server
  client/
    src/
      main.jsx, App.jsx   app entry and routes
      api/client.js       one place that talks to the API
      auth/               login state and protected-route wrapper
      pages/              LoginPage, WorkspacePage, NotFoundPage
      components/         ConversationList, ChatThread, MessageInput,
                          MembershipSummary, SuggestedQuestions, EscalationDialog
  ```

- **Alternatives considered:**
  - A single combined app.
  - A Vite proxy so the frontend and API share one address.
  - A shared code package between client and server.
- **Trade-offs:** cross-origin access has to be configured, which is one setting with a sensible default. Folders are organised by role rather than by feature, which is easier to scan at this size but would need regrouping if the app grew a lot.
- **Reason:** this matches the Sprint Zero catalog, gives each engineer a folder they fully own, and keeps every file small enough to read on a screen recording.

### SQLite database schema and relationships

- **We chose:** one SQLite file (`server/data.db`, gitignored), opened through Node's built-in `node:sqlite` module (`DatabaseSync`) with these settings:
  - `PRAGMA foreign_keys = ON`, so links between tables are enforced.
  - `PRAGMA journal_mode = WAL`, so reads don't block the single writer.
  - `PRAGMA busy_timeout = 5000`, so a briefly locked database waits up to 5 seconds instead of failing.

  The schema lives in `server/db/schema.sql` and is applied on seed and on server start (`CREATE TABLE IF NOT EXISTS`). Money is stored as whole cents and calendar dates as `YYYY-MM-DD` text. Timestamps are ISO-8601 UTC text. Random IDs are 12-character URL-safe strings made with Node's `crypto`.

  **Relationships**

  ```
  categories 1 ──< members 1 ──○ users            (only 5 members have a user row)
                   members 1 ──< conversations 1 ──< messages
                                 conversations 1 ──○ escalations 1 ──< escalation_events
  categories 1 ──< benefits
  knowledge_articles  (standalone)
  ```

  `1 ──<` means one-to-many. `1 ──○` means one-to-zero-or-one, enforced by a unique foreign key.

  **categories**

  | Column | Type | Rules |
  |---|---|---|
  | code | TEXT | Primary key. One of `student`, `early_career`, `professional`, `fellow`, `retired` |
  | name | TEXT | Not null |
  | annual_dues_cents | INTEGER | Not null, ≥ 0 |
  | eligibility_note | TEXT | |

  **members**

  | Column | Type | Rules |
  |---|---|---|
  | id | TEXT | Primary key (random) |
  | member_number | TEXT | Not null, unique (e.g. `M-10432`). The stable key the seed updates by |
  | first_name, last_name | TEXT | Not null |
  | email | TEXT | Not null, unique, lower-cased, `@example.org` |
  | category_code | TEXT | Not null, references `categories.code` |
  | stored_status | TEXT | Not null, `active` or `suspended`. Other statuses are worked out from dates |
  | join_date | TEXT | Not null |
  | expiration_date | TEXT | Not null |
  | payment_plan | TEXT | Not null, `annual`, `quarterly` or `monthly` |
  | balance_due_cents | INTEGER | Not null, default 0, ≥ 0 |
  | balance_due_date | TEXT | Null when the balance is 0 |
  | auto_renew | INTEGER | Not null, 0 or 1 |
  | student_verified_until | TEXT | Null unless the category is `student` |
  | created_at, updated_at | TEXT | Not null |

  **users** (login accounts, exactly five rows)

  | Column | Type | Rules |
  |---|---|---|
  | id | TEXT | Primary key (random) |
  | member_id | TEXT | Not null, unique, references `members.id` |
  | email | TEXT | Not null, unique, lower-cased, same as the member's email |
  | password_hash | TEXT | Not null, bcrypt hash only |
  | created_at | TEXT | Not null |

  **benefits**

  | Column | Type | Rules |
  |---|---|---|
  | id | INTEGER | Primary key, auto-increment |
  | category_code | TEXT | Not null, references `categories.code` |
  | title, description | TEXT | Not null |
  | paused_in_grace | INTEGER | Not null, 0 or 1 (1 for voting rights and member event rates) |

  **knowledge_articles**

  | Column | Type | Rules |
  |---|---|---|
  | id | INTEGER | Primary key, auto-increment |
  | kind | TEXT | Not null, `faq` or `policy` |
  | title | TEXT | Not null (the question, for FAQs) |
  | answer | TEXT | Not null |
  | keywords | TEXT | Not null, comma-separated lower-case terms used for matching |

  **conversations**

  | Column | Type | Rules |
  |---|---|---|
  | id | TEXT | Primary key (random, so not guessable) |
  | member_id | TEXT | Not null, references `members.id` |
  | title | TEXT | The first member message, cut to 80 characters. Null until the first message |
  | channel | TEXT | Not null, default `web` |
  | created_at, updated_at | TEXT | Not null |

  Index: `(member_id, updated_at DESC)` for the conversation list.

  **messages**

  | Column | Type | Rules |
  |---|---|---|
  | id | INTEGER | Primary key, auto-increment |
  | conversation_id | TEXT | Not null, references `conversations.id` |
  | role | TEXT | Not null, `member` or `assistant` |
  | body | TEXT | Not null, 1 to 1,000 characters for member messages |
  | intent | TEXT | The detected topic (assistant rows) |
  | resolved | INTEGER | 0 or 1 (assistant rows) |
  | escalation_offer_state | TEXT | Null (no offer), `open`, `declined`, `accepted` or `expired`. Only the newest assistant message can be `open`. Sending a new message expires older open offers |
  | escalation_reason | TEXT | Set when there is an offer: `no_match`, `human_requested`, `billing_dispute`, `suspended`, `student_verification_expired` or `lapsed_over_12_months` |
  | created_at | TEXT | Not null |

  Index: `(conversation_id, id)`.

  **escalations** (at most one per conversation)

  | Column | Type | Rules |
  |---|---|---|
  | id | INTEGER | Primary key, auto-increment |
  | conversation_id | TEXT | Not null, **unique**, references `conversations.id`. This is the database-level duplicate guard |
  | member_id | TEXT | Not null, references `members.id` |
  | state | TEXT | Not null, `in_progress`, `created`, `failed` or `uncertain` |
  | reason | TEXT | Not null, the escalation reason code |
  | trigger_message_id | INTEGER | Not null, references `messages.id`. The member message that led to the offer, so a retry after failure uses the original question and reason |
  | jira_issue_key | TEXT | Unique when not null. Required when the state is `created`, enforced by a check |
  | attempt_started_at | TEXT | Not null. When the current attempt was claimed. Drives the 2-minute indexing wait, the stale check and the 24-hour limit |
  | attempt_count | INTEGER | Not null, default 1 |
  | last_error_code | TEXT | e.g. `JIRA_NOT_CONFIGURED`, `JIRA_REJECTED`, `JIRA_TIMEOUT`, `JIRA_SERVER_ERROR` |
  | last_error_detail | TEXT | A short, credential-free description |
  | last_reconciled_at | TEXT | When the last Jira search ran. Drives the 30-second search limit |
  | resolved_by | TEXT | `system` or `operator` |
  | created_at, updated_at | TEXT | Not null |

  **escalation_events** (append-only audit trail)

  | Column | Type | Rules |
  |---|---|---|
  | id | INTEGER | Primary key, auto-increment |
  | escalation_id | INTEGER | Not null, references `escalations.id` |
  | event | TEXT | Not null: `claimed`, `created`, `failed`, `uncertain`, `not_configured`, `search_found`, `search_empty`, `search_error`, `late_success`, `operator_ticket_recorded`, `operator_confirmed_not_created`, `operator_refused` |
  | detail | TEXT | Credential-free JSON (e.g. the Jira status code, the found key). Operator events store the operator name, audit note and the evidence gathered |
  | created_at | TEXT | Not null |

  Database rules (allowed values, uniqueness, links) back up the code's own checks.
- **Alternatives considered:**
  - Putting passwords on the members table.
  - Storing knowledge as JSON files.
  - Using an ORM (Prisma, Sequelize).
  - Using PostgreSQL in Docker.
- **Trade-offs:** hand-written SQL is a little more verbose than an ORM. SQLite allows one writer at a time, which is no issue for a demo and is in fact what makes the escalation claim simple. Money in cents means formatting on display.
- **Reason:** a separate users table keeps the 45 data-only members completely free of credentials. Cents avoid rounding errors in installment maths. Built-in `node:sqlite` replaced the catalog default `better-sqlite3` at build time, with your approval. This machine runs Node 26, where `better-sqlite3` would need native compilation on Windows. `node:sqlite` is built into Node, so there's nothing to install. It's synchronous (simpler code) and supports the `BEGIN IMMEDIATE` locked transactions that duplicate prevention depends on. The trade-off is an "experimental" notice from Node at startup. The events table gives a full audit trail for every escalation attempt, as the scope requires.

### Seed data

- **We chose:** a repeatable seed script that builds the five categories and their benefits, about 25 FAQs and policies, and 50 members from a scenario table that spreads them across every category, status, payment plan and renewal outcome, with at least two per scenario. Names are realistic and varied. Every email uses the reserved `example.org` domain, so no real address is ever used. All dates are offsets from the day the seed runs. Five members get login accounts, with the shared demo password hashed before it's saved:
  1. Active and eligible to renew.
  2. Expiring soon, on a monthly plan.
  3. In the grace period.
  4. Lapsed, with an overdue balance.
  5. A Student with expired verification.

  Re-running the seed updates members by member number (refreshing dates) and replaces the knowledge tables, but keeps conversations and escalations. A separate reset command deletes the database file for a clean start.
- **Alternatives considered:**
  - A fake-data library such as Faker.
  - Fixed calendar dates.
  - Wiping everything on every seed.
- **Trade-offs:** a hand-written name list is a bit more work up front. Relative dates mean screenshots taken on different days show different dates.
- **Reason:** no extra dependency, and the output is the same on every run. Relative dates were approved so scenarios never go stale. Keeping conversations across re-seeds protects escalation history and its Jira links.

### Login, passwords and sessions

- **We chose:**
  - **Login:** a login endpoint checks the email and password against the users table with `bcryptjs` (cost factor 10). When the email is unknown, it still runs a comparison against a dummy hash, so response time doesn't reveal which emails exist.
  - **Token:** on success it returns a signed JSON Web Token (`jsonwebtoken`, HS256) that holds the user ID and member ID and expires in 8 hours.
  - **Signing secret:** it comes from `JWT_SECRET` and is required. There is no built-in fallback. A one-time `npm run setup` command in `server/` creates `server/.env` from `.env.example` if it's missing, and fills `JWT_SECRET` with 48 cryptographically random bytes (Node `crypto.randomBytes`, base64url). It never overwrites an existing secret. The server refuses to start, with a clear message, if `JWT_SECRET` is missing or shorter than 32 characters. Automated tests generate their own random secret for each run.
  - **Browser:** the browser keeps the token in local storage, restores the session on reload by asking the API "who am I", and removes the token on logout.
  - **Limits:** there is no sign-up, password reset or "remember me".
- **Alternatives considered:**
  - Server-side sessions in a secure cookie. This is safer against malicious page scripts, but needs cross-site request forgery protection and cookie settings across two ports.
  - The native `bcrypt` package. It's faster, but needs a compiler on Windows.
  - Passport.js or Supabase Auth.
  - A server-side token block list so logout takes effect immediately.
  - A built-in fallback secret (the catalog default). Rejected at review: a secret shipped in the repo is known to everyone, so anyone could forge a token.
  - Generating a secret in memory at every start. Every restart would log everyone out.
- **Trade-offs:**
  - A token in local storage could be read by a malicious script injected into the page.
  - After logout, a copied token stays valid until it expires (at most 8 hours).
  - `bcryptjs` is slower than native, which doesn't matter for five accounts.
  - There's one extra setup step (`npm run setup`) before the first start.
- **Reason:** this is the catalog's local auth pattern, hardened so that no shared secret ships with the code. Each machine gets its own random secret with one command. It's honest about its limits on synthetic demo data. Secure cookies and a block list are noted for a later version.

### Basic login rate limiting

- **We chose:** a small purpose-built module (about 30 lines) that counts failed logins per lower-cased email plus network address. After 5 failures within 15 minutes, further attempts for that pair are refused for 15 minutes, even with the correct password, with a "too many attempts" response. A successful login clears the count. Counts live in memory.
- **Alternatives considered:**
  - The `express-rate-limit` library. It doesn't cleanly support "a success resets the failures", and keying by email needs custom code anyway.
  - Storing counts in SQLite.
  - Account lockout.
- **Trade-offs:** counts reset on server restart and aren't shared across server instances. Keying on email plus address means one person can't lock out a member from a different address, but a determined attacker switching addresses isn't stopped.
- **Reason:** it stops basic password guessing at almost no cost and with no dependency. The assumed thresholds (5 attempts, 15 minutes) are easy to change in one place.

### Server-side authorization

- **We chose:** a login check on every route except login. It verifies the token and sets the current member from the token, never from the request. Every service that touches member data takes the member ID as an explicit first input, and every database query for conversations, messages and escalations includes "belongs to this member" in its filter. Ownership lookups return nothing for another member's item, and the route answers "not found", exactly as it would for an item that doesn't exist. Conversation IDs are random strings, not sequential numbers.
- **Alternatives considered:** checking ownership in each route after fetching, a roles-and-permissions library, and SQLite row-level views.
- **Trade-offs:** every query carries an extra condition, and a developer must remember to pass the member ID. API tests that attempt cross-member access catch any miss.
- **Reason:** privacy has to hold against hand-crafted requests, not only through the UI. Filtering in the query means a forgotten check returns nothing rather than leaking data. Identical "not found" responses and random IDs stop anyone from discovering other members' conversations.

### React frontend architecture

- **We chose:**
  - **Routing:** React with `react-router-dom` and three routes: login, the workspace (protected), and not found.
  - **Session:** an auth context holds the session and exposes log in, log out and the current member. A protected-route wrapper redirects to login when there's no valid session.
  - **API calls:** a single API module adds the token to every request, turns responses into either data or a typed error, and on any "unauthenticated" response clears the session and returns to login with the "session expired" message.
  - **State:** page state lives in plain React state (`useState`/`useReducer`), with no global store or data-fetching library.
  - **Escalation dialog:** it runs as a small explicit state machine: closed → loading preview → reviewing → submitting → in progress (checks status every 2 seconds, up to 30 seconds) → created / uncertain / failed / not configured / conversation changed. Each state has one message and one set of buttons.
  - **Styling:** one plain CSS file.
- **Alternatives considered:**
  - Redux or Zustand for state.
  - React Query for data fetching.
  - A component library (MUI, Chakra) or Tailwind.
  - Next.js pages.
- **Trade-offs:** some fetch-and-loading logic repeats across components, and plain CSS means building a few simple components (dialog, badges) by hand.
- **Reason:** the app has three screens. Adding libraries would add more concepts than they remove. The explicit dialog states make it impossible to show a success message for anything other than a stored ticket key, and give QA stable, predictable screens to drive.

### Express backend architecture and reusable services

- **We chose:** three thin layers.
  1. **Routes:** check input, call a service, and shape the response.
  2. **Services:** hold all the logic.
  3. **The database and the Jira client:** reached only through services.

  The services, each a small file with plain inputs and outputs:
  - `memberService`: get the member profile and summary.
  - `membershipRules`: work out status, renewal eligibility, dues and installments, and benefits by status. These are pure functions that take "today" as an input.
  - `knowledgeService`: search FAQs and policies, list benefits for a category.
  - `intentService`: classify a message into a topic.
  - `responderService`: turn a classified message plus the member's data into a reply and a resolved or unresolved flag.
  - `conversationService`: create and list conversations, add messages, all scoped to the member.
  - `escalationService`: preview, claim, finalize and reconcile escalations.
  - `jiraClient`: the only code that talks to Jira.

  Errors are thrown as a small application error type (code, HTTP status, member-friendly message) and turned into the standard response by one error handler. Input is checked with a few hand-written helpers.
- **Alternatives considered:**
  - Logic inside route handlers.
  - Class-based controllers or a framework (NestJS).
  - A validation library (Zod, Joi).
- **Trade-offs:** there are more small files than a two-file Express app, and hand-written validation is less thorough than a schema library.
- **Reason:** the scope asks for services that can later become AI agent tools, and a pure, plain-input, plain-output function is exactly the shape a tool needs. Passing "today" in makes every date rule testable for any scenario. Keeping Jira behind one client is what lets tests swap in the stand-in Jira.

### Rule-based intent matching

- **We chose:**
  - **Normalising:** each message is lower-cased and stripped of punctuation.
  - **Overrides first:** phrases asking for a human ("talk to someone", "real person", "contact support") and billing-dispute words ("charged twice", "refund", "dispute") take priority and lead straight to an escalation offer.
  - **Scoring:** otherwise each topic (status, expiration, renewal, dues and balance, benefits, greeting/help) has weighted keywords and phrases. The highest-scoring topic wins if it clears a minimum score and leads the runner-up by a margin.
  - **FAQ fallback:** if no topic wins, the FAQ and policy search scores articles by keyword overlap and answers with the best match above a threshold.
  - **Escalation offer:** anything below both thresholds is unresolved and gets an escalation offer.
  - **Tuning:** the keyword tables and thresholds live in one file, tuned against the 30-question test set.
- **Alternatives considered:**
  - Plain regular expressions per question.
  - A fuzzy-matching or language library (`natural`, `fuse.js`).
  - Embeddings or an LLM, which are excluded.
- **Trade-offs:** unusual phrasings and typos will miss and escalate unnecessarily, and multi-part questions get one answer for the strongest topic. Common single-letter typos are now tolerated (build-time resolution 14); larger misspellings still miss.
- **Reason:** keyword scoring is transparent (anyone can read why a question matched), has no dependencies, and fails safe, because a miss becomes an escalation offer rather than a wrong answer. The test set measures the gap honestly. The whole matcher sits behind `intentService`, so an LLM can replace it later without touching anything else.

### Membership business logic

- **We chose:** the approved rules from PRD section 13 implemented as pure functions in `membershipRules`.
  - **Status:** Suspended overrides everything. Otherwise status comes from the days until or since expiration (active, expiring soon at 60 days or fewer, grace period up to 30 days after, lapsed beyond that).
  - **Renewal eligibility:** checks each condition in order and returns every blocking reason with its code, so the reply can say exactly what's wrong and whether staff are needed.
  - **Dues:** annual, quarterly (+3%) or monthly (+5%) installments, worked out in cents and rounded to the cent at the end.
  - **Benefits:** filtered by status.

  "Today" is the server's local date. All replies are assembled from these results, never written separately.
- **Alternatives considered:**
  - Rules stored in the database or a rules engine (json-rules-engine).
  - Storing status rather than working it out.
- **Trade-offs:** changing a rule means a code change, and the server's time zone defines "today".
- **Reason:** the rules are approved and fixed for the MVP, and pure functions are the easiest thing to test exhaustively. Working out status from dates means seeded scenarios stay correct as the calendar moves. Returning reason codes rather than sentences keeps the logic reusable as a future agent tool.

### Jira Service Management REST API integration

- **We chose:**
  - **Creating:** `jiraClient` creates tickets through the Jira Service Management customer request API (`POST /rest/servicedeskapi/request`) with the configured service desk ID, request type ID, and a plain-text summary and description. It authenticates with the API user's email and API token over HTTPS basic authentication.
  - **Summary format:** `[MemberAssist] <member name> — <topic> [MA-<conversation id>]`.
  - **Description:** built by the same function that builds the confirmation dialog preview.
  - **Searching:** reconciliation searches use the Jira Cloud search API (`/rest/api/3/search/jql`). The search is scoped to the service desk's project (its key is looked up from the service desk once and cached), limited to tickets created since shortly before the attempt, and matched on the marker. The code then confirms an exact marker match in each returned summary.
  - **Network:** Node's built-in `fetch` with a 10-second limit per call, and no automatic retries anywhere.
  - **Setup:** the README's Jira setup section covers creating a free Jira Service Management test site, making the API user an agent on the project (needed both to raise requests and to search), creating a request type that needs only summary and description, finding the two IDs, and running a test escalation.
- **Alternatives considered:**
  - The general Jira issue API (`/rest/api/3/issue`). It needs Jira's rich-text document format and bypasses the service desk's request types.
  - A Jira client library (`jira.js`).
  - OAuth 2.0 instead of an API token.
  - Labels or a custom field as the marker. Labels aren't reliably settable through the request API.
- **Trade-offs:** basic authentication with an API token is less granular than OAuth. Text search on the summary depends on Jira's search index, which lags behind creation. The API user needs an agent seat (the free tier includes a few).
- **Reason:** the customer request API is the path the scope names. It respects the service desk's configuration and accepts plain text. An API token is the standard choice for a test environment. The summary marker is visible to staff and searchable, and the exact-match check stops a fuzzy text match from being mistaken for ours.

### Duplicate ticket prevention: one record per conversation, claimed before calling Jira

- **We chose:** the escalations table allows exactly one row per conversation, enforced by the database. When a confirm request arrives, `escalationService` takes a claim inside a single locked transaction. It uses SQLite's `BEGIN IMMEDIATE` mode through `node:sqlite`, which locks out every other writer, including the operator script running in a separate process. Inside the transaction it reads the conversation's escalation row and acts on its state:
  - **No row:** insert as in progress. This request makes the Jira call.
  - **Failed:** move to in progress and increase the attempt count. This request makes the call. This is a retry after a known failure, or a re-confirmation after an operator confirmed no ticket exists.
  - **Created:** return the stored ticket key with no Jira call.
  - **In progress, started under 2 minutes ago:** return "in progress". The app checks the status every 2 seconds.
  - **In progress, started over 2 minutes ago** (e.g. the server restarted mid-call): change to uncertain, then follow the reconciliation rules.
  - **Uncertain:** never create anything. Follow the reconciliation rules.

  Before the claim, the server checks Jira is configured. If it isn't, it records a failed attempt with the code "not configured" and makes no call. It also rebuilds the escalation content and compares its fingerprint (`preview_version`) with the one the member confirmed. The fingerprint is a SHA-256 over every value that would be sent: the member's record values, worked-out status, included messages and the generated ticket summary and description. If anything differs, including a membership change, it refuses with `409 preview_outdated` and returns the fresh preview. The Jira call happens after the transaction ends, so no lock is held during network calls.

  When the call returns, the result is written with a conditional update that only applies if the row is still the same attempt. A late success is always kept: if the row was already moved to uncertain, it becomes created with the returned key, because a ticket key is proof. A late definite failure doesn't override an uncertain row.
- **Alternatives considered:**
  - Relying on the disabled button.
  - An in-memory lock per conversation (lost on restart, not shared with the operator script).
  - A unique-key check only after calling Jira (too late).
  - A job queue (Redis or BullMQ) to serialise escalations.
- **Trade-offs:** a member whose call is in flight waits up to about 10 seconds, plus polling. A single SQLite writer limits throughput, which is irrelevant at demo scale.
- **Reason:** this is what makes duplicates impossible under simultaneous requests (two tabs, double clicks, scripted bursts), not just repeated clicks. Only the request that wins the claim can call Jira, the database's uniqueness rule is a last line of defence if the code has a bug, and the state survives restarts.

### Classifying Jira responses: success, definite failure or uncertain

- **We chose:** every create call ends in exactly one of three outcomes.
  - **Success:** Jira confirms creation and returns a ticket key. The row becomes created and the key is shown.
  - **Definite failure:** Jira explicitly rejects the request (bad request, bad credentials, no permission, unknown service desk or request type, or "too many requests"), or the connection fails before anything is sent (address not found, connection refused). The row becomes failed with the reason, and the member sees "couldn't reach the support system" with a retry.
  - **Uncertain:** the 10-second limit expires, Jira returns a server error, the connection drops after the request was sent, or Jira reports success but the reply can't be read. The row becomes uncertain and the member sees "We're confirming whether your ticket was created. Please check again in a couple of minutes. We won't create a duplicate."
- **Alternatives considered:** treating timeouts and server errors as failures with automatic retry (the classic way duplicates happen), and retrying with backoff inside the request.
- **Trade-offs:** some escalations that really failed will sit in uncertain until resolved. That's the price of never guessing.
- **Reason:** a timeout or server error doesn't tell us whether Jira created the ticket. Only responses that prove nothing was created count as failures.

### Uncertain outcome reconciliation: only reliable evidence ends uncertainty

- **We chose:** an uncertain escalation is reconciled when the member opens the conversation or clicks "Check again". It never happens on a timer and never by creating a ticket.
  1. **Indexing wait.** For 2 minutes after the uncertain attempt started, no search is run, because Jira's search index can lag behind ticket creation. The member is asked to check back.
  2. **Search.** After the wait, the server searches for the conversation's marker as described in the Jira section. Searches for one escalation run at most once every 30 seconds. Several searches running at once are harmless, because searching is read-only and adoption is a conditional update.
  3. **Outcomes.**
     - **Exactly one exact match:** adopted. The row becomes created and the key is shown.
     - **More than one match:** the earliest is adopted, and the rest are logged and recorded in the event history for staff to merge.
     - **Zero matches:** stays uncertain. An empty search is not proof that no ticket exists, because the index may still be behind or the ticket may have been moved or edited. No re-confirm is offered.
     - **The search errors, times out, is refused or is unreadable:** stays uncertain.
  4. **24-hour limit.** Still uncertain 24 hours after the attempt, the member sees "We couldn't confirm your ticket. Please contact the membership office and quote reference MA-<conversation id>." Searches continue on each check, so a late-appearing ticket is still adopted.
  5. **Operator resolution.** This is the only way an uncertain escalation can lead to a new ticket. The operator runs `node scripts/resolve-escalation.js --conversation <id> --operator "<name>" --note "<text>"` with one of these options:
     - `--ticket <key>`: the script fetches that issue directly from Jira and confirms it exists and that its summary contains the exact marker. Only then does the row become created. Without that verification it refuses.
     - `--confirm-not-created`: the row becomes failed only when the script has gathered **independent, reliable evidence** that no ticket exists. A marker search returning nothing, a failed search or the operator's word alone is never enough. The evidence is an authoritative issue-key scan, described below.
     - `--show`: prints the escalation and its history, and changes nothing.

     The script acts only on uncertain rows, requires the operator's name and an audit note, asks for typed confirmation, and records every action and every refusal, with its evidence, in the event history.

  **The authoritative issue-key scan** (`--confirm-not-created`). Jira issue keys in a project are numbered in creation order, and reading an issue directly by its key goes to Jira's database, not its search index. The scan uses that to check every issue that could be ours:
  1. **Too early is refused.** The scan runs only once 75 minutes have passed since the attempt started. The check window runs from 10 minutes before the attempt to 60 minutes after, so even a very slow Jira has finished, and any index lag for the boundary lookups has long passed.
  2. **Lower bound:** the newest issue created before the window started, found by search. Older issues are fully indexed.
  3. **Upper bound:** the newest issue in the project, found by search. Then the next 20 keys after it are read directly, and every one must be "not found", which proves there are no newer issues the index hasn't caught up with.
  4. **Direct read of every key in between.** Each one must exist (a deleted or unreadable key makes the evidence incomplete), and its summary must not contain the marker.
  5. **The result decides.**
     - A matching ticket found: refuse, and point the operator to `--ticket`.
     - Any gap, error, unreadable issue, more than 500 keys to check, or an issue found beyond the upper bound: refuse as inconclusive. The row stays uncertain.
     - Only a complete scan with no match lets the operator type `CONFIRM`.

     The audit event records the key range, the number of issues checked, the window, the beyond-the-top probe result, the operator and the note.
- **Alternatives considered:**
  - Treating a successful empty search after the wait as "not created". Earlier draft, rejected at your review.
  - Requiring two empty searches some minutes apart.
  - Automatically giving up to failed after a period.
  - A background reconciliation job.
  - An admin API endpoint. It needs an admin role and login, which brings in staff tooling that's excluded.
  - Operator confirmation backed only by their own manual search. Rejected at review as not independent evidence.
  - Jira's audit log. It isn't available to non-admin API users and doesn't reliably record request creation.
- **Trade-offs:**
  - A genuinely failed escalation can stay stuck in uncertain until an operator acts, and can't be confirmed as not created for at least 75 minutes.
  - In a busy project, or one with deleted issues inside the window, the scan may be inconclusive, and the escalation then stays uncertain.
  - The member is sent to the membership office after 24 hours.
  - The operator needs Jira access and a terminal.

  In exchange, the system can never create a duplicate based on missing evidence.
- **Reason:** this applies both approved corrections. Neither an inconclusive nor an empty search authorises a new ticket. Uncertainty ends only with a verified ticket, or with a complete authoritative scan that proves no ticket exists, plus the operator's audited confirmation.

**Rules that must never be broken.** Engineers and QA build and test against these:

1. No code path moves an escalation from `uncertain` to `failed` except the operator script with `--confirm-not-created`, and only after a complete authoritative issue-key scan with no match.
2. No code path calls Jira's create endpoint for an escalation whose state is `uncertain`, `in_progress` (another request owns the claim) or `created`.
3. A Jira search result can only ever move an escalation to `created` (adopting a found ticket). A search can never enable a create.
4. An empty search, an errored search and a search during the indexing wait all leave the state exactly as it was. Each is recorded as an event (`search_empty` or `search_error`) and has no other effect.
5. A new create call happens only after a successful claim on a row that is absent or `failed`, triggered by the member's explicit confirmation.
6. A ticket key returned by Jira is always stored, even if it arrives late, because it is proof that the ticket exists.

The stand-in Jira tests check rules 1 to 4 directly. For example, an empty search followed by a confirm request must leave the create-call count at zero.

### Environment variables and credential management

- **We chose:** `server/.env` loaded with `dotenv`, documented in `.env.example`, and gitignored along with the database file.
  - **Required:** `JWT_SECRET`, generated locally by `npm run setup` (48 random bytes). There's no fallback, and the server won't start without it.
  - **Optional, with defaults:** `PORT` (3001), `DB_PATH` (`server/data.db`) and `CLIENT_ORIGIN` (`http://localhost:5173`).
  - **Jira (all five or none):** `JIRA_BASE_URL` (must be https), `JIRA_EMAIL`, `JIRA_API_TOKEN`, `JIRA_SERVICE_DESK_ID` and `JIRA_REQUEST_TYPE_ID`.
  - **Frontend:** only an optional `VITE_API_URL`, and never anything secret.

  `config.js` reads all variables in one place at startup. If any Jira variable is missing, it logs the missing names (never values) and marks escalation as "not configured", while the rest of the app runs normally. The token is used only inside `jiraClient`, and the logger strips authorisation headers and any value from a variable whose name contains "TOKEN" or "SECRET". The README states that only a separate Jira test site and a test API token may be used.
- **Alternatives considered:**
  - A secrets manager (Vault, AWS Secrets Manager).
  - The operating system keychain.
  - Storing credentials in the database.
  - Putting Jira config in the frontend.
- **Trade-offs:** the token sits in a plain-text file on the developer's machine, protected only by file permissions and `.gitignore`.
- **Reason:** this is proportionate for a local demo against a test environment, and it meets the scope rule (backend-only credentials, never committed, no production credentials). The all-or-nothing Jira check keeps clone-and-run working.

### Error handling

- **We chose:**
  - **Response shape:** successes return the resource object directly, with lists wrapped in a named key. Every failure uses the flat Sprint Zero shape `{ "error": "short_code", "message": "Member-friendly sentence.", "details": { … } }`. The exact shapes are pinned in `docs/api-contract.md`.
  - **Error codes:** the fixed set in the API contract, including `validation_failed`, `unauthenticated`, `session_expired`, `rate_limited`, `not_found`, `preview_outdated`, `escalation_not_configured`, `jira_unavailable` and `internal_error`.
  - **Escalation states:** escalation results are not errors. They always return the current state (in progress, created, failed with reason, uncertain with guidance), so the app shows the right message.
  - **Input limits:** messages must be 1 to 1,000 characters, checked in the browser and again on the server.
  - **Unexpected errors:** they become a generic "something went wrong" to the member, and the details are logged on the server.
  - **Browser:** network failures show "connection problem" and never leave a half-finished state looking like success.
- **Alternatives considered:** plain HTTP status codes with ad-hoc bodies, and RFC 7807 problem-details responses.
- **Trade-offs:** the codes have to be kept in step between the contract, backend and frontend.
- **Reason:** Sprint Zero rule 7, and the uncertain and in-progress states only work if the app can tell every outcome apart reliably.

### Logging

- **We chose:**
  - **Logger:** a tiny logger wrapping the console that prints one line per event with time, level, event name and IDs.
  - **Events logged:** startup configuration (which settings are present, never values), login success and failure counts, rate-limit blocks, every escalation state change with conversation ID and Jira error code, reconciliation results, and unexpected errors with stack traces.
  - **Never logged:** passwords, tokens, authorisation headers or message text. Member data appears only as IDs.
  - **Durable history:** the escalation events table is the lasting record. Console logs are for whoever is running the server.
- **Alternatives considered:** `pino` or `winston` with structured JSON and log files, and an external logging service.
- **Trade-offs:** no log files, rotation or search. Logs disappear when the terminal closes, apart from escalation history in the database.
- **Reason:** readable terminal output suits the audience. Keeping message text and secrets out of logs protects member privacy even in a demo, and the database events table gives the escalation audit trail without a logging stack.

### Testing strategy

- **We chose:** four layers, run with Node's built-in test runner (`node:test`) and built-in `fetch`, with no test framework dependency.
  1. **Rule tests:** every status, renewal, dues and benefits rule with an injected "today", covering the boundaries (exactly 60, 90 and 30 days, 12 months).
  2. **Intent tests:** the 30-question set as a fixture, reporting the self-service answer rate against the 80% target.
  3. **API tests:** run against the real app on a temporary database. They cover login, the 8-hour expiry, logout, the rate limit (5 failures, then blocked, then reset), cross-member access attempts returning "not found", message validation, the five-logins-only rule, and the escalation preview and its version check.
  4. **Escalation tests against a stand-in Jira:** a small local server that imitates the Jira endpoints we use: create request, service desk lookup, search and direct issue read. It can be told to succeed, reject, return 401, time out, return 500, drop the connection, lag search results, or have gaps in its issue keys. It counts create attempts and tickets created separately. These tests cover:
     - Ten simultaneous confirms on one conversation produce exactly one create call.
     - A timeout becomes uncertain, and nothing is searched during the 2-minute wait (a clock that tests can control).
     - An empty search stays uncertain with no create call.
     - A found ticket is adopted.
     - A late success after the row turned stale-uncertain is kept.
     - Missing configuration is reported correctly.
     - The operator script verifies `--ticket` against Jira. `--confirm-not-created` succeeds only after a complete scan with no match, and refuses when it's too early, when there's a gap, when a match is found or when the search fails.

  On top of these, the QA sub-agent drives the real browser through the Playwright MCP for login, session persistence, logout, protected routes, asking each kind of question, new conversations, and escalation (dialog contents, created, uncertain and failed messages) against the stand-in Jira. Once you've configured the Jira test site, a final smoke run creates one real ticket and confirms its summary, marker and description.
- **Alternatives considered:**
  - Jest or Vitest with supertest.
  - Mocking `fetch` in-process instead of a stand-in server.
  - Testing only against real Jira.
  - Playwright test files instead of the MCP.
- **Trade-offs:** the stand-in Jira only imitates what we've taught it, so the real-Jira smoke run is still needed. `node:test` has fewer conveniences than Jest.
- **Reason:** browser tests prove the member journey. The duplicate-ticket and privacy guarantees can only be proven by firing exact request patterns at the API and controlling what Jira does. A stand-in server exercises the real network code, including timeouts, which in-process mocks would skip. All of it runs before your Jira test environment exists, and without creating junk tickets.

### Future extensibility: LLM integration, MCP tools and voice agents

- **We chose:** to build nothing AI-related now, but to shape the build so it can be added without rewrites.
  - **Services are tool-shaped.** Member profile, status, renewal eligibility, dues, benefits, knowledge search and escalation preview each take plain inputs and return plain data with reason codes. Each maps directly to an LLM tool definition or an MCP tool.
  - **The responder is swappable.** `responderService` takes a message plus the member's context and returns a reply plus a resolved flag. An LLM responder can replace the rule-based one behind the same interface. The rule-based matcher can stay as a fallback, or as a fast path for common questions.
  - **Identity never comes from the model.** Future tools receive the member ID from the authenticated session, never from model output, so the same authorization rules hold for an AI agent.
  - **Escalation stays human-confirmed.** A future agent's escalation tool would return a preview and require the member's explicit confirmation through the same claim and reconciliation path, so all the duplicate protection carries over unchanged.
  - **Channel-ready storage.** Conversations already carry a channel field (always "web" today), and the responder deals only in text. A voice agent would convert speech to text, call the same responder and services, and convert the reply to speech.
- **Alternatives considered:**
  - Building an LLM abstraction or MCP server now.
  - Designing nothing for the future.
- **Trade-offs:** a small amount of structure (explicit inputs, reason codes, a channel field) exists before it's strictly needed.
- **Reason:** the long-term vision is an agentic chat and voice platform. These shapes cost almost nothing now and turn the later work into adding a layer rather than rebuilding the core, while keeping all LLM, MCP and voice work out of this MVP as the scope requires.

## Build-time resolutions

These gaps were found by the tech-lead's pre-build review and resolved before implementation. None of them changes scope.

1. **Where files live.** The build's `.env.example` and README live in `server/` (`server/.env.example`, `server/README.md`). The repo-root README and `.env.example` belong to the Sprint Zero kit and are left untouched.
2. **A runnable stand-in Jira.** Browser QA needs a stand-in Jira it can reach, so the backend ships one (`npm run jira:standin`, port 4010). It has `/__control` endpoints to set its behaviour and read the two counters. These control endpoints exist only on the stand-in, never in the app.
3. **Plain http only on this machine.** `JIRA_BASE_URL` may be plain `http` only for `localhost` or `127.0.0.1` (the stand-in). Every other host must use https.
4. **Not-configured rows.** A "not configured" escalation row is stored with `attempt_count` 0, since nothing was sent to Jira. It still records its trigger message, reason and time.
5. **One label map.** The backend owns a single map from reason codes to labels: `no_match` "No confident match", `human_requested` "Member requested a human", `billing_dispute` "Billing dispute or refund", `suspended` "Membership suspended", `student_verification_expired` "Student verification expired", `lapsed_over_12_months` "Lapsed over 12 months". The ticket summary's topic is that label.
6. **Retrying a failed escalation after a reload.** On opening a conversation whose escalation is `failed` with `can_confirm` true:
   - `jira_rejected` and `jira_unreachable` show the "couldn't reach" message with "Try again".
   - `jira_not_configured` shows only the "not set up" message.
   - `operator_confirmed_not_created` shows the "didn't reach the support system" message.
7. **Time-based tests.** In-process tests inject a clock through `createApp({ now })`. This is test wiring, not an HTTP back door.
8. **Error codes in the database.** `last_error_code` stores the contract's lowercase `failure.code` values.
9. **The losing concurrent request** gets `202 in_progress` immediately, as the contract says, rather than waiting.
10. **QA reports use story numbers.** The real-Jira smoke test is reported as pending until the test site is configured.
11. **Backend build notes** (backend-engineer). These are small choices made while implementing. None of them changes the contract.
    - **Extra folders.** Shared helpers live in `server/lib/` (dates, formatting, IDs, errors, logger, reason labels). The operator script's evidence scan is in `server/scripts/lib/evidenceScan.js`. Seed content is in `server/db/seedData.js`.
    - **Pointing at another env file.** `DOTENV_PATH` can point the server, setup, seed, reset and operator scripts at a different env file. Tests use it so they never touch the real `server/.env`. It isn't a back door: the secret is still required and validated.
    - **Student renewal term start.** Student verification must be valid through the new term's start, taken as the expiration date, or today if the membership has already expired.
    - **"Refund" wording.** Dispute phrases like "want a refund", "charged twice" and "dispute" escalate as `billing_dispute`. The intent for those replies is `dues`, because the contract has no dispute intent. A neutral "What is the refund policy?" gets the refund-policy FAQ.
    - **Phrases that would trigger the wrong topic.** "Auto renew" and "miss an installment" are removed before topic scoring (`TOPIC_EXCLUSIONS` in `intentService`), so their FAQs answer them.
    - **Jira statuses the contract doesn't list** (such as 409 or 422 on create) are classified as uncertain, never as failed. This keeps to "never guess".
    - **Scan time zone.** JQL date literals use the Jira user's time zone. So the operator scan's lower-bound search uses the window start minus 14 hours. This only widens the scan; it can't miss an issue. A probe key beyond the top that can't be read is refused as `incomplete_scan`. If a scan finds both a match and a gap, `match_found` is reported.
    - **Finalize matching.** The confirm result is matched on both `attempt_started_at` and `attempt_count`. If a Jira key arrives after the row was already resolved with a different key, it's recorded as a `late_success` event with `applied: false`, so staff can merge the tickets.
    - **No CONFIRM for `--ticket`.** The script verifies the ticket directly in Jira instead. The contract requires typed `CONFIRM` only for `--confirm-not-created`.
    - **Login validation runs before the rate-limit check,** so a 400 never counts toward the limit. The rate-limit check still runs before any password comparison.
    - **Body parsing comes after authentication.** Protected routes parse the JSON body only after `requireAuth`, so an unauthenticated request gets `401` even if its body is malformed or too large.
11. **Frontend: "Try again" in the dialog.** After a `502`, "Try again" fetches a fresh preview. If its `preview_version` matches the one the member already reviewed, it confirms straight away (Story 16). If it changed, the dialog shows the refreshed details with "This conversation changed. Please review the details again." and waits for "Create ticket". "Try again" in the chat after a reload always opens the dialog for review first.
12. **Frontend: a "Close" button on non-review dialog states.** The uncertain, contact-the-office, failed and error states have a plain "Close" button so the modal can be dismissed. They still never offer "Create ticket", and the contact-the-office state has no "Check again".
13. **Frontend: escalation outcomes also show in the chat.** The chat shows a notice worked out from the conversation's stored escalation status, with the same wording as the dialog. A created ticket's message sits where the ticket was created. Other notices (still confirming, couldn't reach, not set up, contact the office) sit at the bottom with their single action. The notice is hidden while the dialog is open, so the same text never appears twice. After an operator confirms that no ticket was created, the chat notice offers "Escalate to support" if the member cancelled the dialog that opened automatically.
14. **Basic typo tolerance (after manual testing).** "benfits" wasn't recognised. Before matching, `services/spelling.js` corrects a word only when every condition below holds. Words it doesn't change still go through normal matching, and an unresolved question still gets an escalation offer.
    - The word has 4 or more letters and isn't a known word: a keyword, a word from the FAQ text, or a common English word.
    - A keyword is 1 edit away (2 for words of 8 or more letters). An edit is an insertion, deletion, substitution or swap of neighbouring letters.
    - The keyword starts with the same letter.
    - The closest keywords don't belong to different topics.

    The stored message keeps what the member typed. There's no library and no LLM. Alternatives were a fuzzy-matching library (`fuse.js`, `natural`) or simply adding misspellings to the keyword tables. Edit distance needs no dependency and covers typos we haven't seen. The cost is a little more code in the matcher, and misspellings of two or more edits in short words still miss.
15. **Status replies share the renewal result (after manual testing).** An expiring-soon Student with expired verification was told "You can renew now." Status and expiration replies now take any renewal sentence from `profile.renewal`, the same `membershipRules.checkRenewal` result the renewal reply and the membership summary use. Eligible members still see "You can renew now." Blocked members see the highest-priority blocker (student verification, outstanding balance or lapsed over 12 months), in the same order as the renewal reply. Active members' replies are unchanged and make no renewal claim.

## What we'd add next

Ranked by member value per hour of work:

1. **AI answers on top of the existing services.** Let an LLM interpret questions and call the services already built as tools. This is the long-term vision, and because the services are already tool-shaped, the work is mostly prompt design, guardrails and evaluation, not new business logic.
2. **Live ticket status in the app.** Pull status from Jira (by polling or webhooks) so members see "in progress" or "resolved" next to their ticket reference.
3. **Background reconciliation, plus a lightweight resolution queue.** A scheduled job that searches for uncertain escalations without waiting for the member, plus a simple list of stuck ones for operators. This replaces the command-line step.
4. **Renewal and payment hand-off.** A secure link from "you're eligible to renew" to the association's real payment page. It closes the loop on the most common question without building payments.
5. **A voice channel.** Point a speech-to-text and text-to-speech layer at the same responder, services and escalation flow. It's high value for the vision, but costly, so it ranks last for v2.
