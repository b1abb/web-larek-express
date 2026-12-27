import { Router } from 'express';
import {
  getCurrentUser, login, logout, refreshAccessToken, register,
} from '../controllers/auth';
import auth from '../middlewares/auth';
import { validateLogin, validateRegister } from '../middlewares/validation';

import { issueCsrfToken, requireCsrfToken } from '../middlewares/csrf';

const router = Router();
router.get('/csrf', issueCsrfToken);
router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
router.post('/register', requireCsrfToken, validateRegister, register);
router.post('/login', requireCsrfToken, validateLogin, login);
router.post('/token', requireCsrfToken, refreshAccessToken);
router.post('/logout', requireCsrfToken, logout);
router.get('/user', auth, getCurrentUser);

export default router;
