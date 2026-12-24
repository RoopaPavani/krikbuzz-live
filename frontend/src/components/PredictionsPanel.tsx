import React, { useState } from 'react';
import { CheckCircle2, Coins, ShieldCheck, XCircle, Clock } from 'lucide-react';
import { api, ApiError } from '../api';
import { MarketType, MatchSummary, Prediction, User } from '../types';

interface PredictionsPanelProps {
  match: MatchSummary;
  user: User | null;
  predictions: Prediction[];
  onRequireAuth: () => void;
  onPredictionPlaced: (prediction: Prediction, updatedUser: User | null) => void;
}

const STAKE_OPTIONS = [25, 50, 100, 200];

export const PredictionsPanel: React.FC<PredictionsPanelProps> = ({
  match,
  user,
  predictions,
  onRequireAuth,
  onPredictionPlaced,
}) => {
  const [stake, setStake] = useState<number>(50);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const upcomingOver = Math.floor(match.legalBalls / 6) + 1;
  const canPredictOver = match.status === 'LIVE' && upcomingOver <= match.oversLimit;
  const canPredictWinner = match.status !== 'COMPLETED';

  const submitPick = async (marketType: MarketType, selection: string, label: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }

    const key = `${marketType}-${selection}`;
    setBusyKey(key);
    setFeedback(null);

    try {
      const res = await api.placePrediction({
        matchId: match.id,
        marketType,
        selection,
        stakePoints: stake,
      });
      onPredictionPlaced(res.prediction, res.user);
      setFeedback({
        type: 'ok',
        text: `Locked in "${label}" for ${stake} free points (potential reward: ${res.prediction.potentialReward} pts).`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Could not submit prediction.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="kb-side-content">
      <div className="kb-disclaimer">
        <ShieldCheck size={14} />
        <span>Free virtual points only — no real money betting or payouts.</span>
      </div>

      <div className="kb-stake-row">
        <span className="kb-stake-label">Stake (free pts)</span>
        <div className="kb-stake-chips">
          {STAKE_OPTIONS.map((amount) => (
            <button
              key={amount}
              type="button"
              className={`kb-chip ${stake === amount ? 'active' : ''}`}
              onClick={() => setStake(amount)}
            >
              {amount}
            </button>
          ))}
        </div>
      </div>

      {user && (
        <div className="kb-balance-row">
          <Coins size={14} className="kb-text-amber" />
          <span>
            Available balance: <strong>{user.points.toLocaleString()} pts</strong>
          </span>
        </div>
      )}

      {feedback && (
        <div className={`kb-alert ${feedback.type === 'ok' ? 'kb-alert-ok' : 'kb-alert-err'}`}>
          {feedback.text}
        </div>
      )}

      {/* Market 1: Match Winner */}
      <div className="kb-market-card">
        <div className="kb-market-head">
          <span className="kb-market-title">Match Winner</span>
          <span className="kb-market-mult">1.9× free pts</span>
        </div>
        <div className="kb-market-actions">
          {[match.teamA, match.teamB].map((team) => (
            <button
              key={team}
              type="button"
              className="kb-pick-btn"
              disabled={!canPredictWinner || busyKey !== null}
              onClick={() => submitPick('MATCH_WINNER', team, team)}
            >
              {team}
            </button>
          ))}
        </div>
      </div>

      {/* Market 2: Runs in current/upcoming over */}
      <div className="kb-market-card">
        <div className="kb-market-head">
          <span className="kb-market-title">Over {upcomingOver} Runs</span>
          <span className="kb-market-mult">2.0× free pts</span>
        </div>
        <div className="kb-market-actions">
          <button
            type="button"
            className="kb-pick-btn"
            disabled={!canPredictOver || busyKey !== null}
            onClick={() => submitPick('NEXT_OVER_RUNS', 'OVER_8.5', `Over ${upcomingOver}: 9+ runs`)}
          >
            Over 8.5 (9+)
          </button>
          <button
            type="button"
            className="kb-pick-btn"
            disabled={!canPredictOver || busyKey !== null}
            onClick={() => submitPick('NEXT_OVER_RUNS', 'UNDER_8.5', `Over ${upcomingOver}: ≤8 runs`)}
          >
            Under 8.5 (≤8)
          </button>
        </div>
      </div>

      {/* Market 3: Wicket in upcoming over */}
      <div className="kb-market-card">
        <div className="kb-market-head">
          <span className="kb-market-title">Wicket in Over {upcomingOver}?</span>
          <span className="kb-market-mult">Up to 2.4×</span>
        </div>
        <div className="kb-market-actions">
          <button
            type="button"
            className="kb-pick-btn"
            disabled={!canPredictOver || busyKey !== null}
            onClick={() => submitPick('NEXT_OVER_WICKET', 'YES', `Wicket in Over ${upcomingOver}`)}
          >
            Yes (2.4×)
          </button>
          <button
            type="button"
            className="kb-pick-btn"
            disabled={!canPredictOver || busyKey !== null}
            onClick={() => submitPick('NEXT_OVER_WICKET', 'NO', `No wicket in Over ${upcomingOver}`)}
          >
            No (1.6×)
          </button>
        </div>
      </div>

      {/* User's prediction history */}
      <div className="kb-sub-section">
        <h3 className="kb-sub-heading">Your Picks</h3>
        {!user ? (
          <div className="kb-empty-compact">
            <p>Sign in to make free-point predictions and climb the leaderboard.</p>
            <button type="button" className="kb-btn kb-btn-primary kb-btn-sm" onClick={onRequireAuth}>
              Log in / Sign up
            </button>
          </div>
        ) : predictions.length === 0 ? (
          <div className="kb-empty-compact">No picks placed yet. Pick a market above!</div>
        ) : (
          <ul className="kb-pred-list">
            {predictions.slice(0, 8).map((pred) => (
              <li key={pred.id} className={`kb-pred-item status-${pred.status.toLowerCase()}`}>
                <div className="kb-pred-top">
                  <span className="kb-pred-sel">
                    {pred.marketType === 'MATCH_WINNER'
                      ? `Winner: ${pred.selection}`
                      : pred.marketType === 'NEXT_OVER_RUNS'
                      ? `Over ${pred.targetOver} Runs: ${pred.selection.replace('_', ' ')}`
                      : `Over ${pred.targetOver} Wicket: ${pred.selection}`}
                  </span>
                  <span className="kb-pred-status">
                    {pred.status === 'WON' && <CheckCircle2 size={13} />}
                    {pred.status === 'LOST' && <XCircle size={13} />}
                    {pred.status === 'PENDING' && <Clock size={13} />}
                    {pred.status}
                  </span>
                </div>
                <div className="kb-pred-meta">
                  <span>Stake: {pred.stakePoints} pts</span>
                  <span>
                    {pred.status === 'WON'
                      ? `+${pred.payoutPoints} pts won`
                      : pred.status === 'REFUNDED'
                      ? `Refunded ${pred.payoutPoints} pts`
                      : `Win: ${pred.potentialReward} pts`}
                  </span>
                </div>
                {pred.resolvedNote && <div className="kb-pred-note">{pred.resolvedNote}</div>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
