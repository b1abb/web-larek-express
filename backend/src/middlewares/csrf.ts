import { randomBytes, timingSafeEqual } from 'crypto';
import { RequestHandler } from 'express';
import { config } from '../config';

const cookieName = config.secureCookie ? '__Host-csrfToken' : 'csrfToken';
function isCsrfToken(value: unknown): value is string {
  return typeof value === 'string' && value.length === 64
    && Buffer.from(value, 'hex').toString('hex') === value;
}

export const checkOrigin: RequestHandler = (req, res, next) => {
  const origin = req.get('Origin');
  if (origin && !config.origins.includes(origin)) {
    res.status(403).json({ message: 'Источник запроса не разрешён' });
    return;
  }
  next();
};

export const issueCsrfToken: RequestHandler = (req, res) => {
  const previous: unknown = req.cookies[cookieName];
  const token = isCsrfToken(previous) ? previous : randomBytes(32).toString('hex');
  res.cookie(cookieName, token, {
    sameSite: 'strict', httpOnly: true, secure: config.secureCookie, path: '/',
  });
  res.set('Cache-Control', 'no-store').json({ csrfToken: token });
};

export const requireCsrfToken: RequestHandler = (req, res, next) => {
  const cookie: unknown = req.cookies[cookieName];
  const header = req.get('X-CSRF-Token');
  if (!isCsrfToken(cookie) || !isCsrfToken(header)
    || !timingSafeEqual(Buffer.from(cookie, 'hex'), Buffer.from(header, 'hex'))) {
    res.status(403).json({ message: 'Неверный CSRF-токен' });
    return;
  }
  next();
};
