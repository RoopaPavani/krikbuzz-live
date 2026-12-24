import React, { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  MessageSquare,
  Radio,
  Sparkles,
  Target,
  Trophy,
  Wifi,
} from 'lucide-react';
import { api, DEFAULT_MATCH_ID } from './api';
import { AskMatchAI } from './components/AskMatchAI';
import { AuthModal } from './components/AuthModal';
import { CommentaryFeed } from './components/CommentaryFeed';
import { FanChatPanel } from './components/FanChatPanel';
import { Header } from './components/Header';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { PredictionsPanel } from './components/PredictionsPanel';
import { Scoreboard } from './components/Scoreboard';
import { ScorecardPanel } from './components/ScorecardPanel';
import { useAuth } from './context/AuthContext';
import { useMatchSocket } from './hooks/useMatchSocket';
import { HealthInfo, Prediction, User } from './types';

type MainTab = 'commentary' | 'ask' | 'scorecard';
type SideTab = 'predict' | 'chat' | 'leaderboard';
type MobileTab = 'live' | 'ask' | 'predict' | 'chat' | 'leaderboard' | 'scorecard';

export const App: React.FC = () => {
  const { user, logout, setUser } = useAuth();
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [mainTab, setMainTab] = useState<MainTab>('commentary');
  const [sideTab, setSideTab] = useState<SideTab>('predict');
  const [mobileTab, setMobileTab] = useState<MobileTab>('live');
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | null>(null);
  const [simBusy, setSimBusy] = useState(false);

  const currentUserId = user?.id ?? null;

  const loadPredictions = useCallback(async () => {
    if (!currentUserId) {
      setPredictions([]);
      return;
    }
    try {
      const res = await api.getMyPredictions(DEFAULT_MATCH_ID);
      setPredictions(res.predictions);
      if (res.user) setUser(res.user);
    } catch {
      // Ignore transient load error
    }
  }, [currentUserId, setUser]);

  const {
    match,
    balls,
    chatMessages,
    leaderboard,
    storageMode,
    connectionState,
    replayNotice,
    lastBallPulse,
    forceReconnectWithReplay,
    setMatch,
  } = useMatchSocket({
    matchId: DEFAULT_MATCH_ID,
    onPredictionsResolved: () => {
      void loadPredictions();
    },
  });

  useEffect(() => {
    void api
      .getHealth()
      .then((h) => setHealth(h))
      .catch(() => null);
  }, []);

  useEffect(() => {
    void loadPredictions();
  }, [loadPredictions]);

  const handleSimControl = async (action: 'pause' | 'resume' | 'next_ball' | 'restart') => {
    setSimBusy(true);
    try {
      const res = await api.controlSimulator(DEFAULT_MATCH_ID, action);
      if (res.match) setMatch(res.match);
    } catch {
      // Error surfaced subtly via status
    } finally {
      setSimBusy(false);
    }
  };

  const handlePredictionPlaced = (prediction: Prediction, updatedUser: User | null) => {
    setPredictions((prev) => [prediction, ...prev]);
    if (updatedUser) setUser(updatedUser);
  };

  return (
    <div className="kb-app">
      <Header
        connectionState={connectionState}
        storageMode={storageMode}
        health={health}
        user={user}
        onOpenAuth={(mode) => setAuthModalMode(mode)}
        onLogout={logout}
        onReconnect={forceReconnectWithReplay}
      />

      {replayNotice && (
        <div className="kb-toast" role="status">
          <Wifi size={14} />
          <span>{replayNotice}</span>
        </div>
      )}

      <main className="kb-main">
        {!match ? (
          <div className="kb-loading-card">
            <div className="kb-spinner" />
            <p>Connecting to Krikbuzz Live Match Centre...</p>
          </div>
        ) : (
          <>
            {/* Mobile Segmented Navigation */}
            <nav className="kb-mobile-nav" aria-label="Match sections">
              {(
                [
                  { key: 'live', label: 'Live', icon: Radio },
                  { key: 'scorecard', label: 'Card', icon: ClipboardList },
                  { key: 'ask', label: 'Ask AI', icon: Sparkles },
                  { key: 'predict', label: 'Predict', icon: Target },
                  { key: 'chat', label: 'Chat', icon: MessageSquare },
                  { key: 'leaderboard', label: 'Ranks', icon: Trophy },
                ] as const
              ).map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  className={`kb-mobile-tab ${mobileTab === key ? 'active' : ''}`}
                  onClick={() => setMobileTab(key)}
                >
                  <Icon size={14} />
                  <span>{label}</span>
                </button>
              ))}
            </nav>

            <div className="kb-grid">
              {/* Primary Column: Scoreboard + Commentary / Ask AI / Scorecard */}
              <div className="kb-col-main">
                <Scoreboard
                  match={match}
                  lastBallPulse={lastBallPulse}
                  simBusy={simBusy}
                  onControl={handleSimControl}
                  onViewScorecard={() => {
                    setMainTab('scorecard');
                    setMobileTab('scorecard');
                  }}
                />

                {/* Desktop Main Tabs */}
                <div className="kb-desktop-only">
                  <div className="kb-card kb-tabbed-card">
                    <div className="kb-tabs-bar" role="tablist">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mainTab === 'commentary'}
                        className={`kb-tab ${mainTab === 'commentary' ? 'active' : ''}`}
                        onClick={() => setMainTab('commentary')}
                      >
                        <Radio size={14} />
                        <span>Live Commentary</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mainTab === 'ask'}
                        className={`kb-tab ${mainTab === 'ask' ? 'active' : ''}`}
                        onClick={() => setMainTab('ask')}
                      >
                        <Sparkles size={14} />
                        <span>Ask the Match AI</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mainTab === 'scorecard'}
                        className={`kb-tab ${mainTab === 'scorecard' ? 'active' : ''}`}
                        onClick={() => setMainTab('scorecard')}
                      >
                        <ClipboardList size={14} />
                        <span>Scorecard</span>
                      </button>
                    </div>

                    {mainTab === 'commentary' && <CommentaryFeed balls={balls} />}
                    {mainTab === 'ask' && <AskMatchAI matchId={match.id} />}
                    {mainTab === 'scorecard' && <ScorecardPanel match={match} />}
                  </div>
                </div>

                {/* Mobile Active View */}
                <div className="kb-mobile-only">
                  <div className="kb-card kb-tabbed-card">
                    {mobileTab === 'live' && <CommentaryFeed balls={balls} />}
                    {mobileTab === 'scorecard' && <ScorecardPanel match={match} />}
                    {mobileTab === 'ask' && <AskMatchAI matchId={match.id} />}
                    {mobileTab === 'predict' && (
                      <PredictionsPanel
                        match={match}
                        user={user}
                        predictions={predictions}
                        onRequireAuth={() => setAuthModalMode('login')}
                        onPredictionPlaced={handlePredictionPlaced}
                      />
                    )}
                    {mobileTab === 'chat' && (
                      <FanChatPanel
                        matchId={match.id}
                        messages={chatMessages}
                        user={user}
                        onRequireAuth={() => setAuthModalMode('login')}
                      />
                    )}
                    {mobileTab === 'leaderboard' && (
                      <LeaderboardPanel leaderboard={leaderboard} currentUser={user} />
                    )}
                  </div>
                </div>
              </div>

              {/* Desktop Right Rail: Predictions / Fan Chat / Leaderboard */}
              <aside className="kb-col-side kb-desktop-only">
                <div className="kb-card kb-side-card">
                  <div className="kb-tabs-bar kb-tabs-compact" role="tablist">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sideTab === 'predict'}
                      className={`kb-tab ${sideTab === 'predict' ? 'active' : ''}`}
                      onClick={() => setSideTab('predict')}
                    >
                      <Target size={14} />
                      <span>Predict</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sideTab === 'chat'}
                      className={`kb-tab ${sideTab === 'chat' ? 'active' : ''}`}
                      onClick={() => setSideTab('chat')}
                    >
                      <MessageSquare size={14} />
                      <span>Chat</span>
                      {chatMessages.length > 0 && (
                        <span className="kb-count-badge">{chatMessages.length}</span>
                      )}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sideTab === 'leaderboard'}
                      className={`kb-tab ${sideTab === 'leaderboard' ? 'active' : ''}`}
                      onClick={() => setSideTab('leaderboard')}
                    >
                      <Trophy size={14} />
                      <span>Ranks</span>
                    </button>
                  </div>

                  {sideTab === 'predict' && (
                    <PredictionsPanel
                      match={match}
                      user={user}
                      predictions={predictions}
                      onRequireAuth={() => setAuthModalMode('login')}
                      onPredictionPlaced={handlePredictionPlaced}
                    />
                  )}
                  {sideTab === 'chat' && (
                    <FanChatPanel
                      matchId={match.id}
                      messages={chatMessages}
                      user={user}
                      onRequireAuth={() => setAuthModalMode('login')}
                    />
                  )}
                  {sideTab === 'leaderboard' && (
                    <LeaderboardPanel leaderboard={leaderboard} currentUser={user} />
                  )}
                </div>
              </aside>
            </div>
          </>
        )}
      </main>

      <footer className="kb-footer">
        <span>
          <strong>Krikbuzz Live</strong> — Simulated demo match (new ball every 3s) • Free virtual
          points only (no real-money betting)
        </span>
      </footer>

      {authModalMode && (
        <AuthModal initialMode={authModalMode} onClose={() => setAuthModalMode(null)} />
      )}
    </div>
  );
};
export default App;
