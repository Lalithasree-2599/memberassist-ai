import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

// Shows a loading line while a stored token is checked, redirects to /login without a session.
export default function ProtectedRoute({ children }) {
  const { status } = useAuth();
  if (status === 'checking') return <p className="page-loading">Loading…</p>;
  if (status !== 'authenticated') return <Navigate to="/login" replace />;
  return children;
}
