import { RequestHandler } from 'express';
import { config } from '../config';
import { UnauthorizedError } from '../errors';
import { verifyToken } from '../utils/tokens';

const bearerPrefix = 'Bearer ';

const auth: RequestHandler = (req, _res, next) => {
  const authorization = req.get('Authorization');
  if (!authorization?.startsWith(bearerPrefix)) {
    next(new UnauthorizedError());
    return;
  }
  try {
    req.user = verifyToken(authorization.slice(bearerPrefix.length), config.accessSecret);
    next();
  } catch (error) {
    next(error);
  }
};

export default auth;
