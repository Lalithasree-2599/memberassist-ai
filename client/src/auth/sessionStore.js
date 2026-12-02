// The one place that reads and writes the stored session.
// Shape: { access_token, expires_at, user }
const KEY = 'memberassist.session';

export function readSession() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY));
    return parsed && parsed.access_token ? parsed : null;
  } catch {
    return null;
  }
}

export function writeSession(session) {
  localStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(KEY);
}
