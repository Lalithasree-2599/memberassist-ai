# Sprint Zero — Scope

## Reference

- **Company URL:** https://www.intercom.com/
- **Repo URL:** not provided

## Build configuration

- **Project type:** web-app
- **Stack profile:** node-react
- **Data layer:** local

A React + Vite UI talks to an Express API. Member data, auth, conversation history and Jira ticket references are stored locally in SQLite, so no hosted database account is needed. The one external dependency is a Jira Service Management test instance, used for escalation.

## Build level

**MVP**

Real login against seeded demo accounts, real membership data in SQLite, and one core loop that works end-to-end: a question, a rule-based answer, and escalation to a real Jira ticket.

## Core loop

The product is MemberAssist AI, a membership support app for professional associations, inspired by Intercom. A member logs in and asks about their membership status, expiration, renewal eligibility, dues or benefits. The app answers from that member's record and the FAQ/policy content. If the question can't be resolved, the member confirms escalation. The backend then creates a real support ticket in Jira Service Management through its REST API, and the app shows the returned ticket reference and saves it with the conversation.

## Product details from scoping

- Seed 50 synthetic member records with varied membership categories, statuses, expiration dates, payment plans and renewal scenarios. Also seed membership policies, benefits and FAQs. All of it is fictional, with realistic-sounding names and no real organizational data.
- Real authentication with seeded demo login accounts tied to seeded members. Login only; there is no sign-up flow.
- Passwords are stored as bcrypt hashes (`bcryptjs`), never in plaintext, including in the seed script's output to the database.
- Server-side authorization: every member-data and conversation endpoint gets the member from the verified JWT, never from a request parameter. A member can never read or change another member's record, conversations or tickets, even with a crafted request.
- Duplicate-ticket protection: a conversation can produce at most one Jira ticket. Repeated or double-clicked escalation requests for the same conversation return the existing ticket reference instead of creating a new one. This is enforced on the server (a unique constraint plus a check before calling Jira) and backed up by disabling the button on the client.
- Jira setup is documented: a short section in the build README plus `.env.example` list the required variables, how to create a test API token, and how to find the service desk and request type IDs.
- Conversation history and Jira ticket references are stored locally in SQLite.
- Responses are rule-based for now (intent matching plus record lookup).
- Backend logic lives in small, reusable services, for example member lookup, renewal eligibility, dues calculation, FAQ search and ticket creation. Each one can later be exposed as an AI agent tool.
- Jira integration targets a separate test environment. Its credentials live only in backend environment variables, never in the frontend or the repo. No production credentials are used.
- Long-term vision, not in this build: evolve into an agentic AI membership support platform with chat and voice.

## Excludes

- Member sign-up (demo accounts are seeded instead)
- Actual LLM integration
- Voice integration
- Telephony
- Payment processing
- Live CRM integration
- Separate support staff dashboard
- Advanced analytics

## Assumptions made during scoping

- [ASSUMED] Jira is an exception to the "local needs no .env" rule. The backend reads optional variables (e.g. `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN`, `JIRA_SERVICE_DESK_ID`, `JIRA_REQUEST_TYPE_ID`) from `server/.env`, which is gitignored and documented in `.env.example`. Everything except escalation runs straight after clone with no configuration.
- [ASSUMED] If the Jira credentials are missing, escalation returns a clear, specific error (e.g. "Escalation isn't configured yet. Jira credentials are missing.") and the server logs which variables are absent at startup. If the Jira call itself fails, the member sees a distinct "couldn't reach the support system, try again" message. Both cases record the failed attempt, neither shows a fake ticket reference, and a failed attempt doesn't block a later retry.
- [ASSUMED] Tickets are created through the Jira Service Management customer request API (`POST /rest/servicedeskapi/request`), authenticated with an API token over basic auth. The request includes the member's question and a short conversation summary.
- [ASSUMED] Demo login accounts are a handful (around 3 to 5) of the 50 seeded members, chosen to cover distinct scenarios (active, expiring soon, lapsed, on a payment plan). They share one documented demo password, which is stored hashed. (Approved: no sign-up.)
- [ASSUMED] There is no admin role, since the staff dashboard is excluded. Server-side authorization is limited to "own records only".
- [ASSUMED] Rule-based responses use keyword and intent matching. When nothing matches with confidence, the app treats the question as unresolved and offers escalation.
