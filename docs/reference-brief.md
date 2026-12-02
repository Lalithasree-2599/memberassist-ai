# Reference brief — Intercom

**Company URL:** https://www.intercom.com/
**Repo URL:** not provided
**Language(s):** n/a

---

## What it does

Intercom is a customer service platform with two products that share one customer record, one knowledge base and one inbox. The first is a helpdesk that human support agents work from. The second is Fin, an AI agent that answers customer questions on its own across chat, email, phone, Slack and other channels. Businesses use it so that most routine questions (how-to, billing, account status) are answered instantly from their own knowledge and customer data. Questions that need a person are handed to a human agent with the full conversation attached, so the customer doesn't have to repeat themselves. Intercom mainly targets software, technology and financial-services companies.

## Core user flow

This is the support journey that MemberAssist AI rebuilds in simplified form.

1. **The customer opens the Messenger.** This is a chat widget in the company's website or app. The customer is usually already identified, so their account data is available to the conversation.
2. **The customer asks a question in plain language.** For example: "Why was I charged twice?" or "How do I reset my password?"
3. **Fin answers from knowledge and customer data.** Fin searches the Knowledge Hub (help center articles, internal content, past conversations). It can also look up the customer's own data or take actions through API connectors ("data connectors" or MCP). The reply is grounded in that content.
4. **The customer confirms the issue is resolved, or asks for more help.** Intercom counts a "resolution" when the customer confirms the answer worked or leaves without asking for more. Billing for Fin is based on resolutions.
5. **Escalation to a human when Fin can't resolve it.** Escalation is triggered by configured Escalation Rules (based on data attributes), Escalation Guidance (natural-language instructions), or a customer request. Fin sends a short handoff message, writes a summary of the conversation as an internal note, and routes the conversation to the right team inbox. Intercom also exposes an API endpoint and webhooks for escalation.
6. **A human agent resolves it, often as a ticket.** The agent picks it up in the shared inbox with full context and Copilot assistance. Complex issues become tickets with a tracked status, and the customer sees status updates in the Messenger or by email. Tickets can also be linked to tools like Jira.

## How it works (high level)

- **One shared customer record and conversation history.** Fin, human agents and Copilot all read and write the same customer profile and thread. This is why handoff carries context instead of starting over.
- **A Knowledge Hub is the single content source.** Help center articles, internal docs, snippets and synced external sources all live there. The same content powers Fin's answers, Copilot's suggestions for agents, and the public self-serve help center.
- **AI on top, with retrieval and actions.** Fin is an LLM-based agent. It retrieves relevant knowledge, follows configured "procedures" and policies, and calls external systems through data connectors or MCP to fetch customer data or take actions such as checking an order or issuing a refund with approval.
- **Configuration-driven routing and automation.** No-code Workflows, Escalation Rules and Guidance decide when Fin answers, when it hands off, and which team gets the conversation. A large integrations marketplace (450+ apps, including Jira, Salesforce, Stripe, Slack and HubSpot) and a public REST API plus webhooks connect it to everything else.

## Feature inventory

| Feature | What it does |
|---------|--------------|
| Messenger (chat widget) | Customer-facing chat embedded in a website or mobile app, with spaces for help content, news, tickets and tasks. Configured without code. |
| Fin AI Agent | An LLM agent that answers customer questions autonomously from knowledge and customer data. Intercom claims an average resolution rate of about 76%. |
| Fin Voice | Extends Fin to phone calls. |
| Omnichannel deployment | Fin and the inbox cover chat, email, phone, WhatsApp, SMS, Slack, Instagram and Facebook. |
| Knowledge Hub | A central library of help articles, internal content and synced sources that powers Fin, Copilot and the help center. |
| Help Center | A public self-serve knowledge base of articles. |
| Fin training: procedures and policies | Teaches Fin multi-step business processes and policies beyond plain articles. |
| Simulations | AI-driven test conversations to check Fin's behaviour before go-live. |
| Data connectors / MCP actions | Fin pulls live customer data and takes actions in external systems through APIs or MCP. |
| Customer identification and attributes | Logged-in users are identified, and their attributes (plan, status and so on) are available to Fin, rules and agents. |
| Escalation Rules | Rule-based handoff to a human, triggered by data attributes or conditions. |
| Escalation Guidance | Natural-language instructions describing when Fin should hand off. |
| Handoff summary | On escalation, Fin writes a conversation summary as an internal note for the human agent. |
| Human-in-the-loop approvals | Fin asks a teammate for approval or missing information (e.g. a refund), then finishes the conversation itself. |
| Escalation API and webhooks | Escalate a Fin conversation programmatically, and receive escalated or complete status events. |
| Shared omnichannel inbox | The workspace where human agents handle all channels in one view, with full customer history. |
| Copilot | An AI assistant for human agents that drafts replies, surfaces knowledge and handles admin. A paid add-on. |
| Ticketing | Converts conversations into tickets with forms and statuses, plus back-office tickets and "tracker" tickets for widespread issues. |
| Customer-facing ticket status | Customers see ticket progress in the Messenger and by email. |
| Workflows | No-code automation to route, assign, snooze, tag and close conversations. |
| Assignment and routing | Sends conversations to the right team or teammate (round-robin, balanced, by team). |
| Auto-translation | Translates conversations in the inbox across languages. |
| Outbound messaging | Proactive onboarding, education and notification messages, product tours and checklists. |
| Reporting and analytics | Dashboards across Fin, Copilot, the help center and the team. |
| AI Suggestions and Insights | Recommends content gaps, missing data integrations and retraining for Fin. |
| Quality insights (Pro add-on) | Always-on conversation quality and topic analysis. |
| Integrations marketplace | 450+ apps, including Jira, Linear, Salesforce, HubSpot, Stripe, Shopify, Slack and Segment. |
| Jira integration | Links conversations and tickets to Jira issues for engineering or service teams. |
| Fin on third-party helpdesks | Fin can run on top of Zendesk, Salesforce or Freshdesk instead of the Intercom inbox. |
| REST API and SDKs | Programmatic access to contacts, conversations, tickets and Fin. |
| Seat-based plans plus per-outcome AI pricing | Essential, Advanced and Expert plans per seat, plus about $0.99 per Fin resolution. |

## Data model (if repo provided)

No repo was provided. From the product surface alone, the core entities appear to be contacts (customers with attributes), conversations (messages from the customer, Fin and teammates, plus internal notes), tickets (type, status, linked conversation), knowledge content (articles and sources), teammates and teams, and escalation rules and workflows. This is inferred, not taken from code.

## Key files and folders (if repo provided)

Not applicable. Intercom is closed-source and no repo was provided.

## Who it's for

The person setting it up is a support operations lead or customer-experience manager who configures the knowledge base, Fin's behaviour, escalation rules and integrations. The end user is the business's customer, who gets help in a chat window, plus the human support agents who take over escalated conversations.

## Things worth flagging

- **AI is the centre of the product.** Fin is an LLM agent with retrieval, procedures and API actions. MemberAssist AI deliberately replaces this with rule-based intent matching (scope excludes LLM integration). The pattern to keep is the order of steps (answer from knowledge plus the member's own record, then confirm or escalate), not the AI itself. Building the lookups as small backend services keeps the door open to exposing them as agent tools later, which mirrors Fin's "data connectors / MCP" model.
- **Escalation is a first-class, configurable event, not a fallback.** Intercom treats handoff as a deliberate step with a summary, a routing target and status events. MemberAssist AI's version is narrower: the member explicitly confirms escalation, the backend creates one Jira Service Management request, and the app shows the returned reference. The summary-on-handoff idea is worth copying, since it is cheap and makes tickets useful.
- **Duplicate escalation is a real risk in our version.** Intercom's handoff stays inside one system, but ours crosses a network boundary into Jira. That brings double submissions, concurrent requests for the same conversation, and timeouts where we don't know whether Jira created the ticket. The decisions document must cover all three, not just disabling the button. Possible approaches: an escalation record with a pending state created inside a transaction under a unique constraint before calling Jira, a stable idempotency marker (e.g. the conversation ID) written into the Jira request so it can be looked up on retry, and reconciling uncertain outcomes by searching Jira before creating a new request.
- **Intercom resolves only against its own knowledge and data.** Its quality depends on the Knowledge Hub being current. For MemberAssist AI, the equivalent is seeded FAQs, policies and benefits plus the member's record. Realistic, varied seed data directly decides how convincing the demo is.
- **Most of Intercom's surface is out of scope.** The staff inbox, Copilot, workflows, omnichannel, voice, outbound, analytics and the marketplace are all excluded or irrelevant for the MVP. Jira Service Management takes the place of Intercom's human-agent side.

## Intercom versus MemberAssist AI

This section separates what Intercom already does from what the MemberAssist AI MVP builds, per the approved `docs/scope.md`.

| Area | Intercom (existing capability) | MemberAssist AI MVP (what we build) |
|------|-------------------------------|-------------------------------------|
| Domain | General customer service for software, tech and fintech companies | Membership support for professional associations: status, expiration, renewal eligibility, dues and benefits |
| Conversational interface | Messenger widget across web, app and many channels | A single web chat screen for a logged-in member |
| Identity | Identified contacts from the host product | Seeded demo member accounts, login only (no sign-up), bcrypt-hashed passwords, self-issued JWT |
| Answer engine | Fin LLM agent with retrieval, procedures and actions | Rule-based intent matching over the member's record plus seeded FAQs, policies and benefits. No LLM. |
| Knowledge source | Knowledge Hub, help center, synced content, past conversations | A local SQLite table of FAQs, policies and benefits |
| Customer data | Contact attributes plus live data connectors and MCP | 50 synthetic member records in SQLite, each member scoped to their own record by server-side authorization |
| Extensibility | Data connectors, MCP, API actions | Reusable backend services (member lookup, renewal eligibility, dues, FAQ search, ticket creation) designed to become agent tools later |
| Escalation trigger | Rules, guidance, customer request, approval requests | An unresolved or low-confidence question leads to an offer, and the member explicitly confirms |
| Human-side destination | Intercom's own inbox and ticketing | A real Jira Service Management request in a separate test environment, through its REST API |
| Handoff context | AI-written summary as an internal note | The question plus a short rule-generated conversation summary in the Jira request |
| Ticket visibility | Live status in the Messenger and email | The returned Jira ticket reference, shown in chat and stored locally with the conversation. No live status sync. |
| Duplicate protection | Handled inside one platform | At most one ticket per conversation, robust to double clicks, concurrent requests and uncertain Jira outcomes |
| Conversation history | Full shared history across Fin and teammates | Conversation history stored locally per member |
| Staff tooling | Inbox, Copilot, workflows, routing, analytics | None (staff dashboard and advanced analytics are excluded) |
| Channels | Chat, email, phone, voice, WhatsApp, SMS, social | Web chat only (voice and telephony are excluded) |
| Payments | Stripe and other integrations | None (payment processing is excluded) |
| Long-term direction | Fully agentic customer experience (Fin 4) | Evolve into an agentic AI membership support platform with chat and voice. Not in this build. |

Sources: [intercom.com](https://www.intercom.com/), [Helpdesk](https://intercom.com/helpdesk), [Inbox](https://www.intercom.com/suite/helpdesk/inbox), [Pricing](https://intercom.com/pricing), [Fin escalation guidance and rules](https://www.intercom.com/help/en/articles/12396892-manage-fin-ai-agent-s-escalation-guidance-and-rules), [Optimizing Fin for escalation](https://www.intercom.com/help/en/articles/12041506-optimizing-fin-ai-agent-for-customer-escalation-and-interaction), [Escalate Fin conversation API](https://developers.intercom.com/docs/references/preview/rest-api/api.intercom.io/fin-agent/escalatefinconversation), [Deploy Fin over chat](https://www.intercom.com/help/en/articles/8286630-deploy-fin-ai-agent-over-chat). Resolution rates and pricing figures are Intercom's own claims and vary between pages.
