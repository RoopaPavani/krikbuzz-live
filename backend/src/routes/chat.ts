import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config';
import { getStore } from '../db';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { createSlidingWindowRateLimiter } from '../middleware/rateLimit';
import { moderateChatMessage } from '../services/aiService';
import { MatchWebSocketHub } from '../services/wsHub';

const chatBodySchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Type a message before sending.')
    .max(280, 'Messages must be 280 characters or fewer.'),
});

export function createChatRouter(getHub: () => MatchWebSocketHub | null): Router {
  const router = Router();

  const chatLimiter = createSlidingWindowRateLimiter({
    maxRequests: config.chatRateLimitMax,
    windowMs: config.chatRateLimitWindowMs,
    minIntervalMs: 2000,
    keyPrefix: 'chat',
    message: `Rate limit reached: max ${config.chatRateLimitMax} messages per ${Math.round(
      config.chatRateLimitWindowMs / 1000
    )} seconds.`,
  });

  router.get('/:matchId', async (req, res, next) => {
    try {
      const store = getStore();
      const match = await store.getMatch(req.params.matchId);
      if (!match) {
        throw new HttpError(404, 'Match not found.');
      }
      const messages = await store.getRecentChatMessages(match.id, 50);
      res.json({ messages });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:matchId', requireAuth, chatLimiter, async (req: AuthenticatedRequest, res, next) => {
    try {
      const { message } = chatBodySchema.parse(req.body);
      const store = getStore();
      const match = await store.getMatch(req.params.matchId);
      if (!match) {
        throw new HttpError(404, 'Match not found.');
      }

      const mod = await moderateChatMessage(message);
      const record = await store.addChatMessage({
        id: crypto.randomUUID(),
        matchId: match.id,
        userId: req.user!.userId,
        username: req.user!.username,
        message,
        moderationStatus: mod.status,
        moderationReason: mod.reason,
        moderationSource: mod.source,
        createdAt: new Date().toISOString(),
      });

      if (mod.status === 'blocked') {
        res.status(422).json({
          error: mod.reason || 'Message blocked by AI moderation.',
          moderated: true,
          source: mod.source,
        });
        return;
      }

      const hub = getHub();
      if (hub) {
        hub.broadcastChatMessage(match.id, record);
      }

      res.status(201).json({ message: record });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
