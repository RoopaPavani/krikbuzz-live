import { Router } from 'express';
import { z } from 'zod';
import { getStore } from '../db';
import { toMatchSummaryView } from '../db/seedData';
import { HttpError } from '../middleware/errorHandler';
import { createSlidingWindowRateLimiter } from '../middleware/rateLimit';
import { askMatchAI } from '../services/aiService';
import { MatchSimulator } from '../services/matchSimulator';

const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Ask a short question about the live match.')
    .max(300, 'Question must be under 300 characters.'),
});

const controlSchema = z.object({
  action: z.enum(['pause', 'resume', 'next_ball', 'restart']),
});

const askLimiter = createSlidingWindowRateLimiter({
  maxRequests: 12,
  windowMs: 60_000,
  keyPrefix: 'ask-ai',
  message: 'Please wait a moment before asking another match question.',
});

export function createMatchesRouter(simulator: MatchSimulator): Router {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const store = getStore();
      const matches = await store.listMatches();
      res.json({
        matches: matches.map((m) => toMatchSummaryView(m, simulator.isRunning())),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:matchId', async (req, res, next) => {
    try {
      const store = getStore();
      const match = await store.getMatch(req.params.matchId);
      if (!match) {
        throw new HttpError(404, 'Match not found.');
      }
      const recentBalls = await store.getRecentBalls(match.id, 40);
      res.json({
        match: toMatchSummaryView(match, simulator.isRunning()),
        balls: recentBalls,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:matchId/balls', async (req, res, next) => {
    try {
      const store = getStore();
      const match = await store.getMatch(req.params.matchId);
      if (!match) {
        throw new HttpError(404, 'Match not found.');
      }
      const sinceSeqRaw = Number(req.query.sinceSeq || '0');
      const sinceSeq = Number.isFinite(sinceSeqRaw) && sinceSeqRaw >= 0 ? Math.floor(sinceSeqRaw) : 0;
      const limitRaw = Number(req.query.limit || '150');
      const limit = Math.min(200, Math.max(1, Number.isFinite(limitRaw) ? Math.floor(limitRaw) : 150));

      const balls = await store.getBallsSince(match.id, sinceSeq, limit);
      res.json({
        matchId: match.id,
        sinceSeq,
        lastSeq: match.lastSeq,
        balls,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:matchId/ask', askLimiter, async (req, res, next) => {
    try {
      const { question } = askSchema.parse(req.body);
      const store = getStore();
      const match = await store.getMatch(req.params.matchId);
      if (!match) {
        throw new HttpError(404, 'Match not found.');
      }
      const recentBalls = await store.getRecentBalls(match.id, 30);
      const result = await askMatchAI(question, match, recentBalls);

      res.json({
        question,
        answer: result.answer,
        source: result.source,
        groundedAtSeq: match.lastSeq,
        groundedAtScore: `${match.battingTeam} ${match.runs}/${match.wickets}`,
        answeredAt: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:matchId/simulator/control', async (req, res, next) => {
    try {
      const { action } = controlSchema.parse(req.body);
      const store = getStore();
      const match = await store.getMatch(req.params.matchId);
      if (!match) {
        throw new HttpError(404, 'Match not found.');
      }

      if (action === 'pause') {
        simulator.pause();
      } else if (action === 'resume') {
        simulator.start();
      } else if (action === 'next_ball') {
        await simulator.tick();
      } else if (action === 'restart') {
        await simulator.restartMatch();
      }

      const updated = await store.getMatch(match.id);
      res.json({
        action,
        match: updated ? toMatchSummaryView(updated, simulator.isRunning()) : null,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
