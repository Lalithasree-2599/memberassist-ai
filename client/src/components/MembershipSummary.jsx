import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { formatDate, formatMoney } from '../lib/format.js';

export default function MembershipSummary() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.membership().then((res) => {
      if (!active) return;
      if (res.ok) setProfile(res.data);
      else setError(res.message);
    });
    return () => { active = false; };
  }, []);

  return (
    <aside className="summary" aria-labelledby="summary-title">
      <h2 id="summary-title">Your membership</h2>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!profile && !error && <p className="muted">Loading…</p>}
      {profile && (
        <dl className="summary-fields">
          <Row label="Name">{profile.name}</Row>
          <Row label="Member number">{profile.member_number}</Row>
          <Row label="Category">{profile.category?.name}</Row>
          <Row label="Status">
            <span className={`badge status-${profile.status?.code}`} data-testid="status-badge">{profile.status?.label}</span>
          </Row>
          <Row label="Expiration date">{formatDate(profile.expiration_date)}</Row>
          <Row label="Payment plan">{profile.payment_plan?.label}</Row>
          <Row label="Balance"><Balance balance={profile.balance} /></Row>
        </dl>
      )}
    </aside>
  );
}

function Row({ label, children }) {
  return (
    <div className="summary-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Balance({ balance }) {
  const amount = formatMoney(balance?.due_cents);
  if (balance?.overdue) return <span className="warning-text">{amount} overdue</span>;
  return <span>{amount}</span>;
}
