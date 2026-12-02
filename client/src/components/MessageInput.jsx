import { useEffect, useRef, useState } from 'react';

const LIMIT = 1000;

// Enter sends, Shift+Enter adds a line. Send is disabled when empty, too long, or while waiting.
export default function MessageInput({ sending, onSend, focusTick }) {
  const [value, setValue] = useState('');
  const inputRef = useRef(null);
  const tooLong = value.length > LIMIT;
  const canSend = !sending && !tooLong && value.trim().length > 0;

  useEffect(() => {
    if (!sending) inputRef.current?.focus();
  }, [sending, focusTick]);

  async function submit() {
    if (!canSend) return;
    const text = value.trim();
    setValue('');
    const sent = await onSend(text);
    if (!sent) setValue((current) => current || text); // put the text back if it didn't go through
  }

  function onKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form className="composer" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <textarea
        ref={inputRef}
        name="body"
        aria-label="Message"
        placeholder="Ask about your membership…"
        rows={2}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        data-testid="message-input"
      />
      <div className="composer-side">
        {tooLong && <span className="char-limit" role="alert">1,000 character limit</span>}
        <button type="submit" className="btn btn-primary" disabled={!canSend} data-testid="send-button">Send</button>
      </div>
    </form>
  );
}
