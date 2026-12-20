import HttpError from './http-error';

export default class ConflictError extends HttpError {
  constructor(message = 'Запись с такими данными уже существует') {
    super(409, message);
  }
}
