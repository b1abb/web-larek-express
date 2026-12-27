import { RequestHandler } from 'express';
import User from '../models/user';

const requireAdmin: RequestHandler = async (req, res, next) => {
  try {
    if (!await User.exists({ _id: req.user?._id, role: 'admin' })) {
      res.status(403).json({ message: 'Требуются права администратора' });
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
};

export default requireAdmin;
