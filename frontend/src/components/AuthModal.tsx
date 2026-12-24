import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ApiError } from '../api';
import { useAuth } from '../context/AuthContext';

interface AuthModalProps {
  initialMode: 'login' | 'signup';
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ initialMode, onClose }) => {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await signup(username.trim(), email.trim(), password);
      } else {
        await login(email.trim(), password);
      }
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="kb-modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="kb-modal" onClick={(e) => e.stopPropagation()}>
        <div className="kb-modal-head">
          <h2>{mode === 'signup' ? 'Create Fan Account' : 'Welcome Back'}</h2>
          <button type="button" className="kb-icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <p className="kb-modal-sub">
          {mode === 'signup'
            ? 'Start with 1,000 free virtual points to predict matches and chat live.'
            : 'Log in to access your free points, predictions, and live fan chat.'}
        </p>

        <div className="kb-modal-tabs">
          <button
            type="button"
            className={`kb-modal-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Log in
          </button>
          <button
            type="button"
            className={`kb-modal-tab ${mode === 'signup' ? 'active' : ''}`}
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
          >
            Sign up
          </button>
        </div>

        {error && <div className="kb-alert kb-alert-err">{error}</div>}

        <form className="kb-auth-form" onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <label className="kb-field">
              <span>Username</span>
              <input
                type="text"
                className="kb-input"
                placeholder="e.g. CricketNinja"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                minLength={3}
                maxLength={24}
              />
            </label>
          )}

          <label className="kb-field">
            <span>Email</span>
            <input
              type="email"
              className="kb-input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>

          <label className="kb-field">
            <span>Password</span>
            <input
              type="password"
              className="kb-input"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
            />
          </label>

          <button type="submit" className="kb-btn kb-btn-primary kb-btn-full" disabled={submitting}>
            {submitting
              ? 'Please wait...'
              : mode === 'signup'
              ? 'Create account (+1,000 free pts)'
              : 'Log in'}
          </button>
        </form>
      </div>
    </div>
  );
};
