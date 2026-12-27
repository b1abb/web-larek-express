import path from 'path';
import dotenv from 'dotenv';
import ms from 'ms';
import { validate as validateCron } from 'node-cron';

export const rootPath = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(rootPath, '.env'), quiet: true });

function positiveNumber(value: string | undefined, fallback: number): number {
  const result = Number(value ?? fallback);
  if (!Number.isSafeInteger(result) || result <= 0) {
    throw new Error('Числовые настройки должны быть положительными целыми числами');
  }
  return result;
}

function duration(value: string | undefined, fallback: string): number {
  const result = ms((value || fallback) as ms.StringValue);
  if (!result || result <= 0) throw new Error('Некорректный срок жизни токена');
  return result;
}

const publicPath = path.resolve(rootPath, process.env.PUBLIC_PATH || 'src/public');
const imageDirectory = process.env.UPLOAD_PATH || 'images';
if (!/^[\w-]+(?:\/[\w-]+)*$/.test(imageDirectory)) {
  throw new Error('UPLOAD_PATH должен быть относительным путём внутри public');
}
const tempCleanupCron = process.env.UPLOAD_TEMP_CLEANUP_CRON ?? '0 * * * *';
if (!validateCron(tempCleanupCron)) {
  throw new Error('UPLOAD_TEMP_CLEANUP_CRON должен содержать корректное cron-расписание');
}

export const config = {
  rateLimit: positiveNumber(process.env.API_RATE_LIMIT, 120),
  loginRateLimit: positiveNumber(process.env.LOGIN_RATE_LIMIT, 15),
  behindProxy: process.env.TRUST_LOCAL_PROXY === 'true',
  port: positiveNumber(process.env.PORT, 3000),
  dbAddress: process.env.DB_ADDRESS || 'mongodb://127.0.0.1:27017/weblarek',
  origins: (process.env.ORIGIN_ALLOW || 'http://localhost:5173').split(',').map((s) => s.trim()),
  publicPath,
  imagePath: path.join(publicPath, imageDirectory),
  imageUrl: `/${imageDirectory}`,
  tempPath: path.resolve(rootPath, process.env.UPLOAD_PATH_TEMP || 'temp'),
  maxFileSize: positiveNumber(process.env.UPLOAD_MAX_SIZE, 5 * 1024 * 1024),
  tempMaxAge: positiveNumber(process.env.UPLOAD_TEMP_MAX_AGE, 24 * 60 * 60 * 1000),
  tempCleanupCron,
  jsonLimit: process.env.JSON_LIMIT || '100kb',
  logPath: path.resolve(rootPath, process.env.LOG_PATH || '.'),
  accessSecret: process.env.JWT_ACCESS_SECRET || 'local-development-access-secret-change-before-deploy',
  refreshSecret: process.env.JWT_REFRESH_SECRET || 'local-development-refresh-secret-change-before-deploy',
  accessLifetime: duration(process.env.AUTH_ACCESS_TOKEN_EXPIRY, '10m'),
  refreshLifetime: duration(process.env.AUTH_REFRESH_TOKEN_EXPIRY, '7d'),
  secureCookie: process.env.COOKIE_SECURE === 'true',
  bcryptRounds: positiveNumber(process.env.BCRYPT_ROUNDS, 12),
};

if (process.env.NODE_ENV === 'production' && (
  !process.env.JWT_ACCESS_SECRET || !process.env.JWT_REFRESH_SECRET
  || config.accessSecret === config.refreshSecret
  || config.accessSecret.startsWith('local-development')
  || config.refreshSecret.startsWith('local-development')
)) {
  throw new Error('Для production укажите разные JWT_ACCESS_SECRET и JWT_REFRESH_SECRET');
}
