import React, { useMemo, useState } from 'react';
import { Radio, Sparkles } from 'lucide-react';
import { BallEvent } from '../types';

interface CommentaryFeedProps {
  balls: BallEvent[];
}

type FilterMode = 'all' | 'boundaries' | 'wickets' | 'ai';

function tagClass(tag: string): string {
  if (tag === 'W') return 'kb-ball kb-ball-wicket';
  if (tag === '6') return 'kb-ball kb-ball-six';
  if (tag === '4') return 'kb-ball kb-ball-four';
  if (tag === 'WD' || tag === 'NB' || tag === 'B' || tag === 'LB') return 'kb-ball kb-ball-extra';
  if (tag === '0') return 'kb-ball kb-ball-dot';
  return 'kb-ball kb-ball-run';
}

export const CommentaryFeed: React.FC<CommentaryFeedProps> = ({ balls }) => {
  const [filter, setFilter] = useState<FilterMode>('all');

  const orderedBalls = useMemo(() => {
    const rev = [...balls].reverse();
    if (filter === 'boundaries') return rev.filter((b) => b.runsBatter >= 4);
    if (filter === 'wickets') return rev.filter((b) => b.isWicket);
    if (filter === 'ai') return rev.filter((b) => b.commentarySource === 'gemini');
    return rev;
  }, [balls, filter]);

  return (
    <div className="kb-feed-panel">
      <div className="kb-panel-toolbar">
        <div className="kb-panel-title">
          <Radio size={15} className="kb-text-emerald" />
          <span>Ball-by-Ball Commentary</span>
        </div>
        <div className="kb-filter-chips">
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'boundaries', label: '4s & 6s' },
              { key: 'wickets', label: 'Wickets' },
              { key: 'ai', label: 'Gemini AI' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              className={`kb-chip ${filter === item.key ? 'active' : ''}`}
              onClick={() => setFilter(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {orderedBalls.length === 0 ? (
        <div className="kb-empty-state">
          {filter === 'all'
            ? 'Waiting for the next delivery from the live simulator...'
            : filter === 'ai'
            ? 'No Gemini-tagged balls yet. Add GEMINI_API_KEY in backend/.env to enable Gemini live commentary!'
            : 'No matching deliveries yet.'}
        </div>
      ) : (
        <ul className="kb-comm-list">
          {orderedBalls.map((ball, index) => (
            <li
              key={ball.id}
              className={`kb-comm-item ${ball.isWicket ? 'is-wicket' : ''} ${
                ball.runsBatter === 6 ? 'is-six' : ball.runsBatter === 4 ? 'is-four' : ''
              } ${index === 0 ? 'is-newest' : ''}`}
            >
              <div className="kb-comm-left">
                <span className="kb-comm-over">{ball.oversDisplay}</span>
                <span className={tagClass(ball.eventTag)}>{ball.eventTag}</span>
              </div>
              <div className="kb-comm-body">
                <div className="kb-comm-meta">
                  <span className="kb-comm-matchup">
                    {ball.bowler} to {ball.batter}
                  </span>
                  <span className="kb-comm-score">
                    {ball.scoreAfter}/{ball.wicketsAfter}
                  </span>
                  {ball.commentarySource === 'gemini' && (
                    <span className="kb-ai-mini-badge">
                      <Sparkles size={10} /> AI
                    </span>
                  )}
                </div>
                <p className="kb-comm-text">{ball.commentary}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
