import { Router } from 'express';
import products from './products';
import authentication from './auth';
import createOrder from '../controllers/orders';
import uploadFile from '../controllers/upload';
import auth from '../middlewares/auth';
import file from '../middlewares/file';
import { validateOrder } from '../middlewares/validation';

import requireAdmin from '../middlewares/admin';
import { requireCsrfToken } from '../middlewares/csrf';

const router = Router();
router.use('/product', products);
router.use('/auth', authentication);
router.post('/order', requireCsrfToken, validateOrder, createOrder);
router.post('/upload', auth, requireAdmin, requireCsrfToken, file.single('file'), uploadFile);

export default router;
