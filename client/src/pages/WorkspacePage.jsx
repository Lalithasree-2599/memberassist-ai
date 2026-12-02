import { useCallback, useEffect, useRef, useState } from 'react';
import { useMatch, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';
import ConversationList from '../components/ConversationList.jsx';
import ConversationView from '../components/ConversationView.jsx';
import MembershipSummary from '../components/MembershipSummary.jsx';

// Keyed by session, so switching personas throws away every piece of the previous member's state.
export default function WorkspacePage() {
  const { sessionId } = useAuth();
  return <Workspace key={sessionId} />;
}

function Workspace() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const conversationId = useMatch('/conversations/:id')?.params.id || null;
  const [conversations, setConversations] = useState(null);
  const [listError, setListError] = useState('');
  const [startError, setStartError] = useState('');
  const [creating, setCreating] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const alive = useRef(true);

  const refreshList = useCallback(async () => {
    const res = await api.listConversations();
    if (!alive.current) return;
    if (res.ok) { setConversations(res.data.conversations); setListError(''); }
    else setListError(res.message);
  }, []);

  useEffect(() => {
    alive.current = true;
    refreshList();
    return () => { alive.current = false; };
  }, [refreshList]);

  // "/" opens the newest conversation, or starts one if the member has none.
  useEffect(() => {
    if (conversationId) return;
    let active = true;
    (async () => {
      setStartError('');
      const list = await api.listConversations();
      if (!active) return;
      if (!list.ok) { setStartError(list.message); return; }
      setConversations(list.data.conversations);
      const newest = list.data.conversations[0];
      if (newest) { navigate(`/conversations/${newest.id}`, { replace: true }); return; }
      const created = await api.createConversation();
      if (!active) return;
      if (created.ok) navigate(`/conversations/${created.data.conversation.id}`, { replace: true });
      else setStartError(created.message);
    })();
    return () => { active = false; };
  }, [conversationId, navigate]);

  // POST /conversations returns the existing empty conversation (200) if there is one.
  async function startNew() {
    setCreating(true);
    const res = await api.createConversation();
    if (!alive.current) return;
    setCreating(false);
    if (!res.ok) { setListError(res.message); return; }
    const id = res.data.conversation.id;
    if (id !== conversationId) navigate(`/conversations/${id}`);
    setFocusTick((t) => t + 1);
  }

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="workspace">
      <header className="app-header">
        <span className="brand">MemberAssist AI</span>
        <div className="header-user">
          <span className="header-name" data-testid="member-name">{user?.name}</span>
          <button type="button" className="btn" onClick={handleLogout} data-testid="logout-button">Log out</button>
        </div>
      </header>
      <div className="workspace-body">
        <ConversationList
          conversations={conversations}
          activeId={conversationId}
          error={listError}
          creating={creating}
          onNew={startNew}
        />
        <main className="chat-pane">
          {conversationId ? (
            <ConversationView key={conversationId} conversationId={conversationId} focusTick={focusTick} onListChange={refreshList} />
          ) : startError ? (
            <p className="pane-message form-error" role="alert">{startError}</p>
          ) : (
            <p className="pane-message">Loading…</p>
          )}
        </main>
        <MembershipSummary />
      </div>
    </div>
  );
}
