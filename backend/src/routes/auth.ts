import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getStore } from '../db';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { createSlidingWindowRateLimiter } from '../middleware/rateLimit';
import { hashPassword, signToken, toPublicUser, verifyPassword } from '../services/authService';

const STARTING_FREE_POINTS = 1000;

const signupSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(24, 'Username must be at most 24 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  email: z.string().trim().email('Enter a valid email address').max(120),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(72, 'Password must be at most 72 characters'),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const authLimiter = createSlidingWindowRateLimiter({
  maxRequests: 15,
  windowMs: 60_000,
  keyPrefix: 'auth',
  message: 'Too many authentication attempts. Please wait a minute and try again.',
});

export function createAuthRouter(): Router {
  const router = Router();

  router.post('/signup', authLimiter, async (req, res, next) => {
    try {
      const data = signupSchema.parse(req.body);
      const store = getStore();

      const existingEmail = await store.findUserByEmail(data.email);
      if (existingEmail) {
        throw new HttpError(409, 'An account with this email already exists.');
      }

      const existingUsername = await store.findUserByUsername(data.username);
      if (existingUsername) {
        throw new HttpError(409, 'That username is already taken. Try another one.');
      }

      const passwordHash = await hashPassword(data.password);
      const user = await store.createUser({
        id: crypto.randomUUID(),
        username: data.username,
        email: data.email.toLowerCase(),
        passwordHash,
        startingPoints: STARTING_FREE_POINTS,
      });

      const token = signToken({ userId: user.id, username: user.username });
      res.status(201).json({
        token,
        user: toPublicUser(user),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', authLimiter, async (req, res, next) => {
    try {
      const data = loginSchema.parse(req.body);
      const store = getStore();

      const user = await store.findUserByEmail(data.email);
      if (!user) {
        throw new HttpError(401, 'Invalid email or password.');
      }

      const ok = await verifyPassword(data.password, user.passwordHash);
      if (!ok) {
        throw new HttpError(401, 'Invalid email or password.');
      }

      const token = signToken({ userId: user.id, username: user.username });
      res.json({
        token,
        user: toPublicUser(user),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const store = getStore();
      const user = await store.findUserById(req.user!.userId);
      if (!user) {
        throw new HttpError(404, 'User account not found.');
      }
      res.json({ user: toPublicUser(user) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
