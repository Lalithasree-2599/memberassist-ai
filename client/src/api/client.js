// The ONLY module that talks to the API. Every endpoint here exists in docs/api-contract.md.
// Each call resolves to { ok: true, status, data } or { ok: false, status, error, message, details }.
import { readSession, clearSession } from '../auth/sessionStore.js';

const BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/+$/, '');

export const CONNECTION_PROBLEM = 'Connection problem. Please check your connection and try again.';
const SOMETHING_WRONG = 'Something went wrong. Please try again.';

// AuthContext registers a handler so a 401 on a protected call ends the session.
let onUnauthorized = null;
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

async function request(method, path, { body, auth = true } = {}) {
  const token = auth ? readSession()?.access_token : null;
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(BASE_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { ok: false, status: 0, error: 'network_error', message: CONNECTION_PROBLEM };
  }

  let data = null;
  try {
    const text = await res.text();
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (res.ok) return { ok: true, status: res.status, data };

  const failure = {
    ok: false,
    status: res.status,
    error: data?.error || 'internal_error',
    message: data?.message || SOMETHING_WRONG,
    details: data?.details,
  };

  // Only end the session if the token that failed is still the current one.
  // (A slow request from a previous persona must not log out the next one.)
  if (auth && res.status === 401 && token && readSession()?.access_token === token) {
    clearSession();
    if (onUnauthorized) onUnauthorized(failure);
  }
  return failure;
}

const id = (value) => encodeURIComponent(value);

export const api = {
  login: (email, password) => request('POST', '/auth/login', { body: { email, password }, auth: false }),
  me: () => request('GET', '/auth/me'),
  membership: () => request('GET', '/me/membership'),

  listConversations: () => request('GET', '/conversations'),
  createConversation: () => request('POST', '/conversations', { body: {} }),
  getConversation: (cid) => request('GET', `/conversations/${id(cid)}`),
  sendMessage: (cid, text) => request('POST', `/conversations/${id(cid)}/messages`, { body: { body: text } }),
  declineOffer: (cid, messageId) =>
    request('POST', `/conversations/${id(cid)}/escalation-offer/decline`, { body: { message_id: messageId } }),

  escalationPreview: (cid) => request('GET', `/conversations/${id(cid)}/escalation/preview`),
  confirmEscalation: (cid, previewVersion) =>
    request('POST', `/conversations/${id(cid)}/escalation`, { body: { preview_version: previewVersion } }),
  escalationStatus: (cid) => request('GET', `/conversations/${id(cid)}/escalation`),
  reconcileEscalation: (cid) => request('POST', `/conversations/${id(cid)}/escalation/reconcile`, { body: {} }),
};
