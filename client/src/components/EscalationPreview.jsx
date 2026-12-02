import { formatTimestamp } from '../lib/format.js';

// Every value that will be sent to Jira, exactly as the server built it.
const MEMBER_FIELDS = [
  ['name', 'Name'],
  ['member_number', 'Member number'],
  ['email', 'Email'],
  ['category', 'Category'],
  ['status', 'Status'],
  ['expiration_date', 'Expiration date'],
  ['payment_plan', 'Payment plan'],
  ['balance_due', 'Outstanding balance'],
];

export default function EscalationPreview({ preview }) {
  return (
    <div className="preview">
      <dl className="preview-fields">
        {MEMBER_FIELDS.map(([key, label]) => (
          <div key={key} className="preview-row">
            <dt>{label}</dt>
            <dd>{preview.member?.[key] ?? ''}</dd>
          </div>
        ))}
        <div className="preview-row">
          <dt>Question</dt>
          <dd>{preview.question}</dd>
        </div>
        <div className="preview-row">
          <dt>Reason</dt>
          <dd>{preview.reason?.label}</dd>
        </div>
      </dl>

      <h3 className="preview-subtitle">Messages included</h3>
      <div className="preview-messages" tabIndex={0} aria-label="Messages included">
        {preview.messages.map((m) => (
          <div key={m.id} className="preview-message">
            <span className="preview-message-meta">
              {m.role === 'member' ? 'You' : 'MemberAssist'} · {formatTimestamp(m.created_at)}
            </span>
            <p>{m.body}</p>
          </div>
        ))}
      </div>

      <p className="disclosure">{preview.disclosure}</p>
    </div>
  );
}
