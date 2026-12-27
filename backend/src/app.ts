import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import cron from 'node-cron';
import { config } from './config';
import routes from './routes';
import { NotFoundError } from './errors';
import errorHandler from './middlewares/error-handler';
import { errorLogger, logger, requestLogger } from './middlewares/logger';
import { apiRateLimit } from './middlewares/rate-limit';
import { checkOrigin } from './middlewares/csrf';
import { cleanupTempFiles } from './utils/files';

const app = express();
app.disable('x-powered-by');
if (config.behindProxy) app.set('trust proxy', 1);
app.use(apiRateLimit);
app.use(requestLogger);
app.use((_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});
app.use(checkOrigin);
app.use(cors({ origin: config.origins, credentials: true }));
app.use(express.json({ limit: config.jsonLimit, inflate: false }));
app.use(cookieParser());
app.use(config.imageUrl, express.static(config.imagePath, {
  dotfiles: 'deny',
  index: false,
  redirect: false,
  maxAge: '1h',
  setHeaders: (res) => {
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  },
}));
app.use(routes);
app.use((_req, _res, next) => next(new NotFoundError('Маршрут не найден')));
app.use(errorLogger);
app.use(errorHandler);

export async function start() {
  await mongoose.connect(config.dbAddress);
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const server = app.listen(config.port, () => {
    process.stdout.write(`Сервер запущен на порту ${config.port}\n`);
  });
  const cleanupTask = cron.schedule(config.tempCleanupCron, async () => {
    try {
      await cleanupTempFiles();
    } catch (error) {
      logger.error('Ошибка очистки временных файлов', { message: String(error) });
    }
  }, { noOverlap: true });
  server.once('close', () => cleanupTask.destroy());
  server.on('error', (error) => {
    cleanupTask.destroy();
    logger.error('Ошибка HTTP-сервера', { message: error.message });
    mongoose.disconnect().finally(() => { process.exitCode = 1; });
  });
  const shutdown = () => {
    cleanupTask.destroy();
    server.close(() => {
      mongoose.disconnect().catch((error: Error) => logger.error(error.message));
    });
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
  return server;
}

if (require.main === module) {
  start().catch((error: Error) => {
    logger.error('Не удалось запустить сервер', { message: error.message });
    mongoose.disconnect().finally(() => { process.exitCode = 1; });
  });
}

export default app;
