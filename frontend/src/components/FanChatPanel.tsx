import React, { useEffect, useRef, useState } from 'react';
import { Send, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '../api';
import { ChatMessage, User } from '../types';

interface FanChatPanelProps {
  matchId: string;
  messages: ChatMessage[];
  user: User | null;
  onRequireAuth: () => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const FanChatPanel: React.FC<FanChatPanelProps> = ({
  matchId,
  messages,
  user,
  onRequireAuth,
}) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed || sending || cooldown > 0) return;

    setSending(true);
    setError(null);
    try {
      await api.sendChatMessage(matchId, trimmed);
      setText('');
      setCooldown(2);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.retryAfterSeconds) setCooldown(err.retryAfterSeconds);
      } else {
        setError('Could not send message. Please try again.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="kb-side-content kb-chat-layout">
      <div className="kb-disclaimer">
        <ShieldCheck size={14} />
        <span>AI-moderated chat • Rate limited for clean banter</span>
      </div>

      <div className="kb-chat-scroll">
        {messages.length === 0 ? (
          <div className="kb-empty-compact">
            No fan messages yet. Say hello and cheer your team!
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = user && msg.userId === user.id;
            return (
              <div key={msg.id} className={`kb-chat-bubble ${isMine ? 'is-mine' : ''}`}>
                <div className="kb-chat-meta">
                  <span className="kb-chat-author">{msg.username}</span>
                  <span className="kb-chat-time">{formatTime(msg.createdAt)}</span>
                </div>
                <p className="kb-chat-text">{msg.message}</p>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="kb-alert kb-alert-err kb-chat-err">
          <ShieldAlert size={14} />
          <span>{error}</span>
        </div>
      )}

      {user ? (
        <form className="kb-chat-form" onSubmit={handleSend}>
          <input
            type="text"
            className="kb-input"
            placeholder={cooldown > 0 ? `Cooldown ${cooldown}s...` : 'Cheer your team...'}
            value={text}
            maxLength={280}
            onChange={(e) => setText(e.target.value)}
            disabled={sending}
          />
          <button
            type="submit"
            className="kb-btn kb-btn-primary kb-btn-icon"
            disabled={sending || cooldown > 0 || !text.trim()}
            aria-label="Send chat message"
          >
            <Send size={15} />
          </button>
        </form>
      ) : (
        <div className="kb-chat-cta">
          <button type="button" className="kb-btn kb-btn-primary kb-btn-full" onClick={onRequireAuth}>
            Sign in to join fan chat
          </button>
        </div>
      )}
    </div>
  );
};
