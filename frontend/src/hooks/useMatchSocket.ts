import { useCallback, useEffect, useRef, useState } from 'react';
import { getWebSocketUrl } from '../api';
import { BallEvent, ChatMessage, LeaderboardEntry, MatchSummary } from '../types';

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

interface UseMatchSocketOptions {
  matchId: string;
  onPredictionsResolved?: () => void;
}

export function useMatchSocket({ matchId, onPredictionsResolved }: UseMatchSocketOptions) {
  const [match, setMatch] = useState<MatchSummary | null>(null);
  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [storageMode, setStorageMode] = useState<'postgres' | 'memory' | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [replayNotice, setReplayNotice] = useState<string | null>(null);
  const [lastBallPulse, setLastBallPulse] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const lastSeqRef = useRef<number>(0);
  const reconnectAttemptsRef = useRef<number>(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const unmountedRef = useRef<boolean>(false);
  const onPredictionsResolvedRef = useRef(onPredictionsResolved);
  onPredictionsResolvedRef.current = onPredictionsResolved;

  const mergeBalls = useCallback((incoming: BallEvent[], resetIfRestart = false) => {
    setBalls((prev) => {
      const base = resetIfRestart ? [] : prev;
      const map = new Map<number, BallEvent>();
      for (const b of base) map.set(b.seq, b);
      for (const b of incoming) {
        map.set(b.seq, b);
        if (b.seq > lastSeqRef.current) lastSeqRef.current = b.seq;
      }
      const merged = Array.from(map.values()).sort((a, b) => a.seq - b.seq);
      return merged.slice(-120);
    });
  }, []);

  const clearTimer = () => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  };

  const connect = useCallback(
    (isReconnect = false) => {
      if (unmountedRef.current) return;
      clearTimer();

      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          // ignore
        }
      }

      setConnectionState(isReconnect ? 'reconnecting' : 'connecting');
      const url = getWebSocketUrl(matchId, lastSeqRef.current);
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) return;
        reconnectAttemptsRef.current = 0;
        setConnectionState('connected');
      };

      ws.onmessage = (event) => {
        if (unmountedRef.current) return;
        try {
          const payload = JSON.parse(event.data as string);

          if (payload.type === 'snapshot') {
            const snapMatch = payload.match as MatchSummary;
            setMatch(snapMatch);
            if (payload.storageMode) setStorageMode(payload.storageMode);

            if (snapMatch.lastSeq < lastSeqRef.current) {
              // Match was restarted on server
              lastSeqRef.current = snapMatch.lastSeq;
              mergeBalls(payload.balls || [], true);
            } else {
              mergeBalls(payload.balls || []);
              if (snapMatch.lastSeq > lastSeqRef.current) {
                lastSeqRef.current = snapMatch.lastSeq;
              }
            }

            if (payload.isReplay && payload.replayedCount > 0) {
              setReplayNotice(
                `Reconnected — replayed ${payload.replayedCount} missed ball${
                  payload.replayedCount === 1 ? '' : 's'
                }`
              );
              window.setTimeout(() => setReplayNotice(null), 5000);
            }

            if (Array.isArray(payload.chatMessages)) {
              setChatMessages(payload.chatMessages);
            }
            if (Array.isArray(payload.leaderboard)) {
              setLeaderboard(payload.leaderboard);
            }
          } else if (payload.type === 'ball') {
            const nextMatch = payload.match as MatchSummary;
            const nextBall = payload.ball as BallEvent;
            setMatch(nextMatch);
            mergeBalls([nextBall]);
            setLastBallPulse(Date.now());
          } else if (payload.type === 'match_update') {
            const nextMatch = payload.match as MatchSummary;
            setMatch(nextMatch);
            if (payload.event === 'restarted') {
              lastSeqRef.current = 0;
              setBalls([]);
            }
          } else if (payload.type === 'chat_message') {
            const msg = payload.message as ChatMessage;
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev, msg].slice(-60);
            });
          } else if (payload.type === 'leaderboard_update') {
            setLeaderboard(payload.leaderboard || []);
          } else if (payload.type === 'predictions_resolved') {
            onPredictionsResolvedRef.current?.();
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      ws.onclose = () => {
        if (unmountedRef.current) return;
        setConnectionState('reconnecting');
        const attempt = reconnectAttemptsRef.current;
        reconnectAttemptsRef.current += 1;
        const delayMs = Math.min(8000, 1000 * Math.pow(2, attempt));
        reconnectTimerRef.current = window.setTimeout(() => {
          connect(true);
        }, delayMs);
      };

      ws.onerror = () => {
        // Close event handles reconnection
      };
    },
    [matchId, mergeBalls]
  );

  useEffect(() => {
    unmountedRef.current = false;
    connect(false);
    return () => {
      unmountedRef.current = true;
      clearTimer();
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [connect]);

  // Manual reconnect trigger (useful for demonstrating missed-ball replay!)
  const forceReconnectWithReplay = useCallback(() => {
    connect(true);
  }, [connect]);

  return {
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
    setLeaderboard,
  };
}
