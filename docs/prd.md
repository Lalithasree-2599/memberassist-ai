# MemberAssist AI — PRD

_Built with Sprint Zero. Reference: Intercom. Level: MVP._

## 1. Problem statement

Professional associations field the same membership questions over and over. When does my membership expire? Can I renew yet? What do I owe? What benefits does my category include? Members usually have to email or call staff and wait. Staff spend their time looking up records to answer questions the records could answer on their own. Questions that really do need a person arrive without context, so staff start every case by asking the member to explain again.

MemberAssist AI gives logged-in members an always-available chat assistant. It answers routine membership questions straight from their own record and the association's published policies and FAQs. When it can't help, it hands the question to staff as a real support ticket that carries the full context. This MVP proves the loop works end-to-end (ask, answer from data, escalate to a real ticket) before investing in AI and voice. It does so with rule-based answers and backend services that can later become AI agent tools.

## 2. Goals

Time and success figures here are testing targets under normal operating conditions (local app running, Jira test site reachable and responsive). They are not unconditional guarantees.

1. Enable a member to get an accurate answer about their status, expiration, renewal eligibility, dues or benefits within 10 seconds of opening the app (test target), with no staff involvement.
2. Answer at least 80% of a scripted set of 30 representative membership questions correctly without escalation, across the seeded member scenarios.
3. Enable a member to turn an unresolved question into a real Jira Service Management ticket and see its reference within 15 seconds of confirming (test target, normal conditions).
4. Never create more than one Jira ticket per escalated conversation, including under double-clicks, simultaneous requests and network timeouts. When the system can't tell whether a ticket exists, it keeps the escalation marked uncertain rather than risk a duplicate. The target is zero duplicates in testing.
5. Guarantee that no member can view another member's record, conversations or tickets, verified by direct API attempts.

## 3. Non-goals

Excluded by the approved scope:

- Member sign-up. Demo login accounts are seeded instead.
- Actual LLM integration. Answers are rule-based.
- Voice integration.
- Telephony.
- Payment processing. Members are told what they owe but can't pay in the app.
- Live CRM integration. Member data is synthetic and local.
- A separate support staff dashboard. Staff work in Jira.
- Advanced analytics.

Things Intercom does that are out of scope at this level:

- Omnichannel delivery (email, WhatsApp, SMS, social). Web chat only.
- Live ticket status sync back from Jira into the app.
- Workflows, routing rules, Copilot-style agent assistance and AI-written summaries.
- An embeddable widget on third-party sites, outbound messaging and product tours.
- A public help center the member can browse.
- Multi-language and auto-translation.
- Password reset, account settings and profile editing.
- Login accounts for every member. Only five demo members can log in; the other 45 records exist as data only.

## 4. Users & use cases

**Priya Raman, a mid-career Professional member.** Priya gets a reminder that her membership expires next month. She logs in on a Sunday evening and asks, "Can I renew now?" MemberAssist tells her she's within the 90-day renewal window, has no outstanding balance, and that her Professional dues are $295 on her annual plan. She gets her answer in seconds without emailing anyone.

**Marcus Okafor, a member whose student status is ending.** Marcus asks whether he can renew at the student rate. His record shows his student verification expired, so MemberAssist explains that he can't renew in the Student category without re-verifying, and offers to escalate. Marcus confirms. A ticket is created in the association's Jira service desk with his member ID, category, status and question, and he sees "Ticket MS-142 created" in the chat. A staff member picks it up already knowing the situation.

**Dana Whitfield, the association's operations lead, demoing to the board.** Dana logs in as several of the five seeded demo members to show different scenarios: an active member, one in the grace period, one with a lapsed membership and an overdue balance, and a student whose verification has expired. She asks a question the assistant can't answer, escalates it, and switches to the Jira test site to show the real ticket with context. She double-clicks the confirm button on purpose to show that only one ticket appears.

## 5. User stories

### Must-have

Authentication and access:

- **M1.** As a returning member, I want to log in with my email and password, protected against repeated password guessing, so that I can see my own membership data safely.
- **M2.** As a signed-in member, I want my session to persist across page reloads so that I don't have to log in every time.
- **M3.** As a signed-in member, I want to log out so that my session ends on this device.
- **M4.** As a member, I want my record, conversations and tickets to be visible only to me so that my membership information stays private.
- **M5.** As a demo presenter, I want five ready-made demo login accounts covering distinct scenarios, backed by 50 realistic member records, so that I can show the product without creating accounts. (This replaces the standard sign-up story, which is excluded by the approved scope.)

Core loop: ask and answer:

- **M6.** As a member, I want to type a membership question in a chat window and get a reply in the same conversation so that getting help feels like messaging.
- **M7.** As a member, I want to ask about my membership status and expiration date so that I know whether I'm in good standing and when I need to act.
- **M8.** As a member, I want to ask whether I'm eligible to renew so that I know if I can renew now and what's blocking me if not.
- **M9.** As a member, I want to ask about my dues, payment plan and any outstanding balance so that I know what I owe and when.
- **M10.** As a member, I want to ask what benefits my membership includes so that I can make use of them.
- **M11.** As a member, I want to ask general policy questions (grace period, refunds, category changes and similar) so that I get the association's official answer.

Core loop: escalate:

- **M12.** As a member, when my question can't be resolved, I want to be offered escalation to the support team so that I'm not left stuck.
- **M17.** As a member, I want to ask for a human directly ("talk to someone") so that I can escalate without first getting a failed answer.
- **M13.** As a member, I want to confirm escalation and receive a real support ticket reference so that I can follow up with staff.
- **M14.** As a member, I want escalation to create only one ticket even if I click more than once or my connection is unreliable so that staff don't get duplicate cases.
- **M15.** As a member, I want a clear message when escalation can't be completed so that I know whether to retry or contact staff another way.

Core loop: history:

- **M16.** As a member, I want my conversations, including any ticket reference, to be saved and viewable later so that I can see what I asked and what happened.
- **M18.** As a member, I want to start a new conversation so that separate issues, and their tickets, don't get mixed together.

### Should-have

- **S1.** As a member, I want suggested question buttons (e.g. "When does my membership expire?") so that I can start without knowing what to type.
- **S2.** As a member, I want a membership summary panel beside the chat (category, status, expiration, plan, balance) so that I see the key facts at a glance.
- **S3.** As a member, I want to decline an escalation offer and keep chatting so that I stay in control.
- **S4.** As a member, I want escalated conversations marked with their ticket reference in my conversation list so that I can find them quickly.

### Nice-to-have

- Live ticket status in the app, synced back from Jira.
- An email confirmation to the member when a ticket is created.
- Password reset and account settings.
- Persistent, account-level lockout and admin unlock (beyond the basic rate limiting in M1).
- Background reconciliation of uncertain escalations without the member returning.
- Browsable help center articles.
- Multi-language support.
- Attachments on escalations (e.g. a receipt screenshot).

## 6. Acceptance criteria

The business rules referenced here are defined in section 13. Jira behaviour is defined in section 14, and error messages in section 15.

**M1: Log in**

- Given a seeded member account, when I enter the correct email and password and submit, then I land on the chat workspace showing my name.
- Given a wrong password or an unknown email, when I submit, then I see "Email or password is incorrect" and stay on the login page. The message doesn't reveal which field was wrong.
- Given the database, when a password is stored, then only a one-way hash is saved and never the plain password.
- Given 5 failed login attempts for the same email from the same network address within 15 minutes, when a 6th attempt is made, then it is refused, even with the correct password, with "Too many login attempts. Please wait 15 minutes and try again."
- Given the 15-minute block has passed, when I log in with the correct password, then I'm logged in normally. A successful login resets the failure count.

**M2: Session persists**

- Given I am logged in, when I reload the page or reopen the tab, then I am still logged in and see my workspace.
- Given my session has expired, when I take any action, then I'm returned to the login page with "Your session has expired. Please log in again."

**M3: Log out**

- Given I am logged in, when I click "Log out", then my session is cleared and I'm returned to the login page.
- Given I have logged out, when I press Back or visit the workspace address directly, then I'm redirected to login.

**M4: Own data only**

- Given I am not logged in, when any member-data, conversation or escalation request is made, then it is rejected as unauthenticated and no data is returned.
- Given I am logged in as member A, when a request asks for member B's conversation or escalation by ID, then it is answered as "not found" and nothing about B is revealed.
- Given I am logged in, when I request my membership details, then the server identifies me from my session only and never from a member ID supplied in the request.

**M5: Seeded demo accounts**

- Given a fresh clone, when the seed script runs, then 50 synthetic members exist with varied categories, statuses, expiration dates, payment plans and renewal scenarios, plus seeded policies, benefits and FAQs.
- Given the seed has run, then exactly five members have login accounts. The other 45 have no login credentials, and any login attempt with their emails fails with the standard "incorrect" message.
- Given the README, when a presenter reads it, then it lists the five demo accounts, the scenario each one shows, and the shared demo password (stored only as a hash in the database).
- Given the seed runs twice, when it finishes, then there are still exactly 50 members and five login accounts (the seed is repeatable).

**M6: Chat**

- Given I am in a conversation, when I send a non-empty message, then it appears in the thread and the assistant's reply appears below it.
- Given I send an empty message or one over 1,000 characters, then nothing is sent and I see an inline hint.
- Given I reload the page, then the conversation's messages are still there in order.

**M7: Status and expiration**

- Given I am an active member, when I ask "What's my membership status?", then the reply states my category, my status (worked out per rule 13.2) and my expiration date.
- Given I am within 60 days of expiration, when I ask, then the reply says my membership is expiring soon and gives the date.
- Given I am in the grace period or lapsed, when I ask, then the reply says so and explains what that means for my benefits (rule 13.5).

**M8: Renewal eligibility**

- Given I meet every condition in rule 13.3, when I ask "Can I renew?", then the reply says I'm eligible and states my renewal dues.
- Given I'm blocked by a rule (outside the window, outstanding balance, suspended, student verification expired, or lapsed over 12 months), when I ask, then the reply names the specific reason and what I'd need to do.
- Given the blocking reason needs staff action (suspended, student re-verification, lapsed over 12 months), then the reply also offers escalation.

**M9: Dues and balance**

- Given my record, when I ask "How much are my dues?", then the reply states my category's annual dues, my payment plan, the installment amount if on a plan (rule 13.4) and my current outstanding balance.
- Given I have an overdue installment, when I ask, then the reply states the overdue amount and its due date, and says payment can't be made in the app.

**M10: Benefits**

- Given my category, when I ask "What are my benefits?", then the reply lists the benefits seeded for my category.
- Given I'm lapsed, when I ask, then the reply explains that benefits are inactive until I reinstate, while still listing what my category includes.

**M11: Policy and FAQ questions**

- Given a seeded FAQ matches my question's keywords, when I ask, then the reply gives that FAQ's answer.
- Given a question matches nothing with enough confidence, then the assistant says it can't answer and offers escalation (M12).

**M12: Escalation offered**

- Given my question is unresolved (no confident match, or a rule outcome that needs staff), then the reply includes an "Escalate to support" action and a "No thanks" action.
- Given escalation is offered, then no ticket is created until I explicitly confirm.

**M13: Escalation creates a real ticket**

- Given escalation is offered, when I click "Escalate to support", then a confirmation dialog shows every item that will be sent to Jira: my name, member number, email, category, status, expiration date, payment plan, outstanding balance, my unresolved question, the escalation reason, and the messages to be included. Nothing is sent that the dialog doesn't show.
- Given Jira is configured and responding normally, when I confirm, then the confirm action shows a working state, a request is created in the Jira Service Management test project, and the returned ticket reference (e.g. "MS-142") appears in the conversation. The test target is within 15 seconds.
- Given the ticket is created, then its summary starts with `[MemberAssist]` and contains the conversation's unique marker, and its description contains exactly the information disclosed in the dialog (section 14).
- Given a ticket was created, when I reload or reopen the conversation later, then the ticket reference is still shown.

**M14: No duplicate tickets**

- Given I click confirm twice quickly, then exactly one Jira ticket exists for the conversation and both clicks show the same reference.
- Given two confirm requests for the same conversation arrive at the server at the same moment (two tabs, or a scripted test), then exactly one Jira ticket is created and both requests end up with the same reference.
- Given the Jira call times out or the result is otherwise uncertain, then the escalation is marked uncertain and I see "We're confirming whether your ticket was created. Please check again in a couple of minutes. We won't create a duplicate."
- Given an uncertain escalation, when I check again before Jira's indexing wait has passed (2 minutes after the uncertain attempt), then no search conclusion is drawn, no new ticket is created, and the status stays uncertain.
- Given an uncertain escalation after the indexing wait, when I check again, then the system searches Jira for the conversation's unique marker. If a ticket is found, it's adopted and its reference shown. If the search fails, times out or returns anything unclear, the status stays uncertain and no ticket is created.
- Given the search succeeds after the indexing wait and finds no ticket, then the escalation stays uncertain, no ticket is created, and I can't re-confirm. An empty search is never treated as proof that no ticket exists.
- Given an uncertain escalation, then it leaves the uncertain state only on reliable evidence: either a search finds the matching ticket (it's adopted), or an operator checks Jira and records that no ticket exists (escalation becomes available again).
- Given an escalation is still uncertain 24 hours after the attempt, then I'm told "We couldn't confirm your ticket. Please contact the membership office and quote reference MA-<conversation id>." It stays uncertain and no ticket is created automatically.
- Given a conversation already has a ticket, then the escalate action is no longer offered in it.

**M15: Escalation unavailable**

- Given Jira credentials are missing, when I confirm escalation, then I see "Escalation isn't set up yet, so we couldn't create a ticket. Please contact the membership office directly." and no ticket reference is shown.
- Given Jira rejects or can't be reached, when I confirm, then I see "We couldn't reach the support system. Please try again in a moment." and a retry action.
- Given either failure, then the attempt is recorded, no fake reference is ever shown, and a later retry is allowed. (Uncertain outcomes follow M14 instead and are never treated as plain failures.)
- Given the server starts without Jira credentials, then the server log names the missing settings and everything except escalation works normally.

**M16: History**

- Given I've had conversations, when I log in again, then I see my past conversations listed newest first, each with its date and first question.
- Given I open a past conversation, then I see all its messages and any ticket reference.

**M17: Ask for a human directly**

- Given I'm in a conversation that hasn't been escalated, when I send a message asking for a person (e.g. "talk to someone", "speak to a human", "contact support"), then the reply acknowledges the request and offers "Escalate to support" straight away, without first trying to answer.
- Given I accept, then the normal confirmation dialog and single-ticket rules apply (M13, M14). The escalation reason is recorded as "member requested a human".

**M18: New conversation**

- Given I'm in the workspace, when I click "New conversation", then an empty conversation opens, becomes the selected one, and is saved to my list once I send its first message.
- Given my previous conversation was escalated, when I start a new one, then the new one can be escalated separately and gets its own ticket.
- Given I have an existing empty conversation, when I click "New conversation" again, then I'm taken to that empty conversation instead of creating another.

## 7. Risks & assumptions

**Risks**

- **The Jira test environment is an external dependency.** The core loop's final step needs a reachable Jira Service Management site, a service desk, a request type, and an API token belonging to a user allowed to raise requests. A misconfigured request type (required fields we don't send) will make every escalation fail. You will set up a separate test environment before integration testing. Until then, escalation is built and tested against simulated Jira responses. Mitigation: a setup checklist in the README and a startup check that logs what's missing.
- **Uncertain Jira outcomes.** A timeout can happen after Jira has already created the ticket. Mitigation: a local escalation record with a unique-per-conversation constraint, and a unique marker in every ticket so the system can search Jira. Jira's search index can lag behind ticket creation, so the system draws no conclusion until an indexing wait has passed. Neither an inconclusive search nor an empty one authorizes a new ticket. The escalation stays uncertain until a matching ticket is found or an operator confirms that none exists. See section 14 and `docs/decisions.md`.
- **Escalations can stay uncertain.** Because an empty search doesn't count as proof, a timed-out escalation whose ticket really wasn't created stays uncertain until an operator resolves it. The member is directed to the membership office after 24 hours. This trades a possible stuck escalation for zero automatic duplicates.
- **Uncertain escalations need the member to come back.** Reconciliation happens when the member reopens or rechecks the conversation. There is no background job at MVP.
- **Rule-based matching is brittle.** Phrasings the rules don't anticipate will escalate unnecessarily. That is acceptable for the MVP, because escalation is the safe failure. The scripted question set (goal 2) measures the gap.
- **SQLite and concurrency.** SQLite handles one writer at a time. That's fine for a demo, and its transactions are enough to enforce one escalation per conversation. It isn't a multi-instance production database.
- **Credential safety.** Jira credentials live only in the backend environment and are never sent to the browser or committed. Only a test site and test token are used.

**Approved decisions** (confirmed at PRD review)

- 50 synthetic member records, with only five seeded demo login accounts that share one documented demo password, stored hashed.
- Sessions last 8 hours. After that the member logs in again. There is no "remember me".
- Seeded dates are generated relative to the day the seed runs, so "expiring soon", "grace period" and "lapsed" scenarios stay accurate whenever the demo is run.
- The membership categories, dues, renewal rules and payment plans in section 13 are fictional and approved for the demo.
- Tickets keep the `[MemberAssist]` summary prefix and a unique conversation marker.
- The escalation dialog discloses everything sent to Jira, including the member's email.
- Response-time and Jira success figures are testing targets under normal conditions, not guarantees.

**Assumptions** (still open for review)

- [ASSUMPTION] Basic login rate limiting allows 5 failed attempts per email and network address in 15 minutes, then blocks for 15 minutes. Counts are kept in memory and reset when the server restarts, which is acceptable for a local demo.
- [ASSUMPTION] The Jira indexing wait is 2 minutes after an uncertain attempt, and an escalation still uncertain after 24 hours is handed to the member as "contact the membership office".
- Approved: the product owner acts as the operator during testing. Stuck uncertain escalations are resolved with a small documented command-line script. It either records a ticket key it has verified in Jira, or confirms that no ticket exists. The latter is allowed only after an authoritative issue-key scan provides independent evidence, and it makes escalation available to the member again. This is a script, not a staff dashboard, which stays excluded. A short operator runbook is included in the README.
- Approved: there is no built-in JWT secret fallback. A random local development secret is generated with `npm run setup`.
- [ASSUMPTION] Once a conversation is escalated, it stays readable and the member can keep sending messages for their own record. Escalation isn't offered again in it, and new messages are not added to the Jira ticket. A separate issue needs a new conversation.
- [ASSUMPTION] The Jira ticket includes the last 10 messages as its conversation summary, generated by rules rather than AI.
- [ASSUMPTION] The member's full email is included in the ticket so staff can contact them. All data is synthetic.
- [ASSUMPTION] A Jira call is considered uncertain after 10 seconds without a response. An escalation stuck in progress for over 2 minutes (e.g. the server restarted mid-call) is treated as uncertain and follows the same reconciliation rules.
- [ASSUMPTION] Requests for a conversation or escalation that belongs to someone else get the same "not found" response as a missing one, so other members' records can't be discovered.

## 8. Open questions

There are no open questions blocking the build. The Jira test environment will be provided before integration testing (see Risks).

## 9. Success metrics

**Leading indicators** (testing targets under normal operating conditions)

- Self-service answer rate on the scripted 30-question test set: 80% or more answered correctly without escalation.
- Escalation success rate when the Jira test site is configured and responsive: every confirmed escalation in the test run returns a ticket reference, with a target of 15 seconds each.
- Uncertain-outcome handling in simulated timeout tests: every case ends either adopting the existing ticket or staying uncertain, never with a second ticket.
- Duplicate-ticket count across the double-click, concurrent-request and simulated-timeout tests: zero.
- Cross-member access attempts that return data: zero.

**Lagging indicators** (for a future pilot)

- Share of member conversations resolved without escalation.
- Share of escalated tickets that staff can act on without asking the member to re-explain.
- Reduction in routine membership emails and calls to the membership office.

## 10. Functional requirements

**FR-1 Authentication.** Members log in with email and password against the five seeded demo accounts. Passwords are stored as one-way hashes. Basic rate limiting blocks an email and network address for 15 minutes after 5 failed attempts. A successful login returns a session token that the browser keeps between reloads. All member-data, conversation and escalation operations need a valid session. Logging out clears the session in the browser. There is no sign-up, password reset or profile editing.

**FR-2 Authorization.** Every operation works out the member from the session, never from request input. Conversations, messages and escalations are always filtered to the session's member. Requests for anything owned by someone else return "not found".

**FR-3 Member data.** The system stores, for each member: name, email, member number, category, stored status, join date, expiration date, payment plan, outstanding balance with due date, auto-renew flag, and student verification date (Student category only). The member can view a summary of their own record.

**FR-4 Knowledge content.** The system stores benefits per category, membership policies and FAQs, each with keywords used for matching.

**FR-5 Conversations.** A member can start a new conversation at any time, send messages, and view the list and contents of their own past conversations. Every member message and assistant reply is stored with a timestamp.

**FR-6 Rule-based responder.** Each member message is classified into an intent: status, expiration, renewal eligibility, dues and balance, benefits, policy/FAQ, request for a human, greeting/help, or unknown. The reply is built from the member's record and the knowledge content using the rules in section 13. Each reply is marked resolved, or unresolved with an escalation offer.

**FR-7 Reusable services.** The logic lives in small, separately callable services with clear inputs and outputs: get member profile, work out membership status, check renewal eligibility, calculate dues, list benefits, search FAQs and policies, summarize conversation, create escalation ticket. The chat responder uses these services, and they are designed so that a future AI agent can call them as tools.

**FR-8 Escalation.** Escalation is offered on unresolved questions and on a direct request for a human. Before sending, the member sees every item that will go to Jira, including their email. When the member confirms, the system creates at most one Jira Service Management request for the conversation, stores the returned reference locally, and shows it in the conversation. Uncertain outcomes are reconciled and never cause an automatic second ticket (section 14).

**FR-9 Configuration.** Jira settings come from backend environment variables only and are documented in `.env.example` and the README. Missing settings disable escalation with a clear message but don't stop the app.

## 11. User flows

**Flow A: Log in and get an answer**

1. The member opens the app and is shown the login page.
2. They enter their email and password and submit.
3. They land on the chat workspace: a conversation list on the left, the chat in the centre and a membership summary on the right.
4. They type or tap a suggested question, e.g. "Can I renew now?"
5. The assistant replies with an answer built from their record and the rules.
6. The conversation is saved automatically.

**Flow B: Unresolved question to a Jira ticket**

1. The member asks something the rules can't resolve, e.g. "I was charged twice last month."
2. The assistant replies that it can't resolve this and shows "Escalate to support" and "No thanks".
3. The member clicks "Escalate to support" (or asks for a human directly, M17). A confirmation dialog lists everything that will be sent to Jira: name, member number, email, category, status, expiration date, payment plan, outstanding balance, the question, the escalation reason and the included messages.
4. The member clicks "Create ticket". The button switches to a working state and can't be clicked again.
5. The server creates the Jira request (or finds the existing one) and returns the reference.
6. The chat shows "Ticket MS-142 has been created. The membership team will follow up by email." The conversation is marked escalated in the list.

**Flow C: Escalation fails or is uncertain**

1. The same as Flow B through step 4.
2. If Jira isn't configured, the member sees the "not set up yet" message and no ticket.
3. If Jira rejects the request or can't be reached, the member sees "couldn't reach the support system" and a retry action.
4. If Jira times out or the result is unclear, the member sees "We're confirming whether your ticket was created". The escalation stays uncertain.
5. When the member checks again after the indexing wait, the server searches Jira for the conversation marker. If a ticket is found, its reference is shown. Otherwise (an empty or inconclusive search) the escalation stays uncertain and no ticket is created.
6. If it is still uncertain after 24 hours, the member is told to contact the membership office with the conversation reference. An operator can resolve it with the reconciliation script.

**Flow E: Start a new conversation**

1. The member clicks "New conversation".
2. An empty conversation opens with suggested questions.
3. It's added to the list once the first message is sent, and can be escalated independently of earlier conversations.

**Flow D: Return later**

1. The member logs in again days later.
2. The conversation list shows past conversations, with escalated ones tagged with their ticket reference.
3. Opening one shows the full thread.

## 12. Screens

1. **Login page.** Product name and a short tagline, email and password fields, a "Log in" button and an inline error area, which also shows the rate-limit message. A note under the form points demo users to the README for accounts. There is no sign-up link.
2. **Chat workspace (main screen).** A three-part layout.
   - **Conversation list (left):** a "New conversation" button, then past conversations newest first. Each shows its date and first question, plus a ticket badge if escalated.
   - **Chat thread (centre):** the messages, with escalation actions shown inline on unresolved replies, suggested question buttons when the conversation is empty, a text input with a send button, and a working indicator while a reply or escalation is in progress.
   - **Membership summary (right):** name, member number, category, status badge (Active, Expiring soon, Grace period, Lapsed, Suspended), expiration date, payment plan and outstanding balance.
   - **Header:** the product name, the member's name and a "Log out" button.
3. **Escalation confirmation dialog.** Lists every item that will be sent to Jira, with values: name, member number, email, category, status, expiration date, payment plan, outstanding balance, the question, the escalation reason and the included messages (shown in a scrollable box). States that this information will be shared with the association's support team in Jira. Has "Create ticket" and "Cancel" buttons, a working state, and inline success, uncertain or error messages.
4. **Not found page.** Shown for unknown addresses, with a link back to the workspace.

## 13. Membership business rules

These are illustrative rules for a fictional professional association. All of them live in the backend services (FR-7) so they can be changed in one place.

**13.1 Categories and annual dues**

| Category | Annual dues | Notes |
|---|---|---|
| Student | $75 | Requires student verification valid through the renewal date |
| Early Career | $150 | Up to 5 years after graduation |
| Professional | $295 | The standard category |
| Fellow | $395 | Awarded, not self-selected |
| Retired | $95 | Must have been a member for 10 or more years |

**13.2 Membership status.** The member's status is worked out from the expiration date and today's date, unless their stored status is Suspended:

- **Suspended:** set on the record (e.g. an installment overdue by more than 60 days, or administrative hold). This overrides everything else.
- **Active:** the expiration date is more than 60 days away.
- **Expiring soon:** the expiration date is 0 to 60 days away.
- **Grace period:** expired 1 to 30 days ago.
- **Lapsed:** expired more than 30 days ago.

**13.3 Renewal eligibility.** A member is eligible to renew when all of these are true:

1. They are not Suspended.
2. Their outstanding balance is $0.
3. They are within the renewal window: from 90 days before expiration, through the grace period, and up to 12 months after expiration. Renewing after the grace period counts as reinstatement and carries a $25 reinstatement fee.
4. For Student, the student verification is valid through the new term's start date.

Blocking outcomes and their reply:

- More than 90 days before expiration: "not yet eligible", with the date the window opens.
- Outstanding balance: states the amount and says it must be cleared first (payment isn't available in the app).
- Suspended: not eligible, and escalation is offered.
- Student verification expired: not eligible in Student, and escalation is offered (staff handle re-verification or a category change).
- Lapsed over 12 months: must rejoin as a new member, and escalation is offered.

**13.4 Payment plans**

- **Annual:** the full dues paid once at renewal.
- **Quarterly:** dues ÷ 4, plus a 3% installment fee, per quarter.
- **Monthly:** dues ÷ 12, plus a 5% installment fee, per month.
- An installment unpaid after its due date is overdue. Overdue by more than 60 days leads to Suspended.

**13.5 Benefits by status**

- **Active and Expiring soon:** all category benefits.
- **Grace period:** all benefits except voting rights and member-rate event registration.
- **Lapsed and Suspended:** benefits are inactive.

**13.6 Escalation triggers.** Escalation is offered when:

- No intent or FAQ matches with confidence.
- The member asks for a human.
- A rule outcome needs staff (suspended, student re-verification, lapsed over 12 months).
- The message contains a billing-dispute or refund keyword (e.g. "charged twice", "refund", "dispute").

**13.7 Seed scenarios.** The 50 members are spread across every category, status, plan and blocking outcome above, with at least two members per scenario. Only five of them have login accounts. These five demo personas cover: active and eligible to renew, expiring soon on a monthly plan, grace period, lapsed with an overdue balance, and a Student with expired verification.

## 14. Jira ticket creation

**What gets created.** One Jira Service Management customer request per escalated conversation, in the configured service desk and request type, through the Jira REST API.

- **Summary:** `[MemberAssist] <Member name> — <topic> [MA-<conversation id>]`. The bracketed conversation marker is unique and is used to find the ticket again.
- **Description:** member name, member number, email, category, worked-out status, expiration date, payment plan, outstanding balance, the unresolved question, the reason for escalation (e.g. "no confident match", "member requested a human" or "student verification expired"), and the last 10 messages of the conversation. This is exactly the set shown in the confirmation dialog. The server builds both from the same function, so they can't drift apart.

**Single-ticket guarantee.** This covers double clicks, concurrent requests and uncertain outcomes. The full design is recorded in `docs/decisions.md`, but the PRD requires this behaviour:

1. **One record per conversation.** The server keeps an escalation record per conversation, enforced by the database so that two records can't exist for the same conversation.
2. **Claim before calling.** Before calling Jira, the server claims the escalation by creating or updating that record to "in progress" in a single atomic step. Only the request that wins the claim calls Jira. A simultaneous request that loses waits briefly and returns the same outcome, or reports "in progress".
3. **Record every outcome.**
   - **Created:** the ticket reference is stored and every later request returns it without calling Jira.
   - **Definitely failed:** Jira returned an error saying the request was rejected, or the connection was refused before anything was sent. The failure is recorded and a retry may claim it again.
   - **Uncertain:** a timeout, a server error from Jira, a connection dropped mid-call, or an attempt stuck in progress for over 2 minutes. The record is marked uncertain with the time of the attempt.
4. **Reconcile, never guess.** An uncertain record is only resolved by evidence, never by creating a ticket automatically.
   - **During the indexing wait** (2 minutes after the uncertain attempt): no search is trusted. The record stays uncertain and the member is asked to check back.
   - **After the indexing wait:** the server searches Jira for the conversation's unique marker.
     - Exactly one match: adopted, and the record becomes created.
     - More than one match: the earliest is adopted, and the extras are logged for staff to merge.
     - The search fails, times out or returns something unclear: inconclusive. The record stays uncertain and nothing is created.
     - A successful search with zero matches: also not proof. Jira's index may still be behind, or the ticket may have been moved. The record stays uncertain and nothing is created. The member can't re-confirm.
   - **After 24 hours still uncertain:** the record stays uncertain, and the member is told to contact the membership office, quoting the conversation reference. Searches still run when the member checks, so a late-appearing ticket is still adopted.
   - **Operator resolution:** the only way an uncertain record becomes available for a new ticket. An operator runs the documented reconciliation script.
     - To record a found ticket, the script verifies the ticket directly in Jira, checking that it exists and carries the marker. The record then becomes created.
     - To confirm that no ticket exists, the script must first gather independent, reliable evidence. An empty or failed search plus the operator's word is never enough. The evidence is an authoritative scan that reads every issue created in the attempt's time window directly by its key. The scan must be complete and find no match. Only then can the operator confirm, with an audit note. The record becomes failed, so the member can confirm again through the normal claim step.
     - Any gap or error leaves the record uncertain. See `docs/decisions.md` and `docs/api-contract.md` for the scan rules.
5. **The client is a backstop, not the guarantee.** The confirm button is disabled after the first click, but correctness doesn't depend on it.

**Configuration.** These are backend environment variables. The exact names are final in the API contract and README.

- The Jira site URL
- The API user's email
- The API token
- The service desk ID
- The request type ID

If any are missing, escalation reports "not configured", the startup log names the missing settings, and nothing else is affected. Credentials are never sent to the browser, logged in full, or committed.

**Setup documentation.** The README gets a "Jira setup" section covering: creating a free Jira Service Management test site, creating an API token, finding the service desk and request type IDs, making sure the request type needs only summary and description, filling in `server/.env` from `.env.example`, and checking the setup with a test escalation.

## 15. Error handling

| Situation | What the member sees | System behaviour |
|---|---|---|
| Wrong email or password | "Email or password is incorrect." | No hint about which field; the failure counts toward the rate limit |
| Too many failed logins | "Too many login attempts. Please wait 15 minutes and try again." | Further attempts refused for 15 minutes for that email and address |
| Session missing or expired | Redirected to login: "Your session has expired. Please log in again." | Request rejected as unauthenticated |
| Asks for another member's data | Not found | Same response as a missing item; nothing revealed |
| Empty or too-long message | Inline hint; not sent | Server rejects invalid input with a validation error |
| Question not understood | "I'm not able to answer that one." plus an escalation offer | Reply marked unresolved |
| Jira not configured | "Escalation isn't set up yet, so we couldn't create a ticket. Please contact the membership office directly." | Attempt recorded as not configured; missing settings logged at startup |
| Jira rejects the request | "We couldn't reach the support system. Please try again in a moment." plus retry | Recorded as failed with Jira's error; retry allowed |
| Jira times out or the result is uncertain | "We're confirming whether your ticket was created. Please check again in a couple of minutes. We won't create a duplicate." plus a "Check again" action | Recorded as uncertain; no automatic retry or creation |
| Check again during the indexing wait, or the search is empty or inconclusive | The same "still confirming" message | Stays uncertain; nothing created; no re-confirm offered |
| Operator confirms no ticket exists | On next open: "Your earlier request didn't reach the support system. Would you like to create the ticket now?" plus the confirmation dialog | Marked failed by the operator; a ticket is created only on explicit re-confirmation |
| Still uncertain after 24 hours | "We couldn't confirm your ticket. Please contact the membership office and quote reference MA-<conversation id>." | Stays uncertain; logged for staff |
| Escalation already in progress (concurrent click) | A working state, then the same ticket reference | No second Jira call |
| Conversation already escalated | The existing ticket reference | No Jira call |
| Network failure from the browser | "Connection problem. Please check your connection and try again." | No partial state is shown as success |
| Unexpected server error | "Something went wrong. Please try again." | Error logged on the server with no credentials or passwords |
