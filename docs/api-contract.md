# API contract

_Sprint Zero build. Stack: node-react. Data layer: local. Level: MVP._

This is the single interface that `backend-engineer` implements, `frontend-engineer` consumes and `qa-engineer` validates. It is built from the approved `docs/scope.md`, `docs/prd.md`, `docs/decisions.md` and `docs/user-stories.md`. Where this contract pins a detail that those documents left open, the contract wins. The section "Alignment with decisions.md" lists those details.

## Auth

The backend owns login (local data layer). It exposes `POST /auth/login` and `GET /auth/me`.

- **No sign-up.** `POST /auth/signup` is deliberately not implemented, because sign-up is excluded by the approved scope. Calls to it get the standard `404 not_found` response.
- **No logout endpoint.** Logout is client-side: the browser deletes its stored token. Tokens are stateless and stay valid until they expire (at most 8 hours), as accepted in `docs/decisions.md`.
- **Login.** `POST /auth/login` takes `{ email, password }` and returns `{ access_token, token_type, expires_at, user }`. Only the five seeded demo accounts can log in. Passwords are checked against bcrypt hashes.
- **Tokens.** These are HS256 JWTs signed with `JWT_SECRET`. Claims: `sub` (user ID), `mid` (member ID), `iat`, `exp`. The lifetime is 8 hours.
- **The signing secret is required.** There is no built-in fallback. `npm run setup` (in `server/`) generates a random local development secret: 48 bytes from `crypto.randomBytes`, base64url-encoded, written to the gitignored `server/.env`. It never overwrites an existing value. The server refuses to start if `JWT_SECRET` is missing or shorter than 32 characters, and prints "JWT_SECRET is missing. Run `npm run setup` in the server folder."
- **Sending the token.** Every protected request sends `Authorization: Bearer <access_token>`.
- **Verification.** Protected routes verify the signature and expiry with the backend's own secret.
  - An expired token returns `401 session_expired`.
  - A missing, malformed or wrongly signed token returns `401 unauthenticated`.

**Authorization (server-side, every protected route)**

1. The current member is taken only from the token's `mid` claim. Any member ID, user ID or email in a request body, query or header is ignored.
2. Every conversation, message and escalation lookup filters by the current member. Something owned by another member is treated exactly like something that doesn't exist: the same `404 not_found` status, body and headers.
3. A malformed ID returns that same `404 not_found`, not `400`, so ID format reveals nothing.
4. Authorization is checked before any other work. A request that fails it reads nothing, writes nothing, records nothing and calls Jira for nothing.

**Login rate limiting**

Five failed logins for the same lower-cased email and client network address within 15 minutes block that pair for 15 minutes. While blocked, every attempt, including a correct one, gets `429 rate_limited` with a `Retry-After` header. A successful login clears the pair's count. Counts are held in memory and reset when the server restarts.

## Base URL

`http://localhost:3001` (Express, node-react profile). The frontend runs at `http://localhost:5173` and reads the API address from `VITE_API_URL`, defaulting to `http://localhost:3001`.

**Cross-origin access (CORS).** The API allows the origin `CLIENT_ORIGIN` (default `http://localhost:5173`), the methods `GET` and `POST`, and the headers `Authorization` and `Content-Type`. It exposes `Retry-After`. Credentials (cookies) aren't used.

## Entities

These are the entities exposed by the API.

- `User`: the logged-in demo account, linked to one member. Read-only.
- `MembershipProfile`: the current member's record with worked-out status, renewal eligibility, dues and benefits. Read-only.
- `Conversation`: a chat thread owned by the current member.
- `Message`: one member or assistant message in a conversation. An assistant message may carry an escalation offer.
- `EscalationPreview`: the exact content that will be sent to Jira, plus its version.
- `Escalation`: the single escalation record for a conversation, with its state.

These are internal and not exposed: categories, benefits and knowledge articles (used inside replies and the profile), and escalation events (the audit trail, read by the operator script and tests).

**Why there isn't full CRUD.** The approved stories rule out the usual create, update and delete operations:

- Member records are seeded and read-only. There is no profile editing.
- Conversations can be created but not renamed or deleted.
- Messages can only be appended.
- Escalations are created only through the confirm flow, and changed only by the server and the operator script.

No `PUT`, `PATCH` or `DELETE` endpoints exist.

## Conventions

- **JSON only.** All request and response bodies are JSON (`Content-Type: application/json`). Request bodies are limited to 16 KB. Unknown request fields are ignored.
- **IDs.** Conversation, user and member IDs are 12-character random URL-safe strings (`[A-Za-z0-9_-]{12}`), e.g. `"c8Fz2KqP0wLm"`. Message IDs are integers.
- **Timestamps** are ISO 8601 UTC (`"2026-12-01T21:14:05Z"`). **Calendar dates** are `YYYY-MM-DD` and worked out in the server's local time zone. The profile's `as_of` field is the server's "today".
- **Money** is integer cents in data fields (`balance_due_cents: 2581`). The escalation preview also carries display strings (`"$25.81"`), because those strings are exactly what's sent to Jira.
- **Success responses** return the resource object directly, without a wrapper. Lists are wrapped in a named key, e.g. `{ "conversations": [...] }`.
- **Success status codes:**
  - `200 OK` for reads and idempotent results.
  - `201 Created` when a request created something new.
  - `202 Accepted` when an escalation's outcome isn't final yet (`in_progress` or `uncertain`).
- **Error responses** always use this shape:

  ```json
  { "error": "short_code", "message": "Member-friendly sentence.", "details": { } }
  ```

  `details` is optional and only present where noted.
- **Never in responses:** password hashes, JWT secrets, Jira credentials or other members' data.

## Endpoints

### GET /health

**Purpose:** a liveness check, and whether escalation is configured. Used by QA and the operator.
**Auth:** public
**Request body:** none
**Response:** `200 OK`

```json
{ "status": "ok", "escalation_configured": false, "time": "2026-12-01T21:14:05Z" }
```

**Notes:** never reveals which Jira settings are missing or any of their values. Missing names are logged on the server at startup.

---

### POST /auth/login

**Purpose:** log in with a seeded demo account.
**Auth:** public, rate limited
**Request body:**

```json
{ "email": "priya.raman@example.org", "password": "MemberAssist-Demo-2026" }
```

**Validation:**
- `email`: a required string, trimmed and lower-cased, 3 to 254 characters, containing `@`.
- `password`: a required string, 1 to 200 characters.

**Response:** `200 OK`

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJRbTR2VDhzTHgyUGEiLCJtaWQiOiJIazNuUjd3WWMxWmUiLCJpYXQiOjE3OTY2MDM2NDUsImV4cCI6MTc5NjYzMjQ0NX0.3xg5nY0dQe7Lr1rS0p2vKcT9wU8mZb4HfJ6aN1oPqRs",
  "token_type": "Bearer",
  "expires_at": "2026-12-02T05:14:05Z",
  "user": {
    "id": "Qm4vT8sLx2Pa",
    "member_id": "Hk3nR7wYc1Ze",
    "first_name": "Priya",
    "last_name": "Raman",
    "name": "Priya Raman",
    "email": "priya.raman@example.org"
  }
}
```

**Error responses:**

| Status | Body | When |
|---|---|---|
| 400 | `{ "error": "validation_failed", "message": "Please enter your email and password.", "details": { "fields": { "password": "required" } } }` | A missing or invalid field. Doesn't count toward the rate limit |
| 401 | `{ "error": "invalid_credentials", "message": "Email or password is incorrect." }` | Wrong password, unknown email, or a member with no login (identical in all three cases) |
| 429 | `{ "error": "rate_limited", "message": "Too many login attempts. Please wait 15 minutes and try again.", "details": { "retry_after_seconds": 812 } }` plus header `Retry-After: 812` | The pair is blocked |

**Notes:**
- When the email is unknown, a comparison is still run against a dummy bcrypt hash, so response time doesn't reveal whether an account exists.
- The rate-limit check runs before the password check. A blocked pair is refused without checking the password.

---

### GET /auth/me

**Purpose:** restore the session on page load and confirm the token is valid.
**Auth:** required
**Request body:** none
**Response:** `200 OK`

```json
{
  "user": {
    "id": "Qm4vT8sLx2Pa",
    "member_id": "Hk3nR7wYc1Ze",
    "first_name": "Priya",
    "last_name": "Raman",
    "name": "Priya Raman",
    "email": "priya.raman@example.org"
  },
  "expires_at": "2026-12-02T05:14:05Z"
}
```

**Error responses:**
- `401 { "error": "unauthenticated", "message": "Please log in." }`
- `401 { "error": "session_expired", "message": "Your session has expired. Please log in again." }`

---

### GET /me/membership

**Purpose:** the current member's full profile, used by replies, the summary panel (should-have) and tests.
**Auth:** required
**Request body:** none
**Response:** `200 OK` (P1, seed date 2026-12-01)

```json
{
  "as_of": "2026-12-01",
  "member_number": "M-10432",
  "first_name": "Priya",
  "last_name": "Raman",
  "name": "Priya Raman",
  "email": "priya.raman@example.org",
  "category": { "code": "professional", "name": "Professional", "annual_dues_cents": 29500 },
  "status": { "code": "active", "label": "Active" },
  "join_date": "2014-03-11",
  "expiration_date": "2027-02-14",
  "days_until_expiration": 75,
  "payment_plan": { "code": "annual", "label": "Annual", "installment_cents": 29500, "installments_per_year": 1 },
  "balance": { "due_cents": 0, "due_date": null, "overdue": false },
  "auto_renew": true,
  "student_verified_until": null,
  "renewal": {
    "outcome": "eligible",
    "eligible": true,
    "blocking_reasons": [],
    "window_opens_on": "2026-11-16",
    "renewal_dues_cents": 29500,
    "reinstatement_fee_cents": 0,
    "needs_staff": false
  },
  "benefits": [
    { "title": "Annual conference member rate", "description": "Save 40% on registration for the Annual Practice Summit.", "active": true, "paused_reason": null },
    { "title": "Voting rights", "description": "Vote in board elections and bylaw changes.", "active": true, "paused_reason": null },
    { "title": "Continuing education library", "description": "Unlimited access to 300+ on-demand CE courses.", "active": true, "paused_reason": null }
  ]
}
```

**Allowed values:**
- `status.code`: `active`, `expiring_soon`, `grace_period`, `lapsed`, `suspended`. The labels are "Active", "Expiring soon", "Grace period", "Lapsed", "Suspended".
- `payment_plan.code`: `annual`, `quarterly`, `monthly`.
- `renewal.outcome`: `eligible`, `eligible_with_reinstatement_fee`, `not_yet_eligible`, `blocked`, `must_rejoin`.
- `renewal.blocking_reasons[]`: `outside_window`, `outstanding_balance`, `suspended`, `student_verification_expired`, `lapsed_over_12_months`.
- `benefits[].paused_reason`: `null`, `grace_period` or `inactive_membership`.

**Notes:**
- Everything is worked out by `membershipRules` for `as_of`. Installment amounts follow PRD 13.4, rounded to the cent at the end. P2's `installment_cents` is 1313 and P3's is 10171.
- There is no `member_id` parameter. The profile is always the token's member.

**Error responses:** `401 unauthenticated`, `401 session_expired`.

---

### GET /conversations

**Purpose:** the current member's conversation list, newest first.
**Auth:** required
**Request body:** none
**Response:** `200 OK`

```json
{
  "conversations": [
    {
      "id": "c8Fz2KqP0wLm",
      "title": "Can I renew at the student rate?",
      "channel": "web",
      "message_count": 4,
      "created_at": "2026-12-01T20:02:11Z",
      "updated_at": "2026-12-01T20:05:40Z",
      "escalation": { "state": "created", "jira_issue_key": "MS-142" }
    },
    {
      "id": "Tq9wB2xN5rHd",
      "title": "What are my benefits?",
      "channel": "web",
      "message_count": 2,
      "created_at": "2026-11-28T14:30:00Z",
      "updated_at": "2026-11-28T14:30:02Z",
      "escalation": null
    }
  ]
}
```

**Notes:**
- Sorted by `updated_at`, newest first.
- Conversations with no messages are not listed.
- `escalation` is `null` or `{ state, jira_issue_key }`, where `state` is one of `in_progress`, `created`, `failed` or `uncertain`. This drives the should-have list badges ("MS-142", or "Confirming…" for `in_progress` and `uncertain`).
- `title` is the first member message, cut to 80 characters with "…".

**Error responses:** `401 unauthenticated`, `401 session_expired`.

---

### POST /conversations

**Purpose:** start a new conversation (Story 18).
**Auth:** required
**Request body:** none, or `{}`
**Response:**
- `201 Created` when a new conversation is created.
- `200 OK` when the member already has an empty conversation, which is returned instead (`"reused": true`).

```json
{
  "conversation": {
    "id": "Wd3kP7mZ1qYs",
    "title": null,
    "channel": "web",
    "created_at": "2026-12-01T21:20:00Z",
    "updated_at": "2026-12-01T21:20:00Z"
  },
  "messages": [],
  "escalation": null,
  "reused": false
}
```

**Notes:** a member has at most one conversation with zero messages at any time.

**Error responses:** `401 unauthenticated`, `401 session_expired`.

---

### GET /conversations/:id

**Purpose:** one conversation with all its messages and its escalation status.
**Auth:** required
**Request body:** none
**Response:** `200 OK` (P5)

```json
{
  "conversation": {
    "id": "c8Fz2KqP0wLm",
    "title": "Can I renew at the student rate?",
    "channel": "web",
    "created_at": "2026-12-01T20:02:11Z",
    "updated_at": "2026-12-01T20:02:12Z"
  },
  "messages": [
    {
      "id": 5011,
      "role": "member",
      "body": "Can I renew at the student rate?",
      "created_at": "2026-12-01T20:02:11Z",
      "intent": null,
      "resolved": null,
      "escalation_offer": null
    },
    {
      "id": 5012,
      "role": "assistant",
      "body": "I can't renew you in the Student category because your student verification expired on November 21, 2026. The membership team can help you re-verify or move to another category. Would you like me to pass this to them?",
      "created_at": "2026-12-01T20:02:12Z",
      "intent": "renewal_eligibility",
      "resolved": false,
      "escalation_offer": {
        "state": "open",
        "reason": { "code": "student_verification_expired", "label": "Student verification expired" }
      }
    }
  ],
  "escalation": null
}
```

**The Message object:**
- `role`: `member` or `assistant`.
- `intent` (assistant only): `status`, `expiration`, `renewal_eligibility`, `dues`, `benefits`, `knowledge`, `human_request`, `greeting`, `decline_ack`, `already_escalated` or `unknown`.
- `resolved` (assistant only): `true` or `false`.
- `escalation_offer`: `null`, or `{ state, reason }`.
  - `state`: `open` (buttons shown), `declined`, `accepted` (a confirm claimed it) or `expired` (a newer message was sent).
  - `reason.code`: `no_match`, `human_requested`, `billing_dispute`, `suspended`, `student_verification_expired` or `lapsed_over_12_months`.

**The escalation field** uses the Escalation status object (see below), or `null`.

**Error responses:**
- `401 unauthenticated`, `401 session_expired`.
- `404 { "error": "not_found", "message": "Conversation not found." }`. Returned for a missing ID, a malformed ID, or another member's conversation, all identical.

---

### POST /conversations/:id/messages

**Purpose:** send a member message and get the assistant's reply.
**Auth:** required
**Request body:**

```json
{ "body": "Can I renew at the student rate?" }
```

**Validation:** `body` is a required string. After trimming, it must be 1 to 1,000 characters.

**Response:** `201 Created`

```json
{
  "member_message": {
    "id": 5011,
    "role": "member",
    "body": "Can I renew at the student rate?",
    "created_at": "2026-12-01T20:02:11Z",
    "intent": null,
    "resolved": null,
    "escalation_offer": null
  },
  "assistant_message": {
    "id": 5012,
    "role": "assistant",
    "body": "I can't renew you in the Student category because your student verification expired on November 21, 2026. The membership team can help you re-verify or move to another category. Would you like me to pass this to them?",
    "created_at": "2026-12-01T20:02:12Z",
    "intent": "renewal_eligibility",
    "resolved": false,
    "escalation_offer": {
      "state": "open",
      "reason": { "code": "student_verification_expired", "label": "Student verification expired" }
    }
  },
  "conversation": { "id": "c8Fz2KqP0wLm", "title": "Can I renew at the student rate?", "updated_at": "2026-12-01T20:02:12Z" }
}
```

**Rules the backend applies:**
1. Before saving the new message, every earlier `open` offer in this conversation becomes `expired`. Only the newest assistant message can have an `open` offer.
2. If the conversation has an escalation in state `created`, `in_progress` or `uncertain`, the reply never carries an offer. Unresolved questions get "This conversation is already with the support team (ticket MS-142)." for `created`, or "This conversation is already being sent to the support team." otherwise, with `intent: "already_escalated"`.
3. If the escalation is `failed`, a new unresolved reply may carry an offer. The failed escalation can also be retried directly through the preview.
4. The first member message sets the conversation's `title`.
5. Messages can be sent in any escalation state. Messages sent after a ticket is created are never added to Jira.

**Error responses:**
- `400 { "error": "validation_failed", "message": "Messages must be between 1 and 1,000 characters.", "details": { "fields": { "body": "length" } } }`
- `401 unauthenticated`, `401 session_expired`, `404 not_found`, `413 payload_too_large`.

---

### POST /conversations/:id/escalation-offer/decline

**Purpose:** "No thanks" on an escalation offer (Story 12 must-have; the acknowledgement is Story 21, a should-have).
**Auth:** required
**Request body:**

```json
{ "message_id": 5012 }
```

**Response:** `200 OK`

```json
{
  "declined_message_id": 5012,
  "acknowledgement_message": {
    "id": 5013,
    "role": "assistant",
    "body": "No problem. Ask me anything else.",
    "created_at": "2026-12-01T20:03:00Z",
    "intent": "decline_ack",
    "resolved": true,
    "escalation_offer": null
  }
}
```

**Notes:**
- The offer on `message_id` becomes `declined`, and it stays that way after reload.
- `acknowledgement_message` is created by the should-have Story 21. Until that's built, it is `null`, and the must-have behaviour is unaffected.
- Declining an already-declined offer returns `200` with `acknowledgement_message: null`, so the call is idempotent.
- Declining never creates an escalation record.

**Error responses:**
- `400 validation_failed`: `message_id` is missing or not an integer.
- `404 not_found`: the conversation isn't the member's, or the message isn't in this conversation.
- `409 { "error": "offer_not_open", "message": "This offer is no longer available." }`: the offer is `accepted` or `expired`, or the message has no offer.
- `401 unauthenticated`, `401 session_expired`.

---

### The Escalation status object

This object is returned by the conversation, status, confirm and reconcile endpoints.

```json
{
  "state": "uncertain",
  "reason": { "code": "student_verification_expired", "label": "Student verification expired" },
  "conversation_marker": "MA-c8Fz2KqP0wLm",
  "jira_issue_key": null,
  "attempt_count": 1,
  "attempt_started_at": "2026-12-01T20:04:00Z",
  "last_reconciled_at": null,
  "resolved_by": null,
  "failure": null,
  "uncertain": { "next_check_after": "2026-12-01T20:06:00Z", "contact_office": false },
  "actions": { "can_confirm": false, "can_check_again": true },
  "poll_after_ms": null,
  "updated_at": "2026-12-01T20:04:10Z"
}
```

| Field | Meaning |
|---|---|
| `state` | `in_progress`, `created`, `failed` or `uncertain` |
| `conversation_marker` | `MA-<conversation id>`. It appears in the Jira summary as `[MA-<conversation id>]` and is the reference the member quotes to the office |
| `jira_issue_key` | Set only when `state` is `created` |
| `attempt_count` | The number of ticket-creation requests sent to Jira for this escalation. A "not configured" outcome doesn't count, because nothing was sent |
| `resolved_by` | `null`, `system` (Jira response or search adoption) or `operator` (the resolution script) |
| `failure` | Set only when `state` is `failed`: `{ "code", "retryable": true }`. `code` is `jira_not_configured`, `jira_rejected`, `jira_unreachable` or `operator_confirmed_not_created` |
| `uncertain` | Set only when `state` is `uncertain`. `next_check_after` is the later of (the attempt start + 2 minutes) and (the last reconcile + 30 seconds). `contact_office` is `true` once the attempt started more than 24 hours ago |
| `actions.can_confirm` | `true` only when `state` is `failed` (a retry, or a re-confirmation after an operator confirmed no ticket exists) |
| `actions.can_check_again` | `true` when `state` is `uncertain` or `in_progress` |
| `poll_after_ms` | `2000` when `state` is `in_progress`, otherwise `null` |

---

### GET /conversations/:id/escalation/preview

**Purpose:** everything that will be sent to Jira, for the confirmation dialog (Story 14).
**Auth:** required
**Request body:** none
**Response:** `200 OK` (P5, seed date 2026-12-01)

```json
{
  "preview_version": "sha256:4be1f0c2a9d37e5b8c6a1f90d2e47b3c5a8f61e0d9b2c7a4e3f5d6b8a1c0e9f2",
  "conversation_marker": "MA-c8Fz2KqP0wLm",
  "reason": { "code": "student_verification_expired", "label": "Student verification expired" },
  "trigger_message_id": 5011,
  "member": {
    "name": "Marcus Okafor",
    "member_number": "M-20871",
    "email": "marcus.okafor@example.org",
    "category": "Student",
    "status": "Expiring soon",
    "expiration_date": "December 31, 2026",
    "payment_plan": "Annual",
    "balance_due": "$0.00"
  },
  "question": "Can I renew at the student rate?",
  "messages": [
    { "id": 5011, "role": "member", "body": "Can I renew at the student rate?", "created_at": "2026-12-01T20:02:11Z" },
    { "id": 5012, "role": "assistant", "body": "I can't renew you in the Student category because your student verification expired on November 21, 2026. The membership team can help you re-verify or move to another category. Would you like me to pass this to them?", "created_at": "2026-12-01T20:02:12Z" }
  ],
  "disclosure": "This information will be shared with the association's support team in Jira.",
  "ticket_summary": "[MemberAssist] Marcus Okafor — Student verification expired [MA-c8Fz2KqP0wLm]",
  "ticket_description": "Member: Marcus Okafor\nMember number: M-20871\nEmail: marcus.okafor@example.org\nCategory: Student\nStatus: Expiring soon\nExpiration date: December 31, 2026\nPayment plan: Annual\nOutstanding balance: $0.00\n\nQuestion: Can I renew at the student rate?\nEscalation reason: Student verification expired\n\nConversation (most recent 2 messages):\n[2026-12-01 20:02 UTC] Member: Can I renew at the student rate?\n[2026-12-01 20:02 UTC] MemberAssist: I can't renew you in the Student category because your student verification expired on November 21, 2026. The membership team can help you re-verify or move to another category. Would you like me to pass this to them?\n\nReference: MA-c8Fz2KqP0wLm"
}
```

**Allowed when:**
- the conversation has no escalation and its newest assistant message has an `open` offer, or
- the conversation's escalation is `failed` (a retry, or a re-confirmation after an operator confirmed no ticket exists). The reason and trigger come from the escalation record.

**What the preview contains.** One server function (`escalationService.buildPayload`) produces `member`, `question`, `reason`, `messages` (the last 10, oldest first, up to the newest message), `ticket_summary` and `ticket_description`.
- `ticket_description` is a fixed template filled with exactly the values in `member`, `question`, `reason` and `messages`. It contains nothing else.
- The dialog must show every `member` field, the question, the reason, every message and the `disclosure` sentence.

**How `preview_version` is calculated.** It is `"sha256:" +` the hex SHA-256 of the canonical JSON (keys sorted, no whitespace) of these values:
- the raw member values: member number, first and last name, email, category code, worked-out status code, expiration date, payment plan code, balance in cents, balance due date
- `trigger_message_id` and `reason.code`
- the `id` and `body` of each included message
- `ticket_summary` and `ticket_description`

Any change to the member's record, a worked-out value (such as status moving from "Expiring soon" to "Grace period"), the included messages, or the generated ticket text changes the version. It is a change detector, not a secret.

**Error responses:**

| Status | Body | When |
|---|---|---|
| 409 | `{ "error": "escalation_not_offered", "message": "There's nothing to escalate right now." }` | No open offer and no failed escalation |
| 409 | `{ "error": "escalation_exists", "message": "This conversation is already with the support team.", "details": { "escalation": { …status object… } } }` | `state` is `created` |
| 409 | `{ "error": "escalation_pending", "message": "We're already sending this to the support team.", "details": { "escalation": { …status object… } } }` | `state` is `in_progress` or `uncertain` |
| 404 | `not_found` | Not the member's conversation |
| 401 | `unauthenticated` / `session_expired` | |

**Notes:** the preview is read-only. It doesn't claim, change the offer, or call Jira. Configuration isn't checked here, so the member can still review the content. A "not configured" answer comes from confirm.

---

### POST /conversations/:id/escalation

**Purpose:** confirm escalation and create the Jira ticket, at most once per conversation (Stories 14, 15 and 16).
**Auth:** required
**Request body:**

```json
{ "preview_version": "sha256:4be1f0c2a9d37e5b8c6a1f90d2e47b3c5a8f61e0d9b2c7a4e3f5d6b8a1c0e9f2" }
```

**Validation:** `preview_version` is required and must match `^sha256:[0-9a-f]{64}$`.

**Processing order.** This is part of the contract.

1. **Login and validation.** Check the token (`401`), check ownership (`404`), then validate the body (`400`).
2. **Claim transaction.** This is one synchronous `node:sqlite` transaction (`BEGIN IMMEDIATE` … `COMMIT`, rolled back on any error). Nothing else can write between these steps, including other requests and the operator script.
   1. Read the conversation's escalation row.
   2. `created`: commit and return `200` with the status object (`replayed: true`). No Jira call.
   3. `in_progress` with `attempt_started_at` less than 2 minutes ago: return `202` with `in_progress`. No Jira call.
   4. `in_progress` with `attempt_started_at` 2 minutes or more ago (e.g. the server restarted mid-call): set it to `uncertain`, add an `uncertain` event, and return `202` with `uncertain`. No Jira call.
   5. `uncertain`: return `202` with `uncertain`. No Jira call and no search. A confirm request never reconciles and never creates.
   6. No row: require an `open` offer on the newest assistant message, otherwise return `409 escalation_not_offered`.
   7. No row or `failed`: rebuild the payload with `buildPayload` and calculate its version. If it differs from the request's `preview_version`, return `409 preview_outdated` with the fresh preview in `details.preview`. Nothing is written.
   8. Jira not configured: create or update the row as `failed`, with failure code `jira_not_configured` and an unchanged `attempt_count`. Add a `not_configured` event, commit, and return `503 escalation_not_configured`.
   9. **Claim:** create or update the row as `in_progress`, set `attempt_started_at` to now, add 1 to `attempt_count`, mark the offer `accepted`, store the trigger message and reason, and add a `claimed` event. Commit.
3. **Jira call.** Call Jira's create endpoint once, with a 10-second limit, outside any transaction. There are no automatic retries.
4. **Record the result** with a conditional update that only applies to this attempt (matching `attempt_started_at`):
   - **Success** (a ticket key was returned): set `created` with the key, and add a `created` event. This applies even if the row was meanwhile moved to `uncertain` (a `late_success` event), because a ticket key is proof. Return `201`.
   - **Definite failure:** set `failed` with `jira_rejected` or `jira_unreachable`, and add a `failed` event. This applies only if the row is still `in_progress` for this attempt. A late failure never overrides `uncertain`. Return `502 jira_unavailable`.
   - **Uncertain:** set `uncertain` and add an `uncertain` event. Return `202`.

**Responses**

`201 Created`: a new ticket was created by this request.

```json
{
  "escalation": {
    "state": "created",
    "reason": { "code": "student_verification_expired", "label": "Student verification expired" },
    "conversation_marker": "MA-c8Fz2KqP0wLm",
    "jira_issue_key": "MS-142",
    "attempt_count": 1,
    "attempt_started_at": "2026-12-01T20:04:00Z",
    "last_reconciled_at": null,
    "resolved_by": "system",
    "failure": null,
    "uncertain": null,
    "actions": { "can_confirm": false, "can_check_again": false },
    "poll_after_ms": null,
    "updated_at": "2026-12-01T20:04:02Z"
  },
  "replayed": false
}
```

`200 OK`: a ticket already existed. Same body, with `"replayed": true`.

`202 Accepted`: the outcome isn't final yet.

```json
{
  "escalation": {
    "state": "in_progress",
    "reason": { "code": "student_verification_expired", "label": "Student verification expired" },
    "conversation_marker": "MA-c8Fz2KqP0wLm",
    "jira_issue_key": null,
    "attempt_count": 1,
    "attempt_started_at": "2026-12-01T20:04:00Z",
    "last_reconciled_at": null,
    "resolved_by": null,
    "failure": null,
    "uncertain": null,
    "actions": { "can_confirm": false, "can_check_again": true },
    "poll_after_ms": 2000,
    "updated_at": "2026-12-01T20:04:00Z"
  },
  "replayed": false
}
```

The same `202` status carries `"state": "uncertain"` (with the `uncertain` block filled in) when the Jira outcome can't be determined.

**Error responses:**

| Status | Body | When |
|---|---|---|
| 400 | `{ "error": "validation_failed", "message": "Please review the details again.", "details": { "fields": { "preview_version": "format" } } }` | Missing or malformed version |
| 409 | `{ "error": "preview_outdated", "message": "This conversation changed. Please review the details again.", "details": { "preview": { …full preview object… } } }` | Membership data, a worked-out value, messages or ticket text changed since the preview |
| 409 | `{ "error": "escalation_not_offered", "message": "There's nothing to escalate right now." }` | No open offer and no failed escalation |
| 503 | `{ "error": "escalation_not_configured", "message": "Escalation isn't set up yet, so we couldn't create a ticket. Please contact the membership office directly.", "details": { "escalation": { …state "failed", failure.code "jira_not_configured"… } } }` | Jira settings missing |
| 502 | `{ "error": "jira_unavailable", "message": "We couldn't reach the support system. Please try again in a moment.", "details": { "escalation": { …state "failed", failure.code "jira_rejected" or "jira_unreachable"… } } }` | Definite failure, safe to retry |
| 404 | `not_found` | Not the member's conversation. Nothing is written, and `attempt_count` is unchanged |
| 401 | `unauthenticated` / `session_expired` | Nothing is read or written |

**Concurrency guarantees** (verified by the tests in Stories 5 and 15):
- Any number of simultaneous confirm requests for one conversation produce at most one Jira create request per claim. Only the request that claims calls Jira.
- The other requests get `202 in_progress` (or `200` once created). Clients then poll the status.
- The `UNIQUE(conversation_id)` rule on the escalations table backs this up at the database level.
- No Jira create request is ever sent for a row in state `in_progress` (owned by another request), `uncertain` or `created`.

---

### GET /conversations/:id/escalation

**Purpose:** the current escalation status, used for polling while `in_progress` and on page load.
**Auth:** required
**Request body:** none
**Response:** `200 OK`

```json
{ "escalation": { "state": "created", "jira_issue_key": "MS-142", "…": "full status object as above" } }
```

or, when there's no escalation:

```json
{ "escalation": null }
```

**Notes:** a pure read. It never calls Jira, never searches and never changes state, not even for a stale `in_progress`. Stale rows are moved to `uncertain` only by confirm or reconcile.

**Error responses:** `404 not_found`, `401 unauthenticated`, `401 session_expired`.

---

### POST /conversations/:id/escalation/reconcile

**Purpose:** "Check again". Tries to resolve an uncertain escalation using evidence from Jira. It never creates a ticket.
**Auth:** required
**Request body:** none
**Response:** `200 OK`

```json
{
  "escalation": { "state": "uncertain", "…": "full status object" },
  "reconciliation": { "outcome": "not_found_yet", "searched": true }
}
```

**Rules**, applied in order:

1. **Not applicable.** No escalation, or `state` is `created` or `failed`: outcome `not_applicable`. No search, no change.
2. **Still in progress.** `in_progress` started less than 2 minutes ago: outcome `in_progress`. No search, no change.
3. **Stale in progress.** `in_progress` started 2 minutes or more ago: set it to `uncertain` (adding an `uncertain` event), then continue with rule 4.
4. **Indexing wait.** `uncertain`, and less than 2 minutes since `attempt_started_at`: outcome `waiting_for_index`. No search, no change.
5. **Throttled.** `uncertain`, and less than 30 seconds since `last_reconciled_at`: outcome `throttled`. No search, no change.
6. **No Jira configuration.** Jira isn't configured: outcome `search_unavailable`. No search, no change.
7. **Search.** Run the marker search (see "Jira integration"), set `last_reconciled_at`, and then:

| Search result | Outcome | State change | Event |
|---|---|---|---|
| Exactly one issue whose summary contains the exact marker | `adopted` | Becomes `created` with that key (`resolved_by: "system"`), using a conditional update where state is `uncertain` | `search_found` |
| More than one exact match | `adopted` | Becomes `created` with the earliest-created key. The other keys are logged for staff to merge | `search_found` (detail lists every key) |
| Zero exact matches | `not_found_yet` | **None. Stays `uncertain`** | `search_empty` |
| An error, timeout, refusal or unreadable response | `search_failed` | **None. Stays `uncertain`** | `search_error` |

**Guarantees:**
- Reconcile never calls Jira's create endpoint.
- A search result can only move an escalation to `created`. Neither an empty search nor a failed one ever enables a create, a confirm or `can_confirm`.
- Only the operator script can move `uncertain` to `failed`.
- Simultaneous reconcile calls are safe, because searching is read-only and adoption is conditional.
- After 24 hours, `uncertain.contact_office` becomes `true`. Searches still run on each call, so a ticket that appears late is still adopted.

**Error responses:** `404 not_found` (nothing searched, nothing changed), `401 unauthenticated`, `401 session_expired`.

## Standard error codes

| Code | HTTP | Default message | Used by |
|---|---|---|---|
| `validation_failed` | 400 | Field-specific | All endpoints with bodies |
| `invalid_json` | 400 | "The request couldn't be read." | All endpoints with bodies |
| `invalid_credentials` | 401 | "Email or password is incorrect." | Login |
| `unauthenticated` | 401 | "Please log in." | All protected endpoints |
| `session_expired` | 401 | "Your session has expired. Please log in again." | All protected endpoints |
| `not_found` | 404 | "Conversation not found." / "Not found." | All endpoints with `:id`; unknown routes, including `/auth/signup` |
| `offer_not_open` | 409 | "This offer is no longer available." | Decline |
| `escalation_not_offered` | 409 | "There's nothing to escalate right now." | Preview, confirm |
| `escalation_exists` | 409 | "This conversation is already with the support team." | Preview |
| `escalation_pending` | 409 | "We're already sending this to the support team." | Preview |
| `preview_outdated` | 409 | "This conversation changed. Please review the details again." | Confirm |
| `payload_too_large` | 413 | "That message is too long." | All endpoints with bodies (over 16 KB) |
| `rate_limited` | 429 | "Too many login attempts. Please wait 15 minutes and try again." | Login |
| `internal_error` | 500 | "Something went wrong. Please try again." | Any endpoint |
| `jira_unavailable` | 502 | "We couldn't reach the support system. Please try again in a moment." | Confirm |
| `escalation_not_configured` | 503 | "Escalation isn't set up yet, so we couldn't create a ticket. Please contact the membership office directly." | Confirm |

`internal_error` responses never include stack traces, SQL, tokens or Jira response bodies. Those details go only to the server log, with secrets removed.

## Jira integration (outbound)

This is the backend's contract with Jira Service Management. Only `server/services/jiraClient.js` talks to Jira.

**Configuration.** Five variables are read from `server/.env`: `JIRA_BASE_URL` (https), `JIRA_EMAIL`, `JIRA_API_TOKEN`, `JIRA_SERVICE_DESK_ID` and `JIRA_REQUEST_TYPE_ID`. Escalation is "configured" only when all five are present. Authentication is `Authorization: Basic base64(JIRA_EMAIL:JIRA_API_TOKEN)`, and every call sends `Accept: application/json`.

**Create request.** `POST {JIRA_BASE_URL}/rest/servicedeskapi/request`

```json
{
  "serviceDeskId": "3",
  "requestTypeId": "17",
  "requestFieldValues": {
    "summary": "[MemberAssist] Marcus Okafor — Student verification expired [MA-c8Fz2KqP0wLm]",
    "description": "Member: Marcus Okafor\nMember number: M-20871\n… (exactly ticket_description from the preview) …"
  }
}
```

**Classifying the create response.** There is a 10-second limit, and never an automatic retry.

| Jira result | Classification | Escalation state |
|---|---|---|
| `201` with a readable `issueKey` | Success | `created` |
| `2xx` without a readable `issueKey` | Uncertain | `uncertain` |
| `400`, `401`, `403`, `404`, `429` | Definite failure (`jira_rejected`). A `401` or `403` also logs "check Jira credentials and agent access" | `failed` |
| `408`, `5xx` | Uncertain | `uncertain` |
| The 10-second limit is reached | Uncertain | `uncertain` |
| `ENOTFOUND`, `EAI_AGAIN`, `ECONNREFUSED`, TLS certificate error (nothing was sent) | Definite failure (`jira_unreachable`) | `failed` |
| `ECONNRESET`, socket hang-up or any other error after connecting | Uncertain | `uncertain` |

**Direct issue read** (used only by the operator script). `GET {JIRA_BASE_URL}/rest/api/3/issue/{KEY}?fields=summary,created` reads the issue from Jira's database, not its search index.
- `200`: the issue exists.
- `404`: the issue doesn't exist or isn't visible.
- Anything else, or a timeout: an error.

**Project key lookup** (used by search). `GET {JIRA_BASE_URL}/rest/servicedeskapi/servicedesk/{JIRA_SERVICE_DESK_ID}` returns `projectKey`. It's looked up on first use and cached. If the lookup fails, that search is `search_failed`.

**Marker search.** `POST {JIRA_BASE_URL}/rest/api/3/search/jql`

```json
{
  "jql": "project = \"MS\" AND summary ~ \"\\\"MA-c8Fz2KqP0wLm\\\"\" AND created >= \"2026-11-30\" ORDER BY created ASC",
  "fields": ["summary", "created"],
  "maxResults": 10
}
```

- `created >=` uses the attempt's start date minus one day, to cover time-zone differences.
- A result counts as a match only if its `fields.summary` contains the exact string `[MA-<conversation id>]`. Fuzzy text matches without the exact marker are ignored.
- There is a 10-second limit. Any non-`200` response, timeout or unreadable body counts as `search_failed`.

**Setup requirements** (for the README). The API user must be an agent on the service desk's project, so it can both raise requests and search. The request type must need only Summary and Description. Use a separate test site and a test API token only.

## Operator resolution script (CLI contract)

`server/scripts/resolve-escalation.js` is the only way an `uncertain` escalation can become `failed`, and one of only two ways it can become `created`. It is not an HTTP endpoint and has no API route.

**Usage**

```
node scripts/resolve-escalation.js --conversation <id> --ticket <KEY> --operator "<name>" --note "<text>"
node scripts/resolve-escalation.js --conversation <id> --confirm-not-created --operator "<name>" --note "<text>"
node scripts/resolve-escalation.js --conversation <id> --show
```

**Rules**

1. `--operator` is required, 2 to 80 characters. `--note` is required, 20 to 1,000 characters.
2. Exactly one of `--ticket`, `--confirm-not-created` or `--show` is allowed. `--show` prints the escalation and its full event history, and changes nothing.
3. **Only uncertain escalations can be resolved.** The escalation must be `uncertain`. Any other state, or no escalation at all, is refused.
4. **`--ticket` needs reliable evidence.** The script fetches `GET {JIRA_BASE_URL}/rest/api/3/issue/{KEY}?fields=summary,created`.
   - It proceeds only if the issue exists and its summary contains the exact `[MA-<conversation id>]` marker. It then sets `created` with that key and `resolved_by: "operator"`.
   - If Jira isn't configured or can't be reached, the issue doesn't exist, or the marker is missing, the script refuses, because the ticket can't be verified.
5. **`--confirm-not-created` needs independent, reliable evidence.** An empty marker search, a failed search and the operator's manual confirmation are each insufficient, alone or together. The script gathers the evidence itself with an authoritative issue-key scan, and every step must pass:
   1. **Timing.** At least 75 minutes must have passed since `attempt_started_at`, otherwise the script refuses with `too_early`. The window runs from 10 minutes before `attempt_started_at` to 60 minutes after it.
   2. **Marker search first.** If it finds an exact match, the script refuses with `match_found` and tells the operator to use `--ticket <KEY>`.
   3. **Lower bound.** Search `project = "<KEY>" AND created < "<window start>" ORDER BY created DESC` (`maxResults: 1`). The result is the issue number `n_low`, or 0 if there are no issues.
   4. **Upper bound.** Search `project = "<KEY>" ORDER BY created DESC` (`maxResults: 1`). The result is `n_high`. Then read keys `n_high+1` to `n_high+20` directly. If any of them exists, the script refuses with `issues_beyond_index`.
   5. **Range limit.** If `n_high − n_low` is greater than 500, the script refuses with `range_too_large`.
   6. **Direct read of every key from `n_low+1` to `n_high`.**
      - Any `404`, error or unreadable response: refuse with `incomplete_scan`, and list the keys.
      - Any summary containing the exact marker: refuse with `match_found`.
   7. **Jira availability.** If any search fails, or Jira isn't configured, the script refuses with `evidence_unavailable`.
   8. **Only if every step passes:** the script prints the scan summary and the operator's note, then asks the operator to type `CONFIRM`. Anything else aborts. On `CONFIRM`, it sets `failed` with failure code `operator_confirmed_not_created` and `resolved_by: "operator"`. The member can then preview and confirm again through the normal flow.
6. **Everything is atomic and audited.** Each state change happens in one `IMMEDIATE` transaction that re-checks the state is still `uncertain`. It adds one event:
   - `operator_ticket_recorded`, with detail `{ "operator", "note", "verified_key", "verified_summary" }`, or
   - `operator_confirmed_not_created`, with detail `{ "operator", "note", "evidence": { "method": "issue_key_scan", "project": "MS", "window_start", "window_end", "range": "MS-131..MS-158", "issues_checked": 28, "probe_beyond_top": "MS-159..MS-178 all not found", "marker_search": "no match" } }`.
7. **Refusals are recorded too.** Every refusal for a reason other than a usage error adds an `operator_refused` event with detail `{ "operator", "reason", "evidence": { … whatever was gathered … } }`. The reasons are `not_uncertain`, `too_early`, `match_found`, `issues_beyond_index`, `range_too_large`, `incomplete_scan`, `evidence_unavailable`, `ticket_not_verified` and `aborted`.
8. **The operator's details stay private.** The operator's name and note never appear in any API response or in the member's chat.

**Exit codes:** `0` success (or `--show`), `1` refused (with the reason printed), `2` usage error.

## Frontend and backend integration expectations

**Frontend (`client/`)**

1. **Session storage.** The token is stored in `localStorage` under the key `memberassist.session` as `{ access_token, expires_at, user }`.
   - On app start, if a token exists, call `GET /auth/me`. A `200` restores the session. A `401` clears it.
   - Logout clears the key and goes to `/login`.
2. **One API module.** `client/src/api/client.js` makes every call, adds the `Authorization` header, and parses success and error bodies into `{ ok, status, data }` or `{ ok: false, status, error, message, details }`.
   - Any `401` on a protected call clears the session and goes to `/login`. For `session_expired`, it shows "Your session has expired. Please log in again."
   - A network failure gives "Connection problem. Please check your connection and try again."
3. **Pages.**
   - `/login` is public.
   - `/` and `/conversations/:id` are protected. `/` opens the newest listed conversation, or calls `POST /conversations` if there are none.
   - Every other path shows "Page not found".
4. **Chat.**
   - Send with `POST /conversations/:id/messages`, and disable "Send" while waiting.
   - Show escalation buttons only on a message whose `escalation_offer.state` is `open`.
   - "No thanks" calls the decline endpoint.
5. **Escalation dialog states.** All copy comes from `docs/user-stories.md`.

| Trigger | Dialog or chat behaviour |
|---|---|
| "Escalate to support" | `GET …/escalation/preview`, then show every field, the messages and the disclosure, with "Create ticket" and "Cancel" |
| "Create ticket" | Disable it and show "Creating ticket…", then `POST …/escalation` with `preview_version` |
| `201`, or `200` with `created` | Close the dialog and show "Ticket {KEY} has been created. The membership team will follow up by email." |
| `202` with `in_progress` | Poll `GET …/escalation` every `poll_after_ms` for up to 30 seconds. If it's still `in_progress`, show the "still confirming" message with "Check again" |
| `202` with `uncertain` | "We're confirming whether your ticket was created. Please check again in a couple of minutes. We won't create a duplicate." with "Check again" and no "Create ticket" |
| `uncertain` with `contact_office: true` | "We couldn't confirm your ticket. Please contact the membership office and quote reference {conversation_marker}." No buttons |
| `409 preview_outdated` | Replace the dialog contents with `details.preview`, show "This conversation changed. Please review the details again.", and re-enable "Create ticket" |
| `503 escalation_not_configured` | Show its message, with no retry |
| `502 jira_unavailable` | Show its message and "Try again" (which repeats the preview, then confirm) |
| `failed` with `operator_confirmed_not_created` on open | Show "Your earlier request didn't reach the support system. Would you like to create the ticket now?" and open the dialog from a fresh preview |
| "Check again", or opening a conversation whose escalation is `uncertain` or `in_progress` | `POST …/escalation/reconcile`, then render the returned status. `waiting_for_index`, `throttled`, `not_found_yet`, `search_failed` and `search_unavailable` all keep the "still confirming" message |

6. **No ticket key unless one is stored.** The frontend never shows anything resembling a ticket key unless `escalation.state` is `created` and `jira_issue_key` is set.
7. **No disabled placeholders.** No nice-to-have features appear, not even as disabled controls.

**Backend (`server/`)**

1. **Thin routes.** Routes only validate input, call a service, and shape the response exactly as above. All business rules live in `services/`.
2. **Identity from the token.** Every protected route runs `requireAuth` first. Services receive `memberId` from `req.user`, never from the request.
3. **Single sources.** `escalationService.buildPayload` is the only source of preview content, ticket text and `preview_version`. `jiraClient` is the only code that calls Jira.
4. **Transactions.** Claims, finalising results, stale-to-uncertain moves, adoption and operator actions are conditional updates inside `IMMEDIATE` transactions. No transaction is held open during a Jira call.
5. **Audit events.** Every escalation state change, not-configured outcome, search and operator action adds an `escalation_events` row.
6. **Logging.** The server logs startup configuration (the names of missing settings only), escalation state changes and errors. It never logs passwords, tokens, the `Authorization` header or message bodies.
7. **No back doors.** There are no test-only routes, auth bypasses or debug endpoints. Tests use the five real logins and the stand-in Jira server, set via `JIRA_BASE_URL`, and set up time-based cases by editing fixture data in a temporary database (`DB_PATH`).

## Alignment with decisions.md

These details were pinned here first and have now been synced into `docs/decisions.md`. Both documents agree. If they ever drift, the contract wins.

1. **Preview version.** It is a SHA-256 over the full payload (member values, worked-out status, messages and ticket text), not the ID of the latest message. This is required by the approved story change that detects membership changes after preview.
2. **Message offers.** The `messages.escalation_offered` flag becomes `escalation_offer_state` (`null`, `open`, `declined`, `accepted` or `expired`), so declines persist and older offers expire.
3. **Escalation trigger.** `escalations` gains a `trigger_message_id` column, so a retry after failure uses the original question and reason.
4. **Event types.** `escalation_events` adds the events `operator_refused` and `late_success`. Operator events store their operator name, note and evidence in `detail`.
5. **Operator script arguments.** The script uses `--conversation`, `--operator` and `--note`, verifies `--ticket` against Jira, requires the authoritative issue-key scan before `--confirm-not-created`, and supports `--show`.
6. **Error format.** The format is the flat Sprint Zero shape `{ error, message, details }`. Successes return resources without a `data` wrapper.
7. **JWT secret.** It's required and generated locally by `npm run setup`. There's no built-in fallback.

## What agents must NOT do

- Do not add or remove endpoints, fields, error codes or states without updating this file first.
- Do not change response shapes. The frontend and backend are built in parallel against this document.
- Do not skip `requireAuth` on any route other than `GET /health` and `POST /auth/login`.
- Do not implement `POST /auth/signup`, a logout endpoint, any `PUT`, `PATCH` or `DELETE` route, or any nice-to-have feature.
- Do not call Jira's create endpoint from anywhere except step 3 of the confirm processing order, and never for a row that is `uncertain`, `created` or owned by another request (`in_progress`).
- Do not let a Jira search, empty or otherwise, enable ticket creation. Only the operator script can move `uncertain` to `failed`.
- Do not add test-only routes, auth bypasses or debug endpoints.
