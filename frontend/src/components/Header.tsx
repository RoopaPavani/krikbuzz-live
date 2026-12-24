import React from 'react';
import {
  Activity,
  Coins,
  Database,
  LogOut,
  RefreshCw,
  Sparkles,
  User as UserIcon,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ConnectionState } from '../hooks/useMatchSocket';
import { HealthInfo, User } from '../types';

interface HeaderProps {
  connectionState: ConnectionState;
  storageMode: 'postgres' | 'memory' | null;
  health: HealthInfo | null;
  user: User | null;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onLogout: () => void;
  onReconnect: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  connectionState,
  storageMode,
  health,
  user,
  onOpenAuth,
  onLogout,
  onReconnect,
}) => {
  const isConnected = connectionState === 'connected';
  const dbLabel = storageMode === 'postgres' ? 'Neon PG' : 'Demo Store';
  const aiLabel = health?.aiMode === 'gemini' ? 'Gemini AI' : 'Match AI';

  return (
    <header className="kb-header">
      <div className="kb-header-inner">
        <div className="kb-brand">
          <div className="kb-logo-mark" aria-hidden="true">
            <Activity size={20} strokeWidth={2.5} />
          </div>
          <div>
            <div className="kb-brand-title">
              Krikbuzz <span className="kb-brand-accent">Live</span>
            </div>
            <div className="kb-brand-sub">AI Cricket Match Centre</div>
          </div>
        </div>

        <div className="kb-header-status">
          <button
            type="button"
            className={`kb-pill ${isConnected ? 'kb-pill-live' : 'kb-pill-warn'}`}
            onClick={onReconnect}
            title="Click to reconnect and replay any missed balls"
          >
            {isConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
            <span className="kb-hide-xs">{isConnected ? 'WS Live' : 'Retry'}</span>
            <RefreshCw size={11} className={`${isConnected ? 'kb-icon-subtle' : 'kb-spin'} kb-hide-xs`} />
          </button>

          <span
            className={`kb-pill kb-hide-mobile ${storageMode === 'postgres' ? 'kb-pill-ok' : 'kb-pill-muted'}`}
            title={
              storageMode === 'postgres'
                ? 'Connected to PostgreSQL (Neon)'
                : 'Temporary in-memory mode — set DATABASE_URL in backend/.env for Neon PostgreSQL'
            }
          >
            <Database size={12} />
            <span>{dbLabel}</span>
          </span>

          <span
            className="kb-pill kb-pill-ai kb-hide-mobile"
            title={
              health?.aiMode === 'gemini'
                ? `Powered by ${health.geminiModel}`
                : 'Grounded local engine active — add GEMINI_API_KEY in backend/.env for Gemini'
            }
          >
            <Sparkles size={12} />
            <span>{aiLabel}</span>
          </span>
        </div>

        <div className="kb-header-auth">
          {user ? (
            <>
              <div className="kb-points-chip" title="Free virtual prediction points (no real money)">
                <Coins size={14} />
                <span>{user.points.toLocaleString()} pts</span>
              </div>
              <div className="kb-user-chip kb-hide-xs">
                <UserIcon size={14} />
                <span>{user.username}</span>
              </div>
              <button type="button" className="kb-btn kb-btn-ghost kb-btn-sm" onClick={onLogout} title="Log out">
                <LogOut size={15} />
                <span className="kb-hide-xs">Logout</span>
              </button>
            </>
          ) : (
            <>
              <button type="button" className="kb-btn kb-btn-ghost kb-btn-sm" onClick={() => onOpenAuth('login')}>
                Log in
              </button>
              <button type="button" className="kb-btn kb-btn-primary kb-btn-sm" onClick={() => onOpenAuth('signup')}>
                Sign up
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
