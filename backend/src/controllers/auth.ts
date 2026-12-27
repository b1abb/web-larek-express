import bcrypt from 'bcryptjs';
import { RequestHandler, Response } from 'express';
import User, { IUser } from '../models/user';
import { config } from '../config';
import { NotFoundError, UnauthorizedError } from '../errors';
import {
  cookieOptions, createTokens, readRefreshToken, verifyToken,
} from '../utils/tokens';

function publicUser(user: IUser) {
  return { name: user.name, email: user.email, role: user.role ?? 'customer' };
}

function sendSession(
  res: Response,
  user: IUser,
  tokens: ReturnType<typeof createTokens>,
  status = 200,
) {
  res.cookie('refreshToken', tokens.refreshToken, {
    ...cookieOptions, maxAge: config.refreshLifetime,
  });
  res.status(status).json({
    user: publicUser(user),
    success: true,
    accessToken: tokens.accessToken,
  });
}

export const register: RequestHandler = async (req, res, next) => {
  try {
    const { name, email, password }: Pick<IUser, 'name' | 'email' | 'password'> = req.body;
    const hash = await bcrypt.hash(password, config.bcryptRounds);
    const user = new User({ name, email, password: hash });
    const tokens = createTokens(user._id.toString());
    user.tokens = [{ token: tokens.refreshToken }];
    await user.save();
    sendSession(res, user, tokens, 201);
  } catch (error) {
    next(error);
  }
};

export const login: RequestHandler = async (req, res, next) => {
  try {
    const { email, password }: Pick<IUser, 'email' | 'password'> = req.body;
    const user = await User.findOne({ email }).select('+password');
    if (!user || !await bcrypt.compare(password, user.password)) {
      next(new UnauthorizedError('Неправильные email или пароль'));
      return;
    }
    const tokens = createTokens(user._id.toString());
    await User.updateOne({ _id: user._id }, {
      $push: { tokens: { $each: [{ token: tokens.refreshToken }], $slice: -10 } },
    });
    sendSession(res, user, tokens);
  } catch (error) {
    next(error);
  }
};

export const getCurrentUser: RequestHandler = async (req, res, next) => {
  try {
    const user = await User.findById(req.user?._id);
    if (!user) {
      next(new NotFoundError('Пользователь не найден'));
      return;
    }
    res.json({ user: publicUser(user), success: true });
  } catch (error) {
    next(error);
  }
};

export const refreshAccessToken: RequestHandler = async (req, res, next) => {
  try {
    const refreshToken = readRefreshToken(req);
    const { _id } = verifyToken(refreshToken, config.refreshSecret);
    const tokens = createTokens(_id);
    const user = await User.findOneAndUpdate({ _id, 'tokens.token': refreshToken }, {
      $set: { 'tokens.$.token': tokens.refreshToken },
    }, { returnDocument: 'after', runValidators: true });
    if (!user) {
      const userExists = await User.exists({ _id });
      next(userExists
        ? new UnauthorizedError('Сессия завершена')
        : new NotFoundError('Пользователь не найден'));
      return;
    }
    sendSession(res, user, tokens);
  } catch (error) {
    next(error);
  }
};

export const logout: RequestHandler = async (req, res, next) => {
  try {
    const refreshToken = readRefreshToken(req);
    const { _id } = verifyToken(refreshToken, config.refreshSecret);
    const user = await User.findOneAndUpdate({ _id, 'tokens.token': refreshToken }, {
      $pull: { tokens: { token: refreshToken } },
    }, { returnDocument: 'after', runValidators: true });
    if (!user) {
      const userExists = await User.exists({ _id });
      next(userExists
        ? new UnauthorizedError('Сессия завершена')
        : new NotFoundError('Пользователь не найден'));
      return;
    }
    res.clearCookie('refreshToken', cookieOptions).json({ success: true });
  } catch (error) {
    next(error);
  }
};
