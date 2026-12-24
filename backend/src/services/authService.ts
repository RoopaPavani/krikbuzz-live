import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { config } from '../config';
import { PublicUser, UserRecord } from '../types';

const SALT_ROUNDS = 10;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!hash || hash.startsWith('$demo$')) return false;
  return bcrypt.compare(password, hash);
}

export interface JwtPayload {
  userId: string;
  username: string;
}

export function signToken(payload: JwtPayload): string {
  const options: SignOptions = {
    expiresIn: config.jwtExpiresIn as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, config.jwtSecret, options);
}

export function verifyToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, config.jwtSecret) as JwtPayload;
  if (!decoded || !decoded.userId || !decoded.username) {
    throw new Error('Invalid token payload');
  }
  return decoded;
}

export function toPublicUser(user: UserRecord): PublicUser {
  const accuracy =
    user.totalPredictions > 0
      ? Math.round((user.correctPredictions / user.totalPredictions) * 100)
      : 0;
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    points: user.points,
    correctPredictions: user.correctPredictions,
    totalPredictions: user.totalPredictions,
    accuracy,
    createdAt: user.createdAt,
  };
}
