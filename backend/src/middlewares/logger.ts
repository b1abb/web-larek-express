import fs from 'fs';
import path from 'path';
import winston from 'winston';
import expressWinston from 'express-winston';
import { config } from '../config';

fs.mkdirSync(config.logPath, { recursive: true });

export const logger = winston.createLogger({
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: [new winston.transports.File({ filename: path.join(config.logPath, 'error.log') })],
});

export const requestLogger = expressWinston.logger({
  transports: [new winston.transports.File({ filename: path.join(config.logPath, 'request.log') })],
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  requestWhitelist: ['method', 'url'],
  responseWhitelist: ['statusCode'],
  meta: true,
});

export const errorLogger = expressWinston.errorLogger({
  winstonInstance: logger,
  requestWhitelist: ['method', 'url'],
});
