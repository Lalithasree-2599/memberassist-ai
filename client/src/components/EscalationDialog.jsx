import { useEffect, useRef } from 'react';
import { describeEscalation, COPY } from '../lib/escalation.js';
import EscalationPreview from './EscalationPreview.jsx';

// Presents whichever phase the state machine (useEscalationDialog) is in.
export default function EscalationDialog({ dialog }) {
  const { state, confirm, retry, checkAgain, close } = dialog;
  const boxRef = useRef(null);
  const busy = state.phase === 'submitting' || state.phase === 'polling';

  useEffect(() => {
    if (state.phase !== 'closed') boxRef.current?.focus();
  }, [state.phase]);

  if (state.phase === 'closed') return null;

  function onKeyDown(event) {
    if (event.key === 'Escape' && !busy) close();
  }

  return (
    <div className="dialog-backdrop">
      <div
        className="dialog" role="dialog" aria-modal="true" aria-labelledby="escalation-title"
        tabIndex={-1} ref={boxRef} onKeyDown={onKeyDown}
      >
        <h2 id="escalation-title">Send this to the support team?</h2>
        <DialogBody state={state} />
        <div className="dialog-actions">
          <DialogButtons state={state} onConfirm={confirm} onRetry={retry} onCheckAgain={checkAgain} onClose={close} />
        </div>
      </div>
    </div>
  );
}

function DialogBody({ state }) {
  switch (state.phase) {
    case 'loading':
      return (
        <>
          {state.notice && <p className="dialog-notice" role="alert">{state.notice}</p>}
          <p className="muted">Loading the details…</p>
        </>
      );
    case 'reviewing':
    case 'submitting':
      return (
        <>
          {state.notice && <p className="dialog-notice" role="alert">{state.notice}</p>}
          <EscalationPreview preview={state.preview} />
        </>
      );
    case 'polling':
      return state.preview ? <EscalationPreview preview={state.preview} /> : <p className="muted">Checking your ticket…</p>;
    case 'confirming': {
      const view = describeEscalation(state.escalation);
      return (
        <>
          <p className="dialog-message" role="status">{view?.text || COPY.stillConfirming}</p>
          {state.error && <p className="form-error" role="alert">{state.error}</p>}
        </>
      );
    }
    case 'failed':
    case 'error':
      return <p className="dialog-message dialog-message-error" role="alert">{state.message}</p>;
    default:
      return null;
  }
}

function DialogButtons({ state, onConfirm, onRetry, onCheckAgain, onClose }) {
  switch (state.phase) {
    case 'loading':
      return <button type="button" className="btn" onClick={onClose}>Cancel</button>;
    case 'reviewing':
      return (
        <>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={onConfirm} data-testid="create-ticket-button">
            Create ticket
          </button>
        </>
      );
    case 'submitting':
    case 'polling':
      return (
        <button type="button" className="btn btn-primary" disabled data-testid="create-ticket-button">
          Creating ticket…
        </button>
      );
    case 'confirming': {
      const contactOffice = state.escalation?.uncertain?.contact_office;
      return (
        <>
          <button type="button" className="btn" onClick={onClose}>Close</button>
          {!contactOffice && (
            <button type="button" className="btn btn-primary" onClick={onCheckAgain} disabled={state.checking}>
              Check again
            </button>
          )}
        </>
      );
    }
    case 'failed':
      return (
        <>
          <button type="button" className="btn" onClick={onClose}>Close</button>
          {state.canRetry && (
            <button type="button" className="btn btn-primary" onClick={onRetry}>Try again</button>
          )}
        </>
      );
    default:
      return <button type="button" className="btn" onClick={onClose}>Close</button>;
  }
}
