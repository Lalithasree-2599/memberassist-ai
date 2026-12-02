import { Link } from 'react-router-dom';
import { formatTimestamp } from '../lib/format.js';

export default function ConversationList({ conversations, activeId, error, creating, onNew }) {
  return (
    <nav className="sidebar" aria-label="Conversations">
      <button type="button" className="btn btn-primary btn-block" onClick={onNew} disabled={creating} data-testid="new-conversation-button">
        New conversation
      </button>
      {error && <p className="form-error" role="alert">{error}</p>}
      {conversations === null && !error && <p className="muted">Loading…</p>}
      <ul className="conversation-list">
        {(conversations || []).map((c) => (
          <li key={c.id}>
            <Link
              to={`/conversations/${c.id}`}
              className={`conversation-item ${c.id === activeId ? 'active' : ''}`}
              aria-current={c.id === activeId ? 'page' : undefined}
            >
              <span className="conversation-date">{formatTimestamp(c.updated_at)}</span>
              <span className="conversation-title">{c.title}</span>
              <Badge escalation={c.escalation} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// "MS-142" only for a stored ticket key; "Confirming…" while unsettled; nothing otherwise.
function Badge({ escalation }) {
  if (!escalation) return null;
  if (escalation.state === 'created' && escalation.jira_issue_key) {
    return <span className="badge badge-ticket">{escalation.jira_issue_key}</span>;
  }
  if (escalation.state === 'in_progress' || escalation.state === 'uncertain') {
    return <span className="badge badge-pending">Confirming…</span>;
  }
  return null;
}
