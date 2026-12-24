import React from 'react';
import { ClipboardList } from 'lucide-react';
import { MatchSummary } from '../types';

interface ScorecardPanelProps {
  match: MatchSummary;
}

function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export const ScorecardPanel: React.FC<ScorecardPanelProps> = ({ match }) => {
  return (
    <div className="kb-feed-panel">
      <div className="kb-panel-toolbar">
        <div className="kb-panel-title">
          <ClipboardList size={15} className="kb-text-emerald" />
          <span>Full Scorecard — {match.battingTeam}</span>
        </div>
        <span className="kb-muted-sm">
          {match.runs}/{match.wickets} ({match.oversDisplay} ov)
        </span>
      </div>

      <div className="kb-table-wrap">
        <table className="kb-table">
          <thead>
            <tr>
              <th>Batter</th>
              <th>R</th>
              <th>B</th>
              <th>4s</th>
              <th>6s</th>
              <th>SR</th>
            </tr>
          </thead>
          <tbody>
            {match.batters.map((b) => {
              const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
              const isStriker = !b.isOut && b.name === match.striker.name;
              return (
                <tr key={b.name}>
                  <td>
                    <div className="kb-cell-player">
                      <span>
                        {b.name}
                        {isStriker ? '*' : ''}
                      </span>
                      <small>{b.isOut ? b.dismissalText || 'out' : 'batting'}</small>
                    </div>
                  </td>
                  <td className="kb-num-bold">{b.runs}</td>
                  <td>{b.balls}</td>
                  <td>{b.fours}</td>
                  <td>{b.sixes}</td>
                  <td>{sr}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="kb-extras-bar">
        <span>
          <strong>Extras:</strong> {match.extras.total} (wd {match.extras.wides}, nb{' '}
          {match.extras.noBalls}, b {match.extras.byes}, lb {match.extras.legByes})
        </span>
        {match.fallOfWickets.length > 0 && (
          <span className="kb-fow">
            <strong>FoW:</strong>{' '}
            {match.fallOfWickets
              .map((f) => `${f.wicketNumber}-${f.runs} (${f.batter}, ${f.oversDisplay})`)
              .join(' • ')}
          </span>
        )}
      </div>

      <div className="kb-table-wrap kb-mt">
        <table className="kb-table">
          <thead>
            <tr>
              <th>Bowler</th>
              <th>O</th>
              <th>M</th>
              <th>R</th>
              <th>W</th>
              <th>ECO</th>
            </tr>
          </thead>
          <tbody>
            {match.bowlers.map((bw) => {
              const eco = bw.legalBalls > 0 ? ((bw.runsConceded * 6) / bw.legalBalls).toFixed(2) : '0.00';
              return (
                <tr key={bw.name}>
                  <td>{bw.name}</td>
                  <td>{formatOvers(bw.legalBalls)}</td>
                  <td>{bw.maidens}</td>
                  <td>{bw.runsConceded}</td>
                  <td className="kb-num-bold">{bw.wickets}</td>
                  <td>{eco}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
