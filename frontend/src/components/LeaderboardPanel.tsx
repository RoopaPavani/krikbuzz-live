import React from 'react';
import { Award, Trophy } from 'lucide-react';
import { LeaderboardEntry, User } from '../types';

interface LeaderboardPanelProps {
  leaderboard: LeaderboardEntry[];
  currentUser: User | null;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({ leaderboard, currentUser }) => {
  return (
    <div className="kb-side-content">
      <div className="kb-lb-header">
        <Trophy size={15} className="kb-text-amber" />
        <span>Top Predictors (Free Points)</span>
      </div>

      {leaderboard.length === 0 ? (
        <div className="kb-empty-compact">No leaderboard rankings yet.</div>
      ) : (
        <ol className="kb-lb-list">
          {leaderboard.map((entry) => {
            const isMe = currentUser && entry.userId === currentUser.id;
            return (
              <li
                key={entry.userId}
                className={`kb-lb-item ${isMe ? 'is-me' : ''} ${entry.rank <= 3 ? `rank-${entry.rank}` : ''}`}
              >
                <span className="kb-lb-rank">
                  {entry.rank <= 3 ? <Award size={14} /> : `#${entry.rank}`}
                </span>
                <div className="kb-lb-user">
                  <span className="kb-lb-name">
                    {entry.username}
                    {isMe && <span className="kb-you-badge">YOU</span>}
                  </span>
                  <span className="kb-lb-stats">
                    {entry.correctPredictions}/{entry.totalPredictions} correct ({entry.accuracy}%)
                  </span>
                </div>
                <span className="kb-lb-points">{entry.points.toLocaleString()}</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};
