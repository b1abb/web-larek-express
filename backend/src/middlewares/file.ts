import { randomUUID } from 'crypto';
import fs from 'fs';
import multer from 'multer';
import { config } from '../config';
import { BadRequestError } from '../errors';

const extensions: Record<string, string> = {
  'image/png': '.png',
  'image/jpg': '.jpg',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
};

fs.mkdirSync(config.tempPath, { recursive: true });

export default multer({
  storage: multer.diskStorage({
    destination: config.tempPath,
    filename: (_req, file, callback) => callback(null, `${randomUUID()}${extensions[file.mimetype]}`),
  }),
  limits: {
    fileSize: config.maxFileSize, files: 1, fields: 0, fieldNameSize: 64,
  },
  fileFilter: (_req, file, callback) => {
    if (!Object.prototype.hasOwnProperty.call(extensions, file.mimetype)) {
      callback(new BadRequestError('Допустимы только PNG, JPG, JPEG, GIF и SVG'));
      return;
    }
    callback(null, true);
  },
});
