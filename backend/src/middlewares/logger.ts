import fs from 'fs';
import path from 'path';
import winston from 'winston';
import expressWinston from 'express-winston';
import { ErrorRequestHandler } from 'express';
import { config } from '../config';

fs.mkdirSync(config.logPath, { recursive: true });

function logFile(name: string) {
  return new winston.transports.File({
    filename: path.join(config.logPath, name),
    maxsize: 5 * 1024 * 1024,
    maxFiles: 3,
    tailable: true,
  });
}

export const logger = winston.createLogger({
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [logFile('error.log')],
});

export const requestLogger = expressWinston.logger({
  transports: [logFile('request.log')],
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  requestWhitelist: ['method', 'url'],
  requestFilter: (req, key) => (key === 'url' ? req.path : req[key]),
  responseWhitelist: ['statusCode'],
  meta: true,
});

export const errorLogger: ErrorRequestHandler = (error: unknown, req, _res, next) => {
  logger.error('Ошибка обработки запроса', {
    method: req.method,
    path: req.path,
    type: error instanceof Error ? error.name : 'UnknownError',
  });
  next(error);
};
