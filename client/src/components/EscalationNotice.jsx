// The escalation outcome shown inside the chat (persists across reloads; derived from the server state).
export default function EscalationNotice({ view, checking, onCheckAgain, onRetry, onRecreate }) {
  const tone = view.kind === 'created' ? 'notice-success' : view.kind === 'confirming' ? 'notice-info' : 'notice-warning';
  return (
    <div className={`notice ${tone}`} role="status" data-testid="escalation-notice">
      <p>{view.text}</p>
      {view.kind === 'confirming' && (
        <button type="button" className="btn" onClick={onCheckAgain} disabled={checking}>Check again</button>
      )}
      {view.kind === 'retry' && (
        <button type="button" className="btn" onClick={onRetry}>Try again</button>
      )}
      {view.kind === 'recreate' && (
        <button type="button" className="btn btn-primary" onClick={onRecreate}>Escalate to support</button>
      )}
    </div>
  );
}
