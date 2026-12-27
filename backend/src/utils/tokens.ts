import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import { CookieOptions, Request } from 'express';
import { config } from '../config';
import { UnauthorizedError } from '../errors';

const maxTokenLength = 2041;

export const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.secureCookie,
  path: '/',
};

export function createTokens(id: string) {
  return {
    accessToken: jwt.sign({ _id: id }, config.accessSecret, {
      expiresIn: Math.floor(config.accessLifetime / 1000), algorithm: 'HS256',
    }),
    refreshToken: jwt.sign({ _id: id }, config.refreshSecret, {
      expiresIn: Math.floor(config.refreshLifetime / 1000), algorithm: 'HS256', jwtid: randomUUID(),
    }),
  };
}

export function verifyToken(token: string, secret: string): { _id: string } {
  if (token.length > maxTokenLength) {
    throw new UnauthorizedError('Токен недействителен или просрочен');
  }
  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
  } catch (_error) {
    throw new UnauthorizedError('Токен недействителен или просрочен');
  }
  const id: unknown = typeof payload === 'object' ? payload?._id : undefined;
  if (typeof id !== 'string' || id.length !== 24 || Buffer.from(id, 'hex').length !== 12) {
    throw new UnauthorizedError('Токен недействителен или просрочен');
  }
  return { _id: id };
}

export function readRefreshToken(req: Request): string {
  const cookies: Record<string, unknown> = req.cookies || {};
  const token = cookies.refreshToken;
  if (typeof token !== 'string' || !token) throw new UnauthorizedError('Отсутствует refresh-токен');
  return token;
}
