import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

// Email + password login. There is deliberately no sign-up link (sign-up is out of scope).
export default function LoginPage() {
  const { status, login, notice } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [missing, setMissing] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'authenticated') return <Navigate to="/" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    const nowMissing = { email: !email.trim(), password: !password };
    setMissing(nowMissing);
    if (nowMissing.email || nowMissing.password) return;

    setSubmitting(true);
    setError('');
    const res = await login(email.trim(), password);
    setSubmitting(false);
    if (res.ok) navigate('/', { replace: true });
    else setError(res.message);
  }

  const message = error || notice;

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={handleSubmit} noValidate>
        <h1 className="brand">MemberAssist AI</h1>
        <p className="tagline">Answers about your membership, any time.</p>

        <label htmlFor="email">Email</label>
        <input
          id="email" name="email" type="email" autoComplete="username"
          value={email} onChange={(e) => setEmail(e.target.value)}
          data-testid="email-input" aria-invalid={missing.email || undefined}
        />
        {missing.email && <p className="field-error">Required</p>}

        <label htmlFor="password">Password</label>
        <input
          id="password" name="password" type="password" autoComplete="current-password"
          value={password} onChange={(e) => setPassword(e.target.value)}
          data-testid="password-input" aria-invalid={missing.password || undefined}
        />
        {missing.password && <p className="field-error">Required</p>}

        {message && <p className="form-error" role="alert">{message}</p>}

        <button type="submit" className="btn btn-primary" disabled={submitting} data-testid="login-button">
          Log in
        </button>
        <p className="hint">Demo accounts are listed in the README.</p>
      </form>
    </main>
  );
}
