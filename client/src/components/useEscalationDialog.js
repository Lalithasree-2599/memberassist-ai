// The escalation dialog as an explicit state machine (docs/decisions.md, "React frontend architecture").
//
//   closed -> loading -> reviewing -> submitting -> polling (in_progress, up to 30 s)
//          -> closed (created: ticket shown in chat) | confirming (uncertain / still in progress)
//          | failed (not configured, or couldn't reach + Try again) | reviewing + "changed" notice
//          | error (anything unexpected)
//
// Each phase has exactly one message and one set of buttons (see EscalationDialog.jsx).
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { api } from '../api/client.js';
import { COPY, describeEscalation, pollEscalation } from '../lib/escalation.js';

const CLOSED = { phase: 'closed' };

function reducer(state, action) {
  switch (action.type) {
    case 'load':
      return { phase: 'loading', notice: action.notice || '' };
    case 'review':
      return { phase: 'reviewing', preview: action.preview, notice: action.notice || '' };
    case 'submit':
      return { phase: 'submitting', preview: action.preview };
    case 'poll':
      return { phase: 'polling', preview: state.preview || null };
    case 'confirming':
      return { phase: 'confirming', escalation: action.escalation, checking: false, error: action.error || '' };
    case 'checking':
      return { ...state, checking: true, error: '' };
    case 'failed':
      return { phase: 'failed', message: action.message, canRetry: action.canRetry, preview: action.preview || null };
    case 'error':
      return { phase: 'error', message: action.message };
    case 'close':
      return CLOSED;
    default:
      return state;
  }
}

// onChange(escalation?) tells the conversation view that the server state may have moved.
export function useEscalationDialog(conversationId, onChange) {
  const [state, dispatch] = useReducer(reducer, CLOSED);
  const runRef = useRef(0); // every new flow bumps this; results from older flows are ignored
  const submittingRef = useRef(false); // blocks a double click before React re-renders
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => () => { runRef.current += 1; }, []);

  const begin = () => (runRef.current += 1);
  const current = (run) => () => runRef.current === run;

  // Render any escalation status object (from confirm, polling, reconcile or a preview 409).
  async function applyStatus(run, esc, preview) {
    onChangeRef.current(esc);
    if (!esc) return dispatch({ type: 'close' });

    if (esc.state === 'in_progress') {
      dispatch({ type: 'poll' });
      const res = await pollEscalation(conversationId, esc, current(run));
      if (res.cancelled) return;
      if (!res.ok) return dispatch({ type: 'error', message: res.message });
      if (res.escalation?.state === 'in_progress') {
        onChangeRef.current(res.escalation);
        return dispatch({ type: 'confirming', escalation: res.escalation });
      }
      return applyStatus(run, res.escalation, preview);
    }

    const view = describeEscalation(esc);
    switch (view?.kind) {
      case 'created':
        return dispatch({ type: 'close' });
      case 'confirming':
      case 'contact_office':
        return dispatch({ type: 'confirming', escalation: esc });
      case 'not_configured':
        return dispatch({ type: 'failed', message: COPY.notConfigured, canRetry: false });
      case 'retry':
        return dispatch({ type: 'failed', message: COPY.unreachable, canRetry: true, preview });
      case 'recreate':
        return loadPreview(run, COPY.operatorNotCreated);
      default:
        // e.g. "created" without a key: never show a ticket, keep the still-confirming message.
        return dispatch({ type: 'confirming', escalation: esc });
    }
  }

  // GET the preview. If reviewedVersion is given (Try again) and nothing changed, confirm straight away.
  async function loadPreview(run, notice, reviewedVersion) {
    dispatch({ type: 'load', notice });
    const res = await api.escalationPreview(conversationId);
    if (!current(run)()) return;
    if (res.ok) {
      if (reviewedVersion && res.data.preview_version === reviewedVersion) return submit(run, res.data);
      return dispatch({ type: 'review', preview: res.data, notice: reviewedVersion ? COPY.changed : notice });
    }
    if (res.status === 409 && res.details?.escalation) return applyStatus(run, res.details.escalation);
    if (res.error === 'escalation_not_offered') onChangeRef.current(undefined);
    dispatch({ type: 'error', message: res.message });
  }

  async function submit(run, preview) {
    dispatch({ type: 'submit', preview });
    const res = await api.confirmEscalation(conversationId, preview.preview_version);
    if (!current(run)()) return;
    if (res.ok) return applyStatus(run, res.data.escalation, preview);

    if (res.error === 'preview_outdated' && res.details?.preview) {
      return dispatch({ type: 'review', preview: res.details.preview, notice: COPY.changed });
    }
    if (res.error === 'escalation_not_configured') {
      onChangeRef.current(res.details?.escalation);
      return dispatch({ type: 'failed', message: res.message, canRetry: false });
    }
    if (res.error === 'jira_unavailable') {
      onChangeRef.current(res.details?.escalation);
      return dispatch({ type: 'failed', message: res.message, canRetry: true, preview });
    }
    onChangeRef.current(undefined);
    dispatch({ type: 'error', message: res.message });
  }

  const open = useCallback((notice = '') => {
    loadPreview(begin(), notice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  async function confirm() {
    if (state.phase !== 'reviewing' || submittingRef.current) return;
    submittingRef.current = true;
    try {
      await submit(begin(), state.preview);
    } finally {
      submittingRef.current = false;
    }
  }

  function retry() {
    loadPreview(begin(), '', state.preview?.preview_version);
  }

  async function checkAgain() {
    if (state.phase !== 'confirming' || state.checking) return;
    const run = begin();
    dispatch({ type: 'checking' });
    const res = await api.reconcileEscalation(conversationId);
    if (!current(run)()) return;
    if (res.ok) return applyStatus(run, res.data.escalation);
    dispatch({ type: 'confirming', escalation: state.escalation, error: res.message });
  }

  function close() {
    begin();
    dispatch({ type: 'close' });
    onChangeRef.current(undefined);
  }

  return { state, open, confirm, retry, checkAgain, close };
}
