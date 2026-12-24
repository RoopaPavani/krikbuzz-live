import React, { useState } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';
import { api, ApiError } from '../api';
import { AskAIResponse } from '../types';

interface AskMatchAIProps {
  matchId: string;
}

const SUGGESTED_QUESTIONS = [
  'What is the current score and run rate?',
  'Who are the batters at the crease?',
  'How many fours and sixes have been hit?',
  'Summarize the last over and bowling stats',
  'What is the target and required run rate?',
];

export const AskMatchAI: React.FC<AskMatchAIProps> = ({ matchId }) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AskAIResponse[]>([]);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.askMatchAI(matchId, trimmed);
      setHistory((prev) => [res, ...prev].slice(0, 8));
      setQuestion('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to ask Match AI right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="kb-feed-panel">
      <div className="kb-panel-toolbar">
        <div className="kb-panel-title">
          <Sparkles size={15} className="kb-text-cyan" />
          <span>Ask the Match AI</span>
        </div>
        <span className="kb-grounding-note">Strictly grounded in live match data</span>
      </div>

      <div className="kb-ask-body">
        <div className="kb-quick-prompts">
          {SUGGESTED_QUESTIONS.map((item) => (
            <button
              key={item}
              type="button"
              className="kb-prompt-chip"
              disabled={loading}
              onClick={() => void ask(item)}
            >
              {item}
            </button>
          ))}
        </div>

        <form
          className="kb-ask-form"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
        >
          <input
            type="text"
            className="kb-input"
            placeholder="Ask about score, batters, bowlers, run rate, wickets, last over..."
            value={question}
            maxLength={300}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={loading}
          />
          <button
            type="submit"
            className="kb-btn kb-btn-primary"
            disabled={loading || question.trim().length < 2}
          >
            <Send size={14} />
            <span>{loading ? 'Thinking...' : 'Ask'}</span>
          </button>
        </form>

        {error && <div className="kb-alert kb-alert-err">{error}</div>}

        {history.length === 0 ? (
          <div className="kb-empty-state">
            <Bot size={28} className="kb-text-cyan" />
            <p>
              Ask anything about the ongoing match. Answers come strictly from the live scorecard
              and ball-by-ball database — never invented trivia.
            </p>
          </div>
        ) : (
          <div className="kb-ask-history">
            {history.map((item) => (
              <article key={`${item.answeredAt}-${item.groundedAtSeq}`} className="kb-qa-card">
                <div className="kb-qa-q">Q: {item.question}</div>
                <p className="kb-qa-a">{item.answer}</p>
                <div className="kb-qa-meta">
                  <span>Grounded at {item.groundedAtScore} (Ball #{item.groundedAtSeq})</span>
                  <span className="kb-ai-mini-badge">
                    {item.source === 'gemini' ? 'Gemini AI' : 'Match Data Engine'}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
