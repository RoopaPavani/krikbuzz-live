import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getStore } from '../db';
import { DEFAULT_MATCH_ID } from '../db/seedData';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { toPublicUser } from '../services/authService';
import { MatchWebSocketHub } from '../services/wsHub';

const createPredictionSchema = z.object({
  matchId: z.string().trim().min(1).default(DEFAULT_MATCH_ID),
  marketType: z.enum(['MATCH_WINNER', 'NEXT_OVER_RUNS', 'NEXT_OVER_WICKET']),
  selection: z.string().trim().min(1).max(60),
  stakePoints: z
    .number()
    .int('Points must be a whole number')
    .min(10, 'Minimum prediction stake is 10 free points')
    .max(500, 'Maximum prediction stake per pick is 500 free points'),
});

export function createPredictionsRouter(getHub: () => MatchWebSocketHub | null): Router {
  const router = Router();

  router.get('/leaderboard', async (_req, res, next) => {
    try {
      const store = getStore();
      const leaderboard = await store.getLeaderboard(15);
      res.json({ leaderboard });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const store = getStore();
      const matchId = typeof req.query.matchId === 'string' ? req.query.matchId : undefined;
      const predictions = await store.getPredictionsByUser(req.user!.userId, matchId);
      const user = await store.findUserById(req.user!.userId);
      res.json({
        predictions,
        user: user ? toPublicUser(user) : null,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const data = createPredictionSchema.parse(req.body);
      const store = getStore();

      const match = await store.getMatch(data.matchId);
      if (!match) {
        throw new HttpError(404, 'Match not found.');
      }
      if (match.status === 'COMPLETED') {
        throw new HttpError(400, 'This match is completed. Wait for the next match to predict.');
      }

      const user = await store.findUserById(req.user!.userId);
      if (!user) {
        throw new HttpError(404, 'User not found.');
      }
      if (user.points < data.stakePoints) {
        throw new HttpError(400, `Insufficient free points. You currently have ${user.points} points.`);
      }

      // Validate market selections & calculate fair virtual-point rewards (no real money)
      let targetOver: number | null = null;
      let rewardMultiplier = 2;

      if (data.marketType === 'MATCH_WINNER') {
        if (data.selection !== match.teamA && data.selection !== match.teamB) {
          throw new HttpError(400, `Select either "${match.teamA}" or "${match.teamB}".`);
        }
        rewardMultiplier = 1.9;
      } else if (data.marketType === 'NEXT_OVER_RUNS') {
        if (data.selection !== 'OVER_8.5' && data.selection !== 'UNDER_8.5') {
          throw new HttpError(400, 'Select OVER_8.5 or UNDER_8.5.');
        }
        targetOver = Math.floor(match.legalBalls / 6) + 1;
        if (targetOver > match.oversLimit) {
          throw new HttpError(400, 'No overs remaining for an over prediction.');
        }
        rewardMultiplier = 2.0;
      } else if (data.marketType === 'NEXT_OVER_WICKET') {
        if (data.selection !== 'YES' && data.selection !== 'NO') {
          throw new HttpError(400, 'Select YES or NO.');
        }
        targetOver = Math.floor(match.legalBalls / 6) + 1;
        if (targetOver > match.oversLimit) {
          throw new HttpError(400, 'No overs remaining for a wicket prediction.');
        }
        rewardMultiplier = data.selection === 'YES' ? 2.4 : 1.6;
      }

      // Prevent duplicate pending pick for same market/over by same user
      const userPreds = await store.getPredictionsByUser(user.id, match.id);
      const duplicate = userPreds.find(
        (p) =>
          p.status === 'PENDING' &&
          p.marketType === data.marketType &&
          p.inningsNumber === match.inningsNumber &&
          p.targetOver === targetOver
      );
      if (duplicate) {
        throw new HttpError(400, 'You already have a pending prediction for this market.');
      }

      const potentialReward = Math.round(data.stakePoints * rewardMultiplier);
      const updatedUser = await store.updateUserPointsAndStats(user.id, -data.stakePoints, 0, 0);

      const prediction = await store.createPrediction({
        id: crypto.randomUUID(),
        userId: user.id,
        matchId: match.id,
        marketType: data.marketType,
        targetOver,
        inningsNumber: match.inningsNumber,
        selection: data.selection,
        stakePoints: data.stakePoints,
        potentialReward,
        status: 'PENDING',
        payoutPoints: 0,
        resolvedNote: null,
        createdAt: new Date().toISOString(),
        resolvedAt: null,
      });

      const hub = getHub();
      if (hub) {
        const lb = await store.getLeaderboard(15);
        hub.broadcastLeaderboard(match.id, lb);
      }

      res.status(201).json({
        prediction,
        user: updatedUser ? toPublicUser(updatedUser) : null,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
