import { useEffect, useRef } from 'react';
import SuggestedQuestions from './SuggestedQuestions.jsx';
import EscalationNotice from './EscalationNotice.jsx';
import { describeEscalation } from '../lib/escalation.js';

export default function ChatThread({
  messages, pending, escalation, hideNotice, decliningId, checking,
  onEscalate, onRecreate, onDecline, onCheckAgain, onSuggested,
}) {
  const endRef = useRef(null);
  const view = hideNotice ? null : describeEscalation(escalation);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages.length, pending, view?.text]);

  if (messages.length === 0 && pending === null) {
    return (
      <section className="thread thread-empty" aria-label="Conversation">
        <p className="empty-prompt">Ask me about your membership.</p>
        <SuggestedQuestions onPick={onSuggested} />
      </section>
    );
  }

  // The ticket message sits where the ticket was created; other notices sit at the bottom.
  const createdAt = view?.kind === 'created' ? escalation.updated_at : null;
  const ticketIndex = createdAt ? lastIndexAtOrBefore(messages, createdAt) : -1;
  const notice = view && (
    <EscalationNotice view={view} checking={checking} onCheckAgain={onCheckAgain} onRetry={onEscalate} onRecreate={onRecreate} />
  );

  return (
    <section className="thread" aria-label="Conversation">
      {messages.map((m, i) => (
        <div key={m.id}>
          <Bubble message={m} />
          {m.role === 'assistant' && m.escalation_offer?.state === 'open' && (
            <div className="offer-actions" role="group" aria-label="Escalation offer">
              <button type="button" className="btn btn-primary" onClick={onEscalate} disabled={pending !== null}>
                Escalate to support
              </button>
              <button type="button" className="btn" onClick={() => onDecline(m.id)} disabled={decliningId === m.id}>
                No thanks
              </button>
            </div>
          )}
          {view?.kind === 'created' && i === ticketIndex && notice}
        </div>
      ))}
      {pending !== null && (
        <>
          <Bubble message={{ role: 'member', body: pending }} />
          <p className="typing" role="status">MemberAssist is typing…</p>
        </>
      )}
      {view && (view.kind !== 'created' || ticketIndex === -1) && notice}
      <div ref={endRef} />
    </section>
  );
}

function Bubble({ message }) {
  const mine = message.role === 'member';
  return (
    <div className={`bubble-row ${mine ? 'bubble-row-member' : ''}`}>
      <div className={`bubble ${mine ? 'bubble-member' : 'bubble-assistant'}`}>
        <span className="sr-only">{mine ? 'You said:' : 'MemberAssist said:'}</span>
        {message.body}
      </div>
    </div>
  );
}

function lastIndexAtOrBefore(messages, iso) {
  const limit = Date.parse(iso);
  let index = -1;
  messages.forEach((m, i) => {
    if (Date.parse(m.created_at) <= limit) index = i;
  });
  return index === messages.length - 1 ? -1 : index; // -1 means "render at the bottom"
}
