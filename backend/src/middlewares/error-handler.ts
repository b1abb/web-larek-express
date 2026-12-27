import { ErrorRequestHandler } from 'express';
import { isCelebrateError } from 'celebrate';
import mongoose from 'mongoose';
import multer from 'multer';
import { ConflictError, HttpError } from '../errors';

const errorHandler: ErrorRequestHandler = (originalError: unknown, _req, res, _next) => {
  const error = originalError instanceof mongoose.mongo.MongoServerError
    && originalError.code === 11000
    ? new ConflictError('Товар с таким title или пользователь с таким email уже существует')
    : originalError;
  let status = 500;
  let message = 'Внутренняя ошибка сервера';
  if (error instanceof HttpError) {
    status = error.statusCode;
    message = error.message;
  } else if (isCelebrateError(error)) {
    status = 400;
    message = [...error.details.values()].map((detail) => detail.message).join('; ');
  } else if (error instanceof mongoose.Error.ValidationError
    || error instanceof mongoose.Error.CastError) {
    status = 400;
    message = 'Ошибка валидации данных';
  } else if (error instanceof multer.MulterError) {
    status = 400;
    message = error.code === 'LIMIT_FILE_SIZE' ? 'Превышен размер файла' : 'Ошибка загрузки файла';
  } else if (error instanceof SyntaxError && 'body' in error) {
    status = 400;
    message = 'Некорректный JSON';
  } else if (error instanceof Error && 'type' in error && error.type === 'entity.too.large') {
    status = 400;
    message = 'Превышен размер тела запроса';
  }
  if (error instanceof Error && 'type' in error && error.type === 'encoding.unsupported') {
    status = 415;
    message = 'Неподдерживаемый способ сжатия тела запроса';
  }
  res.status(status).json({ message });
};

export default errorHandler;
