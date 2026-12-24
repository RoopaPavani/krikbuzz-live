import React from 'react';
import {
  ChevronRight,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Trophy,
} from 'lucide-react';
import { MatchSummary } from '../types';

interface ScoreboardProps {
  match: MatchSummary;
  lastBallPulse: number;
  simBusy: boolean;
  onControl: (action: 'pause' | 'resume' | 'next_ball' | 'restart') => void;
  onViewScorecard: () => void;
}

function getBallClass(tag: string): string {
  if (tag === 'W') return 'kb-ball kb-ball-wicket';
  if (tag === '6') return 'kb-ball kb-ball-six';
  if (tag === '4') return 'kb-ball kb-ball-four';
  if (tag === 'WD' || tag === 'NB' || tag === 'B' || tag === 'LB') return 'kb-ball kb-ball-extra';
  if (tag === '0') return 'kb-ball kb-ball-dot';
  return 'kb-ball kb-ball-run';
}

function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

function calcStrikeRate(runs: number, balls: number): string {
  if (balls <= 0) return '0.0';
  return ((runs / balls) * 100).toFixed(1);
}

function calcEconomy(runs: number, legalBalls: number): string {
  if (legalBalls <= 0) return '0.00';
  return ((runs * 6) / legalBalls).toFixed(2);
}

export const Scoreboard: React.FC<ScoreboardProps> = ({
  match,
  lastBallPulse,
  simBusy,
  onControl,
  onViewScorecard,
}) => {
  const isLive = match.status === 'LIVE';
  const isBreak = match.status === 'INNINGS_BREAK';
  const isCompleted = match.status === 'COMPLETED';
  const latestTag = match.currentOverBalls[match.currentOverBalls.length - 1] || null;
  const maxOverRuns = Math.max(12, ...match.recentOvers.map((o) => o.runs));

  return (
    <section className="kb-card kb-scoreboard" key={match.id}>
      {/* Top Meta Bar */}
      <div className="kb-score-meta">
        <div className="kb-score-meta-left">
          <span
            className={`kb-status-badge ${
              isLive ? 'is-live' : isBreak ? 'is-break' : 'is-done'
            }`}
          >
            {isLive && <span className="kb-live-dot" />}
            {isLive ? 'LIVE' : isBreak ? 'INNINGS BREAK' : 'COMPLETED'}
          </span>
          <span className="kb-format-tag">{match.format}</span>
          <span className="kb-venue">
            <MapPin size={12} />
            {match.venue}
          </span>
        </div>

        <div className="kb-sim-controls">
          <button
            type="button"
            className="kb-ctrl-btn"
            disabled={simBusy}
            onClick={() => onControl(match.simulatorRunning ? 'pause' : 'resume')}
            title={match.simulatorRunning ? 'Pause 3s simulator' : 'Resume 3s simulator'}
          >
            {match.simulatorRunning ? <Pause size={13} /> : <Play size={13} />}
            <span>{match.simulatorRunning ? 'Pause' : 'Resume'}</span>
          </button>
          <button
            type="button"
            className="kb-ctrl-btn"
            disabled={simBusy}
            onClick={() => onControl('next_ball')}
            title="Bowl next ball immediately"
          >
            <SkipForward size={13} />
            <span className="kb-hide-xs">Next Ball</span>
          </button>
          <button
            type="button"
            className="kb-ctrl-btn"
            disabled={simBusy}
            onClick={() => onControl('restart')}
            title="Restart demo match"
          >
            <RotateCcw size={13} />
            <span className="kb-hide-xs">Restart</span>
          </button>
        </div>
      </div>

      {/* Main Match Score Hero */}
      <div className="kb-score-hero">
        <div className="kb-score-primary">
          <div className="kb-team-row">
            <span className="kb-team-code">{match.battingShort}</span>
            <h1 className="kb-team-name">{match.battingTeam}</h1>
            <span className="kb-innings-chip">
              {match.inningsNumber === 1 ? '1st Innings' : '2nd Innings'}
            </span>
          </div>

          <div className="kb-score-line" data-pulse={lastBallPulse}>
            <span className="kb-big-score" key={lastBallPulse}>
              {match.runs}/{match.wickets}
            </span>
            <span className="kb-overs">
              ({match.oversDisplay} / {match.oversLimit} ov)
            </span>
            {latestTag && (
              <span className={`${getBallClass(latestTag)} kb-latest-badge`} key={`tag-${lastBallPulse}`}>
                {latestTag}
              </span>
            )}
          </div>

          <div className="kb-vs-line">
            <span>vs {match.bowlingTeam}</span>
            {match.firstInningsSummary && (
              <span className="kb-prev-inn">• {match.firstInningsSummary}</span>
            )}
          </div>
        </div>

        <div className="kb-metrics-grid">
          <div className="kb-metric">
            <span className="kb-metric-label">CRR</span>
            <span className="kb-metric-val">{match.runRate.toFixed(2)}</span>
          </div>
          {match.target !== null && match.inningsNumber === 2 ? (
            <>
              <div className="kb-metric">
                <span className="kb-metric-label">RRR</span>
                <span className="kb-metric-val kb-text-amber">
                  {(match.requiredRunRate ?? 0).toFixed(2)}
                </span>
              </div>
              <div className="kb-metric">
                <span className="kb-metric-label">Target</span>
                <span className="kb-metric-val">{match.target}</span>
              </div>
            </>
          ) : (
            <>
              <div className="kb-metric">
                <span className="kb-metric-label">P&apos;ship</span>
                <span className="kb-metric-val">
                  {match.partnership.runs}({match.partnership.balls})
                </span>
              </div>
              <div className="kb-metric">
                <span className="kb-metric-label">Extras</span>
                <span className="kb-metric-val">{match.extras.total}</span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Status / Equation Banner */}
      {isCompleted && match.resultSummary && (
        <div className="kb-banner kb-banner-result">
          <Trophy size={16} />
          <span>{match.resultSummary} — Demo match will restart shortly.</span>
        </div>
      )}
      {isBreak && match.target !== null && (
        <div className="kb-banner kb-banner-info">
          <span>
            Innings break! {match.teamB} will need <strong>{match.target}</strong> runs in{' '}
            {match.oversLimit} overs.
          </span>
        </div>
      )}
      {isLive && match.inningsNumber === 2 && match.runsNeeded !== null && match.target !== null && (
        <div className="kb-banner kb-banner-chase">
          <span>
            {match.battingTeam} need <strong>{match.runsNeeded}</strong> runs from{' '}
            <strong>{match.ballsRemaining}</strong> balls to win
          </span>
        </div>
      )}

      {/* Crease & Bowler Cards */}
      <div className="kb-crease-grid">
        <div className="kb-crease-card">
          <div className="kb-crease-label">AT THE CREASE</div>
          <div className="kb-player-row is-striker">
            <span className="kb-player-name">{match.striker.name}*</span>
            <span className="kb-player-stat">
              <strong>{match.striker.runs}</strong> ({match.striker.balls})
              <small>SR {calcStrikeRate(match.striker.runs, match.striker.balls)}</small>
            </span>
          </div>
          <div className="kb-player-row">
            <span className="kb-player-name">{match.nonStriker.name}</span>
            <span className="kb-player-stat">
              <strong>{match.nonStriker.runs}</strong> ({match.nonStriker.balls})
              <small>SR {calcStrikeRate(match.nonStriker.runs, match.nonStriker.balls)}</small>
            </span>
          </div>
        </div>

        <div className="kb-crease-card">
          <div className="kb-crease-label">CURRENT BOWLER</div>
          <div className="kb-player-row is-bowler">
            <span className="kb-player-name">{match.bowler.name}</span>
            <span className="kb-player-stat">
              <strong>
                {match.bowler.wickets}-{match.bowler.runsConceded}
              </strong>{' '}
              ({formatOvers(match.bowler.legalBalls)})
              <small>ECO {calcEconomy(match.bowler.runsConceded, match.bowler.legalBalls)}</small>
            </span>
          </div>
          <button type="button" className="kb-inline-link" onClick={onViewScorecard}>
            <span>View full scorecard</span>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {/* Current Over Strip + Mini Over Chart */}
      <div className="kb-over-section">
        <div className="kb-over-strip-wrap">
          <span className="kb-over-label">THIS OVER</span>
          <div className="kb-over-balls">
            {match.currentOverBalls.length === 0 ? (
              <span className="kb-muted-sm">New over about to begin...</span>
            ) : (
              match.currentOverBalls.map((tag, idx) => (
                <span key={`${match.legalBalls}-${idx}-${tag}`} className={getBallClass(tag)}>
                  {tag}
                </span>
              ))
            )}
          </div>
        </div>

        {match.recentOvers.length > 0 && (
          <div className="kb-mini-chart" aria-label="Runs per recent over">
            <span className="kb-over-label">RECENT OVERS</span>
            <div className="kb-bar-row">
              {match.recentOvers.map((ov) => {
                const heightPct = Math.max(18, Math.round((ov.runs / maxOverRuns) * 100));
                return (
                  <div
                    key={`${ov.inningsNumber}-${ov.overNumber}`}
                    className="kb-bar-item"
                    title={`Over ${ov.overNumber}: ${ov.runs} runs, ${ov.wickets} wkt (${ov.bowler})`}
                  >
                    <span className="kb-bar-val">{ov.runs}</span>
                    <div className="kb-bar-track">
                      <div
                        className={`kb-bar-fill ${ov.wickets > 0 ? 'has-wicket' : ''}`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="kb-bar-ov">O{ov.overNumber}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
