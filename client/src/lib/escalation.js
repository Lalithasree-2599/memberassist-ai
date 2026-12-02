// Single source of escalation copy, and the mapping from a status object to what the member sees.
// A ticket key is only ever shown when state === "created" AND jira_issue_key is set.
import { api } from '../api/client.js';

export const COPY = {
  created: (key) => `Ticket ${key} has been created. The membership team will follow up by email.`,
  stillConfirming:
    "We're confirming whether your ticket was created. Please check again in a couple of minutes. We won't create a duplicate.",
  contactOffice: (marker) =>
    `We couldn't confirm your ticket. Please contact the membership office and quote reference ${marker}.`,
  changed: 'This conversation changed. Please review the details again.',
  notConfigured:
    "Escalation isn't set up yet, so we couldn't create a ticket. Please contact the membership office directly.",
  unreachable: "We couldn't reach the support system. Please try again in a moment.",
  operatorNotCreated:
    "Your earlier request didn't reach the support system. Would you like to create the ticket now?",
};

// Returns { kind, text } or null.
// kind: "created" | "confirming" | "contact_office" | "not_configured" | "retry" | "recreate"
export function describeEscalation(esc) {
  if (!esc) return null;
  if (esc.state === 'created') {
    return esc.jira_issue_key ? { kind: 'created', text: COPY.created(esc.jira_issue_key) } : null;
  }
  if (esc.state === 'uncertain' && esc.uncertain?.contact_office) {
    return { kind: 'contact_office', text: COPY.contactOffice(esc.conversation_marker) };
  }
  if (esc.state === 'uncertain' || esc.state === 'in_progress') {
    return { kind: 'confirming', text: COPY.stillConfirming };
  }
  if (esc.state === 'failed') {
    const code = esc.failure?.code;
    if (code === 'jira_not_configured') return { kind: 'not_configured', text: COPY.notConfigured };
    if (code === 'operator_confirmed_not_created') return { kind: 'recreate', text: COPY.operatorNotCreated };
    return { kind: 'retry', text: COPY.unreachable };
  }
  return null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const POLL_LIMIT_MS = 30000;

// While the escalation is in_progress, re-read GET .../escalation every poll_after_ms, for up to 30 s.
// isCurrent() lets the caller abandon the loop (dialog closed, page left).
// Resolves to { ok: true, escalation } (possibly still in_progress) or an API failure.
export async function pollEscalation(conversationId, escalation, isCurrent) {
  const deadline = Date.now() + POLL_LIMIT_MS;
  let current = escalation;
  while (current && current.state === 'in_progress' && Date.now() < deadline) {
    await sleep(current.poll_after_ms || 2000);
    if (!isCurrent()) return { ok: false, cancelled: true };
    const res = await api.escalationStatus(conversationId);
    if (!isCurrent()) return { ok: false, cancelled: true };
    if (!res.ok) return res;
    current = res.data.escalation;
  }
  return { ok: true, escalation: current };
}
