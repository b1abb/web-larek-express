import { RequestHandler } from 'express';
import { BadRequestError } from '../errors';
import { config } from '../config';

const uploadFile: RequestHandler = (req, res, next) => {
  if (!req.file) {
    next(new BadRequestError('Передайте файл в поле file'));
    return;
  }
  res.status(201).json({
    fileName: `${config.imageUrl}/${req.file.filename}`,
    originalName: req.file.originalname,
  });
};

export default uploadFile;
