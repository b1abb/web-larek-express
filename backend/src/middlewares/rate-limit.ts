import { rateLimit } from 'express-rate-limit';
import { config } from '../config';

function perMinute(limit: number) {
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Слишком много запросов. Повторите попытку позже' },
  });
}

export const apiRateLimit = perMinute(config.rateLimit);
export const loginRateLimit = perMinute(config.loginRateLimit);
