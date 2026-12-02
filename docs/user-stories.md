# User stories

_Level: MVP. Expanded from `docs/prd.md`._

## Conventions used in these stories

These conventions make the acceptance criteria testable in a real browser. The API contract will pin the matching endpoints.

**Pages (URLs)**

- `/login`: the login page.
- `/`: the workspace. It opens the member's most recent conversation, or an empty new one.
- `/conversations/:id`: the workspace with a specific conversation selected.
- Any other URL shows the "Page not found" page. That includes `/signup`, because sign-up is excluded.

**Exact on-screen labels**

| Element | Label or text |
|---|---|
| Login fields | "Email", "Password" |
| Login button | "Log in" |
| Header button | "Log out" |
| Conversation list button | "New conversation" |
| Message box placeholder | "Ask about your membership…" |
| Send button | "Send" |
| Escalation offer buttons | "Escalate to support", "No thanks" |
| Dialog title | "Send this to the support team?" |
| Dialog buttons | "Create ticket", "Cancel" |
| Uncertain-state button | "Check again" |
| Status badges | "Active", "Expiring soon", "Grace period", "Lapsed", "Suspended" |

Dates display as "Month D, YYYY" (e.g. "March 3, 2027"). Money displays as "$1,234.56".

**Demo personas**

All dates are relative to the day the seed was run ("seed date"). The shared demo password is `MemberAssist-Demo-2026`, stored only as a hash.

| # | Name | Email | Category / plan | Expiration | Balance | Expected status | Renewal |
|---|---|---|---|---|---|---|---|
| P1 | Priya Raman | priya.raman@example.org | Professional / annual | seed + 75 days | $0.00 | Active | Eligible, $295.00 |
| P2 | Daniel Kim | daniel.kim@example.org | Early Career / monthly | seed + 20 days | $0.00 | Expiring soon | Eligible, $13.13 per month |
| P3 | Sofia Alvarez | sofia.alvarez@example.org | Fellow / quarterly | seed − 10 days | $0.00 | Grace period | Eligible, $101.71 per quarter |
| P4 | James O'Connor | james.oconnor@example.org | Professional / monthly | seed − 75 days | $25.81 due seed − 40 days | Lapsed | Not eligible (outstanding balance) |
| P5 | Marcus Okafor | marcus.okafor@example.org | Student / annual, verification ended seed − 10 days | seed + 30 days | $0.00 | Expiring soon | Not eligible (student verification expired), escalation offered |

**A non-login member** used in negative login tests: Helen Brooks, helen.brooks@example.org, Retired, a data-only record with no login account.

**Non-login member scenarios.** Scenarios that need a member who has no login account are tested by calling the backend services directly, in internal service tests. Examples: Suspended, more than 90 days from expiration, lapsed over 12 months, reinstatement fee. The test passes a seeded or fixture member record and a chosen "today" into `membershipRules` and `responderService`. These tests never call the HTTP API on behalf of a non-login member, and there is no test-only login, auth bypass flag or backdoor endpoint. Everything tested over HTTP or in the browser uses one of the five real demo logins.

**Stand-in Jira and the two counters.** Escalation criteria marked "(stand-in Jira: …)" are verified with the local stand-in Jira server set to that behaviour. The stand-in keeps two separate counters for each conversation marker:

- **Create attempts:** how many ticket-creation requests reached Jira, whatever the outcome.
- **Tickets created:** how many tickets actually exist.

For example, a definite rejection followed by a successful retry is 2 create attempts and 1 ticket created. A timeout where the stand-in Jira did create the ticket is 1 create attempt and 1 ticket created. Criteria always say which counter they check. A final run against the real Jira test site repeats Story 14.

**Test fixtures versus bypasses.** Some cases need time to have passed (2 minutes, 24 hours) or member data to change. Tests may set that up by editing fixture data in the test database, such as an attempt's start time or a member's balance. This is data setup, not an authentication bypass. The request under test still goes through normal login and authorization.

## Must-have

### Story 1 — Log in with email and password

**Story:** As a returning member, I want to log in with my email and password, protected against repeated password guessing, so that I can see my own membership data safely.

**Acceptance criteria:**

- Given I'm on `/login`, when I enter `priya.raman@example.org` and the demo password and click "Log in", then I land on `/` and the header shows "Priya Raman" and a "Log out" button.
- Given I'm on `/login`, when I enter a correct email with a wrong password and click "Log in", then I stay on `/login` and see "Email or password is incorrect."
- Given I'm on `/login`, when I enter `nobody@example.org` or `helen.brooks@example.org` (a member with no login) with any password, then I see the same "Email or password is incorrect." message.
- Given I'm on `/login`, when I click "Log in" with the email or password empty, then nothing is submitted and the empty field shows "Required".
- Given I've failed to log in 5 times for `priya.raman@example.org` within 15 minutes, when I try a 6th time, even with the correct password, then I stay on `/login` and see "Too many login attempts. Please wait 15 minutes and try again."
- Given the 15-minute block has passed, when I log in with the correct password, then I land on `/`, and my failed-attempt count starts again from zero.
- Given the database after seeding, when the `users` table is inspected, then no password column contains the plain demo password. Each holds a bcrypt hash.
- Given I'm on `/login`, then there is no sign-up link or button on the page.

**Priority:** Must-have
**Effort:** Medium

### Story 2 — Session persists across reload

**Story:** As a signed-in member, I want my session to persist across page reloads so that I don't have to log in every time.

**Acceptance criteria:**

- Given I'm logged in as P1 and on `/`, when I reload the page, then I'm still on `/` and the header still shows "Priya Raman".
- Given I'm logged in, when I close the tab and open the app URL in a new tab, then I land on `/` without seeing `/login`.
- Given I'm logged in and on `/conversations/:id`, when I reload, then the same conversation is still selected and its messages are visible.
- Given my session token has expired (8 hours after login, or a token edited to be expired in tests), when I reload or send a message, then I'm taken to `/login` and see "Your session has expired. Please log in again."
- Given I'm not logged in, when I visit `/` or `/conversations/:id` directly, then I'm redirected to `/login`.

**Priority:** Must-have
**Effort:** Small

### Story 3 — Log out

**Story:** As a signed-in member, I want to log out so that my session ends on this device.

**Acceptance criteria:**

- Given I'm logged in, when I click "Log out" in the header, then I land on `/login` and the login form is shown empty.
- Given I've logged out, when I press the browser Back button, then I'm on `/login`, not the workspace.
- Given I've logged out, when I visit `/` directly, then I'm redirected to `/login`.
- Given I've logged out, when the page reloads, then I'm still logged out.

**Priority:** Must-have
**Effort:** Small

### Story 4 — Seeded demo accounts (replaces sign-up)

**Story:** As a demo presenter, I want five ready-made demo login accounts covering distinct scenarios, backed by 50 realistic member records, so that I can show the product without creating accounts.

_Sign-up is excluded by the approved scope. This story takes the place of the standard "sign up" story._

**Acceptance criteria:**

- Given a fresh clone, when the seed command runs, then the database has exactly 50 members, exactly 5 login accounts (P1 to P5), 5 categories, benefits for every category, and at least 20 FAQs and policies.
- Given the seed has run, when each of P1 to P5 logs in with the demo password, then each lands on `/` showing their own name in the header, and their membership profile returned by the API matches the persona table above.
- Given the seed has run, when the 45 other members' emails are tried on `/login`, then each gets "Email or password is incorrect."
- Given a fresh clone with no `server/.env`, when `npm run setup` runs in `server/`, then `server/.env` is created with a random `JWT_SECRET` of at least 32 characters. Running setup again keeps the same secret. Two separate clones get different secrets.
- Given `JWT_SECRET` is missing or shorter than 32 characters, when the server starts, then it exits with "JWT_SECRET is missing. Run `npm run setup` in the server folder." and doesn't listen on its port. The code contains no hard-coded fallback secret.
- Given the seed has already run, when it runs again, then there are still exactly 50 members and 5 login accounts, existing conversations are still there, and the dates have been refreshed relative to the new seed date.
- Given every seeded email, then each ends in `@example.org`, and names are realistic (no "Test User" or numbered placeholders).
- Given I visit `/signup`, then I see "Page not found" with a link back to the workspace.
- Given the README, then it lists P1 to P5 with their scenario and the demo password, with a note that the password is for local synthetic-data demonstrations only.
- Given the README, then it includes a short operator runbook covering:
  - How to recognise a stuck uncertain escalation (the member sees "We couldn't confirm your ticket…" or the conversation stays on "Confirming…").
  - How to search Jira for the conversation marker `[MA-<conversation id>]`.
  - How to run the resolution script with `--ticket` or `--confirm-not-created`, the required operator name and audit note, and what each outcome does.
  - How to view the escalation's history.

**Priority:** Must-have
**Effort:** Medium

### Story 5 — Members can only see their own data

**Story:** As a member, I want my record, conversations and tickets to be visible only to me so that my membership information stays private.

**Acceptance criteria:**

- Given I'm logged in as P1, when I open the workspace, then the conversation list shows only P1's conversations, and the membership profile API returns only P1's record.
- Given P2 has a conversation with ID X, when I (logged in as P1) visit `/conversations/X`, then I see "Conversation not found" and none of P2's messages.
- Given P2's conversation X, when P1's session calls the conversation, message, escalation preview or escalation status API for X directly, then each returns a "not found" error identical to the response for a made-up ID.
- Given no session, when any member, conversation or escalation API is called, then it returns "unauthenticated" and no data.
- Given a request that includes another member's ID in its body or query, when it's sent with P1's session, then the response still contains only P1's data. The supplied ID is ignored.
- Given the conversation IDs in the address bar, then they are random strings, not sequential numbers.

Escalation authorization (API-level tests, each with real logins):

- Given P2 has an escalation offer in conversation X, when P1's session calls escalation confirm for X with any preview version, then the response is "not found". Jira create attempts for X stay at 0, and no escalation record is created or changed for X.
- Given P2's conversation X has an uncertain escalation older than 2 minutes, when P1's session calls escalation reconcile for X, then the response is "not found", no Jira search is made, and X's escalation state, last-reconciled time and history are unchanged.
- Given P2's conversation X, when P1's session calls the escalation preview, status or decline-offer API for X, then each returns "not found" and reveals nothing about X.
- Given no session, or an expired session, when escalation preview, confirm, status, reconcile or decline-offer is called for any conversation, then it returns "unauthenticated" or "session expired", and nothing is read, created or changed.
- Given P1 owns conversation Y, when P1 calls confirm for Y with a body that also contains P2's member ID or conversation ID, then the extra fields are ignored and only Y is affected.

**Priority:** Must-have
**Effort:** Medium

### Story 6 — Chat with the assistant

**Story:** As a member, I want to type a membership question in a chat window and get a reply in the same conversation so that getting help feels like messaging.

**Acceptance criteria:**

- Given I'm in an empty conversation, when I type "Hello" and click "Send" (or press Enter), then my message appears as a member bubble and an assistant reply appears below it, and the message box clears.
- Given a reply is being prepared, then a "MemberAssist is typing…" indicator shows, and the "Send" button is disabled until the reply arrives.
- Given the message box is empty or contains only spaces, then the "Send" button is disabled.
- Given I type more than 1,000 characters, then a counter shows "1,000 character limit" in red, "Send" is disabled, and nothing is sent.
- Given I've sent messages, when I reload the page, then all messages in the conversation are shown in the same order.
- Given I send the first message in a new conversation, then the conversation appears at the top of the conversation list, titled with that message.

**Priority:** Must-have
**Effort:** Medium

### Story 7 — Ask about membership status and expiration

**Story:** As a member, I want to ask about my membership status and expiration date so that I know whether I'm in good standing and when I need to act.

**Acceptance criteria:**

- Given I'm P1, when I send "What's my membership status?", then the reply contains "Professional", "Active" and the expiration date (seed + 75 days).
- Given I'm P2, when I send "When does my membership expire?", then the reply says my membership is expiring soon and gives the date seed + 20 days.
- Given I'm P3, when I send "Am I still a member?", then the reply says I'm in the grace period, that my membership expired on seed − 10 days, and that voting rights and member event rates are paused until I renew.
- Given I'm P4, when I send "What's my status?", then the reply says my membership is lapsed and benefits are inactive.
- Given a member record with stored status Suspended (internal service test, no login involved), when status is worked out for any "today", then it's "Suspended", whatever the dates are. The status reply text names the suspension and offers escalation.
- Given each persona, then the status returned by the membership profile API matches the status in the reply.

**Priority:** Must-have
**Effort:** Medium

### Story 8 — Ask about renewal eligibility

**Story:** As a member, I want to ask whether I'm eligible to renew so that I know if I can renew now and what's blocking me if not.

**Acceptance criteria:**

- Given I'm P1, when I send "Can I renew?", then the reply says I'm eligible to renew and states renewal dues of $295.00.
- Given I'm P3 (grace period), when I send "Can I renew my membership?", then the reply says I'm eligible and mentions no reinstatement fee.
- Given I'm P4, when I send "Can I renew?", then the reply says I can't renew until my outstanding balance of $25.81 is cleared, that payment isn't available in the app, and no escalation offer is shown.
- Given I'm P5, when I send "Can I renew at the student rate?", then the reply says I can't renew as a Student because my student verification has expired, and the "Escalate to support" and "No thanks" buttons appear under the reply.
- Given a member record more than 90 days from expiration (internal service test), when renewal eligibility is checked, then the result is "not yet eligible" with the window-opening date (expiration − 90 days), and the reply states that date.
- Given a member record lapsed between 30 days and 12 months with no balance (internal service test), when eligibility is checked, then the result is eligible with a $25.00 reinstatement fee, and the reply states the fee.
- Given a member record lapsed over 12 months (internal service test), when eligibility is checked, then the result is "must rejoin" with escalation needed, and the reply offers escalation.
- Given the boundary days (exactly 90 days before, 30 days after and 12 months after expiration), when eligibility is checked in internal service tests, then each boundary falls on the side defined in PRD section 13.

**Priority:** Must-have
**Effort:** Medium

### Story 9 — Ask about dues and balance

**Story:** As a member, I want to ask about my dues, payment plan and any outstanding balance so that I know what I owe and when.

**Acceptance criteria:**

- Given I'm P1, when I send "How much are my dues?", then the reply states annual dues of $295.00, the annual plan, and an outstanding balance of $0.00.
- Given I'm P2, when I send "What do I pay each month?", then the reply states the monthly plan at $13.13 per month (Early Career $150.00 ÷ 12 + 5%), and a balance of $0.00.
- Given I'm P3, when I send "What are my dues?", then the reply states the quarterly plan at $101.71 per quarter (Fellow $395.00 ÷ 4 + 3%).
- Given I'm P4, when I send "Do I owe anything?", then the reply states an overdue balance of $25.81, due on seed − 40 days, and says payment can't be made in the app.
- Given each persona, then the payment plan, installment amount and balance returned by the membership profile API match the reply.

**Priority:** Must-have
**Effort:** Small

### Story 10 — Ask about benefits

**Story:** As a member, I want to ask what benefits my membership includes so that I can make use of them.

**Acceptance criteria:**

- Given I'm P1, when I send "What are my benefits?", then the reply lists every benefit seeded for Professional.
- Given I'm P3 (grace period), when I send "What benefits do I have?", then the reply lists the Fellow benefits and marks voting rights and member event rates as paused until renewal.
- Given I'm P4 (lapsed), when I send "What benefits do I get?", then the reply says benefits are inactive until I reinstate, and lists what Professional includes.
- Given I'm P5, when I ask about benefits, then only Student benefits are listed.

**Priority:** Must-have
**Effort:** Small

### Story 11 — Ask general policy questions

**Story:** As a member, I want to ask general policy questions (grace period, refunds, category changes and similar) so that I get the association's official answer.

**Acceptance criteria:**

- Given the seeded FAQ "How long is the grace period?", when I send "how long is the grace period", then the reply contains that FAQ's answer.
- Given a seeded policy on changing category, when I send "How do I change my membership category?", then the reply contains that policy's answer.
- Given a question that matches no topic or FAQ (e.g. "Can you book my flight to the conference?"), when I send it, then the reply says "I'm not able to answer that one." and the "Escalate to support" and "No thanks" buttons appear.
- Given the scripted 30-question test set, when it's run against all five personas, then at least 80% get the expected answer without an escalation offer (testing target).

**Priority:** Must-have
**Effort:** Medium

### Story 12 — Be offered escalation when unresolved

**Story:** As a member, when my question can't be resolved, I want to be offered escalation to the support team so that I'm not left stuck.

**Acceptance criteria:**

- Given an unresolved reply (no match, P5's student renewal, or a billing-dispute message such as "I was charged twice"), then "Escalate to support" and "No thanks" buttons appear directly under that reply.
- Given the buttons are shown, when I do nothing, then no ticket is created, and Jira create attempts stay at 0.
- Given I click "No thanks", then both buttons disappear, Jira create attempts stay at 0, and the message box stays enabled.
- Given I declined an offer, when I reload the page, then the buttons for that offer do not reappear.
- Given an offer was shown under an earlier reply, when I send another message, then the earlier offer's buttons disappear. Only the newest unresolved reply can carry an offer.
- Given an earlier escalation offer was declined, when a later reply is unresolved, then a new offer appears under that later reply.
- Given the conversation already has a ticket, when a later reply is unresolved, then no escalation buttons appear, and the reply shows "This conversation is already with the support team (ticket {KEY})."

**Priority:** Must-have
**Effort:** Small

### Story 13 — Ask for a human directly

**Story:** As a member, I want to ask for a human directly ("talk to someone") so that I can escalate without first getting a failed answer.

**Acceptance criteria:**

- Given I'm in a conversation without a ticket, when I send "I want to talk to a person", "speak to a human" or "contact support", then the reply says "I can pass this to the membership support team." and the "Escalate to support" and "No thanks" buttons appear. No answer attempt is made first.
- Given I click "Escalate to support" from that offer, then the confirmation dialog opens and lists the escalation reason as "Member requested a human".
- Given the conversation already has a ticket, when I ask for a human, then the reply shows the existing ticket reference instead of a new offer.

**Priority:** Must-have
**Effort:** Small

### Story 14 — Confirm escalation and get a real ticket reference

**Story:** As a member, I want to confirm escalation and receive a real support ticket reference so that I can follow up with staff.

**Acceptance criteria:**

- Given an escalation offer, when I click "Escalate to support", then a dialog titled "Send this to the support team?" opens. It lists, with my actual values:
  - Name, Member number, Email, Category, Status, Expiration date, Payment plan and Outstanding balance.
  - My question and the escalation reason.
  - A scrollable box with the messages to be included, up to the last 10.
  - The sentence "This information will be shared with the association's support team in Jira."
- Given the dialog is open, when I click "Cancel", then it closes, Jira create attempts stay at 0, and the offer's buttons are still available.
- Given the dialog is open (stand-in Jira: success with key `MS-142`), when I click "Create ticket", then the button changes to "Creating ticket…" and is disabled. The dialog then closes, and the chat shows "Ticket MS-142 has been created. The membership team will follow up by email." Create attempts are 1 and tickets created are 1.
- Given the ticket was created, then the stand-in Jira received a summary starting with `[MemberAssist]` and containing `[MA-<conversation id>]`, and a description containing exactly the values shown in the dialog, including my email.
- Given the ticket was created, when I reload the page, then the ticket message is still in the conversation.

Preview change detection: the confirm request must match exactly what the member reviewed.

- Given the dialog is open and a new message is added to the conversation from another tab, when I click "Create ticket", then the dialog shows "This conversation changed. Please review the details again." with refreshed contents. Jira create attempts stay at 0 until I click "Create ticket" again on the refreshed dialog.
- Given the dialog is open and my membership record changes before I confirm (test fixture: P1's balance changes from $0.00 to $25.00), when I click "Create ticket", then the dialog shows the same "changed" message with the new balance displayed. Create attempts stay at 0 until I confirm the refreshed dialog, and the ticket description then contains $25.00.
- Given the dialog is open and a worked-out value changes before I confirm (test fixture: P2's expiration moves into the past, so the status changes from "Expiring soon" to "Grace period"), when I click "Create ticket", then the dialog refreshes with the new status, and nothing is sent until I confirm again.
- Given the dialog is open and nothing has changed, when I click "Create ticket", then the ticket's description is identical, field for field, to the dialog's contents.
- Given the real Jira test site is configured (final integration run), when P5 escalates, then a request appears in the Jira service desk with the `[MemberAssist]` prefix and the marker, and its key appears in the chat. The testing target is within 15 seconds.

**Priority:** Must-have
**Effort:** Large

### Story 15 — Never create a duplicate ticket

**Story:** As a member, I want escalation to create only one ticket even if I click more than once or my connection is unreliable so that staff don't get duplicate cases.

**Acceptance criteria:**

Double clicks and simultaneous requests:

- Given the dialog is open (stand-in Jira: success), when I double-click "Create ticket", then create attempts are exactly 1 and tickets created are exactly 1, and one ticket message appears.
- Given the same conversation is open in two tabs, when "Create ticket" is clicked in both at nearly the same time, then create attempts are exactly 1 and tickets created are exactly 1, and both tabs end up showing the same ticket key.
- Given 10 simultaneous confirm requests for one conversation (API-level test, P1's real session), then create attempts are exactly 1. Every response is either "created" with the same key or "in progress", and every "in progress" resolves to that key on the next status check.

Uncertain outcomes (the escalation's own attempt count must equal the stand-in Jira's create attempts):

- Given (stand-in Jira: create times out after receiving the request, and the ticket is created), when I click "Create ticket", then after about 10 seconds the dialog shows "We're confirming whether your ticket was created. Please check again in a couple of minutes. We won't create a duplicate." and a "Check again" button. The "Create ticket" button is gone. Create attempts are 1 and tickets created are 1.
- Given an uncertain escalation less than 2 minutes old, when I click "Check again", then the same message stays, no Jira search is made, and create attempts don't change.
- Given an uncertain escalation older than 2 minutes (stand-in Jira: search returns ticket `MS-150` with the exact marker), when I click "Check again" or reopen the conversation, then the chat shows "Ticket MS-150 has been created…". Create attempts are still 1 and tickets created are still 1.
- Given an uncertain escalation older than 2 minutes (stand-in Jira: the create timed out without creating a ticket, and search returns zero results), when I click "Check again", then the "still confirming" message stays and no "Create ticket" option appears. Create attempts stay at 1 and tickets created stay at 0.
- Given an uncertain escalation (stand-in Jira: search errors or times out), when I click "Check again", then the "still confirming" message stays, and create attempts don't change.
- Given an uncertain escalation (test fixture: attempt started more than 24 hours ago), when I open the conversation, then I see "We couldn't confirm your ticket. Please contact the membership office and quote reference MA-<conversation id>." and no "Create ticket" option.
- Given (stand-in Jira: create responds with key `MS-160` after the attempt was already marked uncertain), then the escalation ends up created with `MS-160`. Create attempts are 1 and tickets created are 1.

Operator reconciliation (I act as the operator). Every resolution needs reliable evidence and leaves an audit note:

- Given an uncertain escalation and a ticket `MS-151` in Jira whose summary contains the conversation's exact marker, when the operator runs the resolution script with `--ticket MS-151`, an operator name and an audit note (e.g. "Found MS-151 by marker search in Jira on 2026-12-03"), then the script fetches MS-151 from Jira and confirms that it exists and that its summary contains the exact marker. The escalation becomes created with MS-151, and no create call is made (create attempts unchanged). The escalation history gains an "operator ticket recorded" entry with the operator name, the note, the verified key and the time.
- Given `--ticket MS-999` where MS-999 doesn't exist in Jira, or its summary lacks this conversation's marker, when the script runs, then it refuses with a clear reason, exits with a failure code, and changes nothing. The escalation stays uncertain, and the refusal is recorded in the history with the reason.
- Given Jira is not configured or can't be reached, when the script runs with `--ticket`, then it refuses, because the ticket can't be verified, and changes nothing.
- Given an uncertain escalation whose attempt started at least 75 minutes ago (stand-in Jira: issue keys MS-131 to MS-158 all exist, none contains the marker, and MS-159 to MS-178 don't exist), when the script runs with `--confirm-not-created`, an operator name and an audit note of at least 20 characters, then:
  - The script runs the authoritative issue-key scan and prints its summary.
  - It asks the operator to type `CONFIRM`, then sets the escalation to failed with the reason "operator confirmed not created".
  - It records an "operator confirmed not created" entry with the operator name, the note, the time and the evidence: the key range, the number of issues checked, the window and the beyond-the-top probe result.
- Given a marker search that returns nothing and an operator ready to confirm, but no complete scan, then the script refuses. An empty or failed search plus manual confirmation is never enough. Specifically:
  - The attempt started less than 75 minutes ago: refused as "too early".
  - The stand-in Jira's search errors, or Jira isn't configured: refused as "evidence unavailable".
  - Any key in the range is missing or unreadable (stand-in Jira: MS-140 deleted): refused as "incomplete scan", naming MS-140.
  - Any key in the range has the marker in its summary: refused, telling the operator to use `--ticket`.
  - Any of the 20 keys after the newest indexed issue exists: refused as "issues beyond index".
  - More than 500 keys in the range: refused as "range too large".

  In every refusal the escalation stays uncertain, and an "operator refused" entry records the reason and the evidence gathered.
- Given that operator confirmation, when I next open the conversation, then I see "Your earlier request didn't reach the support system. Would you like to create the ticket now?" with the confirmation dialog. Create attempts increase, by exactly 1, only when I click "Create ticket".
- Given the script is run without an operator name or audit note, or with a note shorter than 20 characters, then it refuses with a usage message and changes nothing.
- Given the escalation is not uncertain (created, failed, in progress or absent), when the script runs with either option, then it refuses and changes nothing.
- Given any operator action, then the member's chat never shows the operator's name or note. They're audit data only.

Escalation authorization for confirm and reconcile is tested in Story 5.

**Priority:** Must-have
**Effort:** Large

### Story 16 — Clear message when escalation can't be completed

**Story:** As a member, I want a clear message when escalation can't be completed so that I know whether to retry or contact staff another way.

**Acceptance criteria:**

- Given the server started without the Jira settings, when I click "Create ticket", then the dialog shows "Escalation isn't set up yet, so we couldn't create a ticket. Please contact the membership office directly." No ticket reference appears, create attempts are 0, and the escalation history records a "not configured" entry.
- Given the server started without the Jira settings, then the server log lists the names of the missing settings, never any values, and every other story still works.
- Given (stand-in Jira: rejects with 400 or 401), when I click "Create ticket", then the dialog shows "We couldn't reach the support system. Please try again in a moment." and a "Try again" button.
- Given (stand-in Jira: connection refused), when I click "Create ticket", then the same "couldn't reach" message and "Try again" button show.
- Given a definite failure (create attempts 1, tickets created 0), when the stand-in Jira is switched to success and I click "Try again", then a ticket is created and its key is shown. Create attempts are 2 and tickets created are 1, and the escalation's attempt count is 2.
- Given any failure or uncertain state, then no text resembling a ticket key appears in the chat.

**Priority:** Must-have
**Effort:** Medium

### Story 17 — Conversation history

**Story:** As a member, I want my conversations, including any ticket reference, to be saved and viewable later so that I can see what I asked and what happened.

**Acceptance criteria:**

- Given I've had three conversations as P1, when I log out and log back in, then the conversation list shows all three, newest first, each with its date and title (its first question).
- Given I click a conversation in the list, then the URL becomes `/conversations/<id>`, and all its messages are shown in order.
- Given a conversation was escalated, when I open it from the list, then the ticket message with its key is shown in the conversation. (List badges are Story 22, a should-have.)
- Given P2 has conversations, when P1 logs in, then none of P2's conversations appear.

**Priority:** Must-have
**Effort:** Small

### Story 18 — Start a new conversation

**Story:** As a member, I want to start a new conversation so that separate issues, and their tickets, don't get mixed together.

**Acceptance criteria:**

- Given I'm in the workspace, when I click "New conversation", then an empty chat opens showing "Ask me about your membership." and the message box is focused. (Suggested question buttons are Story 19, a should-have.)
- Given I've opened a new conversation, when I send its first message, then it appears at the top of the conversation list and the URL becomes `/conversations/<new id>`.
- Given my current conversation has an empty new conversation already open, when I click "New conversation" again, then I stay on that empty conversation, and no second empty conversation is created.
- Given my previous conversation has ticket MS-142, when I start a new conversation and escalate in it (stand-in Jira: success with `MS-143`), then the new conversation shows MS-143, the old one still shows MS-142, and each conversation's marker has exactly 1 create attempt and 1 ticket created.

**Priority:** Must-have
**Effort:** Small

## Should-have

### Story 19 — Suggested questions

**Story:** As a member, I want suggested question buttons so that I can start without knowing what to type.

**Acceptance criteria:**

- Given an empty conversation, then four buttons show: "What's my membership status?", "Can I renew now?", "How much are my dues?" and "What are my benefits?".
- Given I click one, then its text is sent as my message, and the assistant replies as if I'd typed it.
- Given the conversation has at least one message, then the suggested questions are hidden.

**Priority:** Should-have
**Effort:** Small

### Story 20 — Membership summary panel

**Story:** As a member, I want a membership summary panel beside the chat so that I see the key facts at a glance.

**Acceptance criteria:**

- Given I'm logged in as any persona, then the right-hand panel titled "Your membership" shows:
  - Name, Member number and Category.
  - A status badge.
  - Expiration date, Payment plan and Balance.
- Given P1 to P5, then each value matches the persona table, and the status badge text is exactly one of "Active", "Expiring soon", "Grace period", "Lapsed" or "Suspended".
- Given I'm P4, then the balance shows "$25.81 overdue" in the warning colour.

**Priority:** Should-have
**Effort:** Small

### Story 21 — Friendly acknowledgement when declining

**Story:** As a member, I want a friendly acknowledgement when I decline an escalation offer so that I know I can keep chatting.

_The decline action itself (buttons hide, no ticket, the offer stays declined after reload) is must-have Story 12. This story adds only the acknowledgement._

**Acceptance criteria:**

- Given an escalation offer, when I click "No thanks", then the assistant adds the reply "No problem. Ask me anything else." to the conversation.
- Given I reload after declining, then that acknowledgement is still shown in the conversation.

**Priority:** Should-have
**Effort:** Small

**Priority:** Should-have
**Effort:** Small

### Story 22 — Ticket badges in the conversation list

**Story:** As a member, I want escalated conversations marked with their ticket reference in my conversation list so that I can find them quickly.

**Acceptance criteria:**

- Given a conversation with ticket MS-142, then its list entry shows a "MS-142" badge.
- Given a conversation whose escalation is uncertain, then its list entry shows a "Confirming…" badge instead of a key.
- Given a conversation with no escalation, or a failed one, then no badge is shown.

**Priority:** Should-have
**Effort:** Small

## Nice-to-have

None of these are part of the current MVP. They get no code, no routes, no database tables or columns, no disabled buttons and no placeholder screens. They're listed only as future candidates.

- As a member, I want to see my ticket's live status from Jira so that I know when it's being worked on.
- As a member, I want an email confirmation when a ticket is created so that I have a record outside the app.
- As a member, I want to reset my password so that I can recover access myself.
- As an operator, I want persistent account lockout with an admin unlock so that password guessing is stopped across restarts.
- As an operator, I want uncertain escalations reconciled in the background so that members don't have to come back and check.
- As a member, I want to browse help articles so that I can find answers without chatting.
- As a member, I want to use the assistant in my language so that I understand the answers fully.
- As a member, I want to attach a file to an escalation so that staff can see a receipt or screenshot.

## Edge cases to discuss

- **The session expires in the middle of an escalation.** If the 8-hour token expires while the dialog is open, "Create ticket" returns "unauthenticated" and the member is sent to login. If the claim had already succeeded, the escalation continues on the server, and after logging in the member should see its outcome (created, or confirming) when they reopen the conversation. Confirm that this is the expected experience.
- **The member keeps typing while a ticket is being created.** New messages after the preview make the version check refuse the confirm with "conversation changed". But a message sent after the claim and before Jira replies won't be in the ticket. The proposal is that it's simply not included, consistent with "new messages don't go to Jira".
- **The demo is run days after seeding.** Persona scenarios are relative to the seed date, so P2 ("20 days to expiry") drifts toward lapsed over time. The proposal is that the README tells presenters to re-run the seed before each demo. Re-seeding keeps conversations but refreshes dates, so old conversation replies may describe a status that no longer matches the panel.
- **An operator resolves an escalation while the member is looking at it.** The member's screen shows "still confirming" until they click "Check again" or reopen the conversation. There is no live push. Confirm this is acceptable at MVP.
- **Two different personas share one browser.** Logging out and logging in as another persona must clear the previous persona's conversations from the screen immediately, with no flash of the old data. This matters for live demos that switch personas.

The handling proposed in each of these cases was approved at review.

## Questions for the team

No open questions. Answers recorded at review:

1. The shared demo password may be documented in the README for local synthetic-data demonstrations only.
2. The product owner acts as the operator during testing. The README includes a short operator runbook (Story 4).
3. The five demo personas P1 to P5 are approved as written.
