import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { COPY, pollEscalation } from '../lib/escalation.js';
import { useEscalationDialog } from './useEscalationDialog.js';
import ChatThread from './ChatThread.jsx';
import MessageInput from './MessageInput.jsx';
import EscalationDialog from './EscalationDialog.jsx';

// One conversation. WorkspacePage mounts this with key={conversationId},
// so switching conversations always starts from a clean slate.
export default function ConversationView({ conversationId, focusTick, onListChange }) {
  const [status, setStatus] = useState('loading'); // loading | ready | not_found | error
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState(null); // { conversation, messages, escalation }
  const [pending, setPending] = useState(null); // text of the message being sent
  const [threadError, setThreadError] = useState('');
  const [decliningId, setDecliningId] = useState(null);
  const [checking, setChecking] = useState(false);
  const alive = useRef(true);

  const setEscalation = (esc) => setData((d) => (d ? { ...d, escalation: esc } : d));

  const load = useCallback(async (quiet) => {
    const res = await api.getConversation(conversationId);
    if (!alive.current) return null;
    if (res.ok) {
      setData(res.data);
      setStatus('ready');
      return res.data;
    }
    if (res.status === 404) setStatus('not_found');
    else if (quiet) setThreadError(res.message);
    else { setLoadError(res.message); setStatus('error'); }
    return null;
  }, [conversationId]);

  // The dialog reports every status change; refresh the thread (offer states) and the list badges.
  const handleEscalationChange = useCallback((esc) => {
    if (esc !== undefined) setEscalation(esc);
    load(true);
    onListChange();
  }, [load, onListChange]);

  const dialog = useEscalationDialog(conversationId, handleEscalationChange);

  // "Check again" (and opening an unsettled escalation): reconcile, then poll while in progress.
  const reconcile = useCallback(async (isCurrent) => {
    setChecking(true);
    setThreadError('');
    const res = await api.reconcileEscalation(conversationId);
    if (!isCurrent()) return;
    if (!res.ok) { setChecking(false); setThreadError(res.message); return; }
    let esc = res.data.escalation;
    setEscalation(esc);
    if (esc?.state === 'in_progress') {
      const polled = await pollEscalation(conversationId, esc, isCurrent);
      if (!isCurrent()) return;
      if (polled.ok) esc = polled.escalation;
      else if (!polled.cancelled) setThreadError(polled.message);
      setEscalation(esc);
    }
    setChecking(false);
    onListChange();
  }, [conversationId, onListChange]);

  useEffect(() => {
    alive.current = true;
    let active = true;
    const isCurrent = () => active && alive.current;
    (async () => {
      const loaded = await load(false);
      if (!loaded || !active) return;
      const esc = loaded.escalation;
      if (esc && (esc.state === 'uncertain' || esc.state === 'in_progress')) reconcile(isCurrent);
      // Build-time resolution #6: an operator confirmed no ticket exists, so offer a fresh preview.
      if (esc?.state === 'failed' && esc.failure?.code === 'operator_confirmed_not_created') {
        dialog.open(COPY.operatorNotCreated);
      }
    })();
    return () => { active = false; alive.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  async function send(text) {
    setPending(text);
    setThreadError('');
    const res = await api.sendMessage(conversationId, text);
    if (!alive.current) return false;
    setPending(null);
    if (!res.ok) {
      if (res.status === 404) setStatus('not_found');
      else setThreadError(res.message);
      return false;
    }
    const { member_message, assistant_message } = res.data;
    setData((d) => ({
      ...d,
      // The server expires every earlier open offer when a new message arrives.
      messages: [...d.messages.map(expireOpenOffer), member_message, assistant_message],
    }));
    onListChange();
    return true;
  }

  async function decline(messageId) {
    setDecliningId(messageId);
    setThreadError('');
    const res = await api.declineOffer(conversationId, messageId);
    if (!alive.current) return;
    setDecliningId(null);
    if (!res.ok) {
      if (res.error === 'offer_not_open') load(true);
      else setThreadError(res.message);
      return;
    }
    const ack = res.data.acknowledgement_message;
    setData((d) => {
      const messages = d.messages.map((m) =>
        m.id === messageId && m.escalation_offer ? { ...m, escalation_offer: { ...m.escalation_offer, state: 'declined' } } : m
      );
      if (ack && !messages.some((m) => m.id === ack.id)) messages.push(ack);
      return { ...d, messages };
    });
  }

  if (status === 'loading') return <p className="pane-message">Loading conversation…</p>;
  if (status === 'not_found') {
    return (
      <div className="pane-message">
        <h2>Conversation not found</h2>
      </div>
    );
  }
  if (status === 'error') return <p className="pane-message form-error" role="alert">{loadError}</p>;

  const dialogOpen = dialog.state.phase !== 'closed';

  return (
    <>
      <ChatThread
        messages={data.messages}
        pending={pending}
        escalation={data.escalation}
        hideNotice={dialogOpen}
        decliningId={decliningId}
        checking={checking}
        onEscalate={() => dialog.open()}
        onRecreate={() => dialog.open(COPY.operatorNotCreated)}
        onDecline={decline}
        onCheckAgain={() => reconcile(() => alive.current)}
        onSuggested={send}
      />
      {threadError && <p className="thread-error" role="alert">{threadError}</p>}
      <MessageInput sending={pending !== null} onSend={send} focusTick={focusTick} />
      <EscalationDialog dialog={dialog} />
    </>
  );
}

function expireOpenOffer(message) {
  if (message.escalation_offer?.state !== 'open') return message;
  return { ...message, escalation_offer: { ...message.escalation_offer, state: 'expired' } };
}
